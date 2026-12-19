import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AllocationRole,
  DisruptionStatus,
  Prisma,
  RescuePlanStatus,
  ShipmentStatus,
  TruckStatus,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service.js';
import {
  decrementReservedSlots,
  freeSlots,
  incrementReservedSlots,
  lockDisruption,
  lockTrucksOrdered,
  lockZoneCapacitiesOrdered,
  type LockedCapacity,
  type LockedTruck,
} from '../common/locking.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { validateRescuePlan } from './rescue-validator.js';
import type { TruckSnapshot } from './rescue-types.js';

@Injectable()
export class RescueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async approve(
    planId: number,
    actorId: string,
    version: number,
    overrideRole: 'dispatcher' | 'manager' | null = null,
  ) {
    const decidedBy = overrideRole ? `${overrideRole}:${actorId}` : actorId;
    const auditAction = overrideRole ? 'RESCUE_OVERRIDE' : 'RESCUE_APPROVED';
    const result = await this.prisma.$transaction(async (tx) => {
      const plan = await tx.rescuePlan.findUnique({
        where: { id: planId },
        include: {
          legs: true,
          disruption: true,
          shipment: {
            include: {
              allocations: { where: { releasedAt: null } },
            },
          },
        },
      });
      if (!plan) {
        throw new NotFoundException('Rescue plan not found');
      }

      await lockDisruption(tx, plan.disruptionId);

      const truckIds = [
        plan.disruption.truckId,
        ...plan.legs.map((l) => l.toTruckId),
      ];
      const lockedTrucks = await lockTrucksOrdered(tx, truckIds);
      const lockedCaps = await lockZoneCapacitiesOrdered(tx, truckIds);

      const snapshots = this.buildSnapshots(lockedTrucks, lockedCaps);

      const palletsOnDistressed = plan.shipment.allocations
        .filter((a) => a.truckId === plan.disruption.truckId && !a.releasedAt)
        .reduce((s, a) => s + a.palletCount, 0);

      const palletsToMove =
        palletsOnDistressed > 0 ? palletsOnDistressed : plan.shipment.palletCount;

      const valid = validateRescuePlan({
        distressedTruckId: plan.disruption.truckId,
        palletsToMove,
        zone: plan.shipment.zone,
        spoilageDeadline: plan.shipment.spoilageDeadline,
        legs: plan.legs.map((l) => ({
          fromTruckId: l.fromTruckId,
          toTruckId: l.toTruckId,
          zone: l.zone,
          palletCount: l.palletCount,
          etaMinutes: l.etaMinutes,
        })),
        trucksById: snapshots,
      });

      if (!valid) {
        throw new ConflictException(
          'Rescue plan no longer feasible on locked capacity',
        );
      }

      const updated = await tx.$executeRaw`
        UPDATE rescue_plan
        SET status = 'APPROVED'::"RescuePlanStatus",
            version = version + 1,
            decided_by = ${decidedBy},
            decided_at = NOW()
        WHERE id = ${planId}
          AND status = 'PROPOSED'::"RescuePlanStatus"
          AND version = ${version}
      `;

      if (Number(updated) === 0) {
        const current = await tx.rescuePlan.findUnique({ where: { id: planId } });
        throw new ConflictException({
          message: 'Stale rescue plan version or status',
          currentStatus: current?.status,
          currentVersion: current?.version,
        });
      }

      await tx.rescuePlan.updateMany({
        where: {
          disruptionId: plan.disruptionId,
          id: { not: planId },
          status: RescuePlanStatus.PROPOSED,
        },
        data: { status: RescuePlanStatus.SUPERSEDED },
      });

      for (const leg of plan.legs) {
        const ok = await incrementReservedSlots(
          tx,
          leg.toTruckId,
          leg.zone,
          leg.palletCount,
        );
        if (!ok) {
          throw new ConflictException('Target truck lost capacity during approval');
        }
      }

      for (const alloc of plan.shipment.allocations) {
        if (alloc.truckId === plan.disruption.truckId) {
          await decrementReservedSlots(
            tx,
            alloc.truckId,
            alloc.zone,
            alloc.palletCount,
          );
          await tx.allocation.update({
            where: { id: alloc.id },
            data: { releasedAt: new Date() },
          });
        }
      }

      for (const leg of plan.legs) {
        await tx.allocation.create({
          data: {
            shipmentId: plan.shipmentId,
            truckId: leg.toTruckId,
            zone: leg.zone,
            palletCount: leg.palletCount,
            role: AllocationRole.RESCUE,
          },
        });
      }

      await tx.shipment.update({
        where: { id: plan.shipmentId },
        data: { status: ShipmentStatus.IN_RESCUE },
      });

      await tx.disruption.update({
        where: { id: plan.disruptionId },
        data: { status: DisruptionStatus.RESOLVED },
      });

      await this.audit.log(
        tx,
        decidedBy,
        auditAction,
        'rescue_plan',
        String(planId),
        { disruptionId: plan.disruptionId, version, overrideRole },
      );

      return {
        planId,
        status: RescuePlanStatus.APPROVED,
        executionStatus: 'EXECUTED',
        overrideRole,
      };
    });

    this.realtime.emitRescueUpdated(result);
    this.realtime.emitFleetUpdated();
    this.realtime.emitDisruptionUpdated();

    return result;
  }

  async reject(planId: number, actorId: string, version: number) {
    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.rescuePlan.findUnique({ where: { id: planId } });
      if (!plan) {
        throw new NotFoundException('Rescue plan not found');
      }

      await lockDisruption(tx, plan.disruptionId);

      const updated = await tx.$executeRaw`
        UPDATE rescue_plan
        SET status = 'REJECTED'::"RescuePlanStatus",
            version = version + 1,
            decided_by = ${actorId},
            decided_at = NOW()
        WHERE id = ${planId}
          AND status = 'PROPOSED'::"RescuePlanStatus"
          AND version = ${version}
      `;

      if (Number(updated) === 0) {
        throw new ConflictException('Stale rescue plan version or status');
      }

      await this.audit.log(
        tx,
        actorId,
        'RESCUE_REJECTED',
        'rescue_plan',
        String(planId),
        { version },
      );

      return { planId, status: RescuePlanStatus.REJECTED };
    });
  }

  private buildSnapshots(
    trucks: LockedTruck[],
    capacities: LockedCapacity[],
  ): Map<number, TruckSnapshot> {
    const map = new Map<number, TruckSnapshot>();
    for (const t of trucks) {
      const zones = capacities.filter((c) => c.truck_id === t.id);
      const freeByZone: TruckSnapshot['freeByZone'] = {};
      for (const z of zones) {
        freeByZone[z.zone] = freeSlots(z);
      }
      map.set(t.id, {
        id: t.id,
        status: t.status as TruckStatus,
        lat: t.lat,
        lng: t.lng,
        etaMinutes: t.eta_minutes,
        reliability: t.reliability,
        freeByZone,
      });
    }
    return map;
  }
}