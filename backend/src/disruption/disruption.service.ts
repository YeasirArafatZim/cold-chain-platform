import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DisruptionKind,
  DisruptionStatus,
  Prisma,
  ShipmentStatus,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service.js';
import { hashRequestPayload } from '../common/request-hash.js';
import { spoilageRisk } from '../common/shipment-risk.js';
import { isBookableStatus } from '../common/truck-status.js';
import { IdempotencyService } from '../idempotency/idempotency.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { evaluateRescueCandidates } from '../rescue/rescue-candidates.js';
import { buildFeasibleRescuePlans } from '../rescue/rescue-planner.js';
import { rankRescuePlans } from '../rescue/rescue-ranker.js';
import type { TruckSnapshot } from '../rescue/rescue-types.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { truckStatusAfterDisruption } from './disruption-truck-status.js';
import type { CreateDisruptionInput } from './disruption.schemas.js';

type DisruptionRow = Prisma.DisruptionGetPayload<{
  include: ReturnType<DisruptionService['disruptionInclude']>;
}>;

@Injectable()
export class DisruptionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
    private readonly realtime: RealtimeGateway,
    private readonly audit: AuditService,
  ) {}

  async create(
    idempotencyKey: string,
    input: CreateDisruptionInput,
  ): Promise<{ status: number; body: unknown }> {
    const requestHash = hashRequestPayload(input);

    const result = await this.prisma.$transaction(async (tx) => {
      const claim = await this.idempotency.claim(
        tx,
        idempotencyKey,
        requestHash,
      );
      if (claim.action === 'replay') {
        return { status: claim.httpStatus, body: claim.body };
      }

      const existing = await tx.disruption.findUnique({
        where: { idempotencyKey },
        include: this.disruptionInclude(),
      });
      if (existing) {
        const body = await this.enrichDisruption(existing);
        await this.idempotency.complete(tx, idempotencyKey, 200, body);
        return { status: 200, body };
      }

      const truck = await tx.truck.findUnique({
        where: { id: input.truckId },
        include: { zoneCapacities: true, originHub: true, destinationHub: true },
      });
      if (!truck) {
        throw new NotFoundException('Truck not found');
      }
      if (!isBookableStatus(truck.status)) {
        throw new BadRequestException('Truck is not available for disruption');
      }

      const disruption = await tx.disruption.create({
        data: {
          truckId: input.truckId,
          kind: input.kind as DisruptionKind,
          idempotencyKey,
          status: DisruptionStatus.OPEN,
        },
      });

      const newStatus = truckStatusAfterDisruption(input.kind as DisruptionKind);

      await tx.truck.update({
        where: { id: input.truckId },
        data: { status: newStatus },
      });

      const shipments = await tx.shipment.findMany({
        where: {
          status: { in: [ShipmentStatus.BOOKED, ShipmentStatus.DISRUPTED] },
          allocations: {
            some: { truckId: input.truckId, releasedAt: null },
          },
        },
        include: {
          originHub: true,
          destinationHub: true,
          allocations: { where: { releasedAt: null, truckId: input.truckId } },
        },
      });

      for (const s of shipments) {
        await tx.shipment.update({
          where: { id: s.id },
          data: { status: ShipmentStatus.DISRUPTED },
        });
      }

      const allTrucks = await tx.truck.findMany({
        include: { zoneCapacities: true },
      });

      const distressedSnapshot: TruckSnapshot = {
        id: truck.id,
        status: newStatus,
        lat: truck.lat,
        lng: truck.lng,
        etaMinutes: truck.etaMinutes,
        reliability: truck.reliability,
        freeByZone: Object.fromEntries(
          truck.zoneCapacities.map((z) => [
            z.zone,
            z.totalSlots - z.reservedSlots,
          ]),
        ),
      };

      const candidates: TruckSnapshot[] = allTrucks
        .filter((t) => t.id !== truck.id)
        .map((t) => ({
          id: t.id,
          status: t.status,
          lat: t.lat,
          lng: t.lng,
          etaMinutes: t.etaMinutes,
          reliability: t.reliability,
          freeByZone: Object.fromEntries(
            t.zoneCapacities.map((z) => [
              z.zone,
              z.totalSlots - z.reservedSlots,
            ]),
          ),
        }));

      let anyPlan = false;
      const now = new Date();

      for (const shipment of shipments) {
        const palletsOnTruck = shipment.allocations.reduce(
          (s, a) => s + a.palletCount,
          0,
        );
        const palletsToMove =
          palletsOnTruck > 0 ? palletsOnTruck : shipment.palletCount;

        const drafts = buildFeasibleRescuePlans(
          shipment.id,
          truck.id,
          palletsToMove,
          shipment.zone,
          shipment.spoilageDeadline,
          distressedSnapshot,
          candidates,
          now,
        );

        const ranked = rankRescuePlans(
          drafts,
          distressedSnapshot,
          new Map(candidates.map((c) => [c.id, c])),
          shipment.spoilageDeadline,
          now,
        );

        for (const plan of ranked.slice(0, 5)) {
          anyPlan = true;
          await tx.rescuePlan.create({
            data: {
              disruptionId: disruption.id,
              shipmentId: plan.shipmentId,
              score: plan.score,
              rationale: plan.rationale,
              version: 1,
              legs: {
                create: plan.legs.map((leg) => ({
                  fromTruckId: leg.fromTruckId,
                  toTruckId: leg.toTruckId,
                  zone: leg.zone,
                  palletCount: leg.palletCount,
                  etaMinutes: leg.etaMinutes,
                })),
              },
            },
          });
        }
      }

      await tx.disruption.update({
        where: { id: disruption.id },
        data: {
          status: anyPlan
            ? DisruptionStatus.PLANS_READY
            : DisruptionStatus.UNRESCUABLE,
        },
      });

      await this.audit.log(
        tx,
        'system',
        'DISRUPTION_CREATED',
        'disruption',
        String(disruption.id),
        { truckId: input.truckId, kind: input.kind },
      );

      const full = await tx.disruption.findUniqueOrThrow({
        where: { id: disruption.id },
        include: this.disruptionInclude(),
      });

      const body = await this.enrichDisruption(full);
      await this.idempotency.complete(tx, idempotencyKey, 201, body);
      return { status: 201, body };
    });

    if (result.status === 201) {
      this.realtime.emitDisruptionUpdated(result.body);
      this.realtime.emitFleetUpdated();
    }

    return result;
  }

  async list() {
    const rows = await this.prisma.disruption.findMany({
      orderBy: { id: 'desc' },
      include: this.disruptionInclude(),
    });
    return Promise.all(rows.map((d) => this.enrichDisruption(d)));
  }

  async get(id: number) {
    const row = await this.prisma.disruption.findUnique({
      where: { id },
      include: this.disruptionInclude(),
    });
    if (!row) {
      throw new NotFoundException('Disruption not found');
    }
    return this.enrichDisruption(row);
  }

  disruptionInclude() {
    return {
      truck: {
        select: {
          id: true,
          code: true,
          registrationNumber: true,
          status: true,
          originHubId: true,
          destinationHubId: true,
          lat: true,
          lng: true,
          etaMinutes: true,
          reliability: true,
        },
      },
      rescuePlans: {
        orderBy: { score: 'desc' as const },
        include: {
          legs: {
            include: {
              toTruck: { select: { id: true, code: true, registrationNumber: true } },
              fromTruck: { select: { id: true, code: true } },
            },
          },
          shipment: {
            select: {
              id: true,
              externalId: true,
              zone: true,
              palletCount: true,
              cargoType: true,
              spoilageDeadline: true,
              originHubId: true,
              destinationHubId: true,
            },
          },
        },
      },
    } satisfies Prisma.DisruptionInclude;
  }

  private async enrichDisruption(row: DisruptionRow) {
    const allTrucks = await this.prisma.truck.findMany({
      include: { zoneCapacities: true },
    });

    const distressed = allTrucks.find((t) => t.id === row.truckId);
    const candidateRows = allTrucks
      .filter((t) => t.id !== row.truckId)
      .map((t) => ({
        id: t.id,
        status: t.status,
        lat: t.lat,
        lng: t.lng,
        etaMinutes: t.etaMinutes,
        reliability: t.reliability,
        code: t.code,
        registrationNumber: t.registrationNumber,
        originHubId: t.originHubId,
        destinationHubId: t.destinationHubId,
        zonesSupported: t.zoneCapacities.map((z) => z.zone),
        freeByZone: Object.fromEntries(
          t.zoneCapacities.map((z) => [z.zone, z.totalSlots - z.reservedSlots]),
        ),
        totalByZone: Object.fromEntries(
          t.zoneCapacities.map((z) => [z.zone, z.totalSlots]),
        ),
      }));

    const affectedShipments = await this.prisma.shipment.findMany({
      where: {
        status: {
          in: [
            ShipmentStatus.DISRUPTED,
            ShipmentStatus.IN_RESCUE,
            ShipmentStatus.BOOKED,
          ],
        },
        allocations: {
          some: { truckId: row.truckId },
        },
      },
      include: {
        allocations: {
          where: { truckId: row.truckId, releasedAt: null },
        },
      },
    });

    const affected = affectedShipments.map((s) => {
      const palletsOnTruck = s.allocations.reduce(
        (sum, a) => sum + a.palletCount,
        0,
      );
      const eta = distressed?.etaMinutes ?? 0;
      return {
        id: s.id,
        externalId: s.externalId,
        cargoType: s.cargoType,
        zone: s.zone,
        palletsOnTruck,
        spoilageDeadline: s.spoilageDeadline,
        temperatureRisk: spoilageRisk(s.spoilageDeadline, eta),
      };
    });

    const candidateTables: Record<number, unknown[]> = {};
    if (distressed) {
      for (const s of affectedShipments) {
        const palletsOnTruck = s.allocations.reduce(
          (sum, a) => sum + a.palletCount,
          0,
        );
        const palletsToMove =
          palletsOnTruck > 0 ? palletsOnTruck : s.palletCount;
        candidateTables[s.id] = evaluateRescueCandidates({
          distressedTruckId: row.truckId,
          distressedOriginHubId: distressed.originHubId,
          distressedDestHubId: distressed.destinationHubId,
          distressed: {
            id: distressed.id,
            status: distressed.status,
            lat: distressed.lat,
            lng: distressed.lng,
            etaMinutes: distressed.etaMinutes,
            reliability: distressed.reliability,
            freeByZone: Object.fromEntries(
              distressed.zoneCapacities.map((z) => [
                z.zone,
                z.totalSlots - z.reservedSlots,
              ]),
            ),
            code: distressed.code,
            registrationNumber: distressed.registrationNumber,
            originHubId: distressed.originHubId,
            destinationHubId: distressed.destinationHubId,
            zonesSupported: distressed.zoneCapacities.map((z) => z.zone),
          },
          shipmentZone: s.zone,
          palletsToMove,
          spoilageDeadline: s.spoilageDeadline,
          candidates: candidateRows,
          shipmentOriginHubId: s.originHubId,
          shipmentDestHubId: s.destinationHubId,
        });
      }
    }

    const approvedPlan = row.rescuePlans.find((p) => p.status === 'APPROVED');

    return {
      id: row.id,
      truckId: row.truckId,
      truck: row.truck,
      kind: row.kind,
      status: row.status,
      executionStatus: approvedPlan ? 'EXECUTED' : row.status,
      rescueApprovalStatus: approvedPlan
        ? 'APPROVED'
        : row.rescuePlans.some((p) => p.status === 'PROPOSED')
          ? 'PENDING'
          : row.status,
      createdAt: row.createdAt,
      affectedShipments: affected,
      candidateTables,
      rescuePlans: row.rescuePlans.map((p) => ({
        id: p.id,
        shipmentId: p.shipmentId,
        shipment: p.shipment,
        score: p.score,
        rationale: p.rationale,
        version: p.version,
        status: p.status,
        decidedBy: p.decidedBy,
        decidedAt: p.decidedAt,
        legs: p.legs.map((l) => ({
          id: l.id,
          fromTruck: l.fromTruck,
          toTruck: l.toTruck,
          zone: l.zone,
          palletCount: l.palletCount,
          etaMinutes: l.etaMinutes,
        })),
      })),
    };
  }
}