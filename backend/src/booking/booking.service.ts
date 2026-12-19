import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AllocationRole,
  Prisma,
  ShipmentStatus,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service.js';
import { isDeadlockError } from '../common/is-deadlock.js';
import {
  decrementReservedSlots,
  freeSlots,
  incrementReservedSlots,
  lockTrucksOrdered,
  lockZoneCapacitiesOrdered,
} from '../common/locking.js';
import { hashRequestPayload } from '../common/request-hash.js';
import { isBookableStatus } from '../common/truck-status.js';
import { IdempotencyService } from '../idempotency/idempotency.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import type { CreateBookingInput } from './booking.schemas.js';

@Injectable()
export class BookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
    private readonly realtime: RealtimeGateway,
    private readonly audit: AuditService,
  ) {}

  async createBooking(
    idempotencyKey: string,
    input: CreateBookingInput,
  ): Promise<{ status: number; body: unknown }> {
    const requestHash = hashRequestPayload(input);
    let attempts = 0;

    while (attempts < 3) {
      attempts += 1;
      try {
        const result = await this.prisma.$transaction(
          async (tx) => {
            const claim = await this.idempotency.claim(
              tx,
              idempotencyKey,
              requestHash,
            );
            if (claim.action === 'replay') {
              return { status: claim.httpStatus, body: claim.body };
            }

            const existing = await tx.shipment.findUnique({
              where: { externalId: input.externalId },
            });
            if (existing) {
              const body = { message: 'Shipment external id already booked' };
              await this.idempotency.complete(tx, idempotencyKey, 409, body);
              return { status: 409, body };
            }

            const originHub = await tx.hub.findUnique({
              where: { code: input.originHubCode },
            });
            const destHub = await tx.hub.findUnique({
              where: { code: input.destinationHubCode },
            });
            if (!originHub || !destHub) {
              throw new BadRequestException('Unknown origin or destination hub');
            }

            const candidates = await tx.truck.findMany({
              where: {
                status: { in: ['AVAILABLE', 'IN_TRANSIT'] },
                originHubId: originHub.id,
                destinationHubId: destHub.id,
                zoneCapacities: {
                  some: { zone: input.zone },
                },
              },
              include: { zoneCapacities: true },
            });

            const candidateIds = candidates
              .filter((t) => {
                const cap = t.zoneCapacities.find((z) => z.zone === input.zone);
                return cap && cap.totalSlots - cap.reservedSlots > 0;
              })
              .map((t) => t.id);

            if (candidateIds.length === 0) {
              const body = { message: 'No capacity available for route and zone' };
              await this.idempotency.complete(tx, idempotencyKey, 409, body);
              return { status: 409, body };
            }

            await lockTrucksOrdered(tx, candidateIds);
            const capacities = await lockZoneCapacitiesOrdered(
              tx,
              candidateIds,
            );

            const trucks = await tx.truck.findMany({
              where: { id: { in: candidateIds } },
            });
            const truckById = new Map(trucks.map((t) => [t.id, t]));

            const bookable = candidateIds
              .map((id) => {
                const truck = truckById.get(id);
                const cap = capacities.find(
                  (c) => c.truck_id === id && c.zone === input.zone,
                );
                if (!truck || !isBookableStatus(truck.status) || !cap) {
                  return null;
                }
                const free = freeSlots(cap);
                return free > 0 ? { truckId: id, free } : null;
              })
              .filter((x): x is { truckId: number; free: number } => x !== null)
              .sort((a, b) => b.free - a.free);

            const totalFree = bookable.reduce((s, b) => s + b.free, 0);
            if (totalFree < input.palletCount) {
              const body = {
                message: 'Insufficient combined capacity',
                available: totalFree,
                requested: input.palletCount,
              };
              await this.idempotency.complete(tx, idempotencyKey, 409, body);
              return { status: 409, body };
            }

            const legs: { truckId: number; pallets: number }[] = [];
            let remaining = input.palletCount;
            for (const row of bookable) {
              if (remaining <= 0) break;
              const take = Math.min(remaining, row.free);
              legs.push({ truckId: row.truckId, pallets: take });
              remaining -= take;
            }

            if (remaining > 0) {
              throw new ConflictException('Capacity changed during booking');
            }

            for (const leg of legs) {
              const ok = await incrementReservedSlots(
                tx,
                leg.truckId,
                input.zone,
                leg.pallets,
              );
              if (!ok) {
                throw new ConflictException('Capacity race on truck');
              }
            }

            const shipment = await tx.shipment.create({
              data: {
                externalId: input.externalId,
                zone: input.zone,
                palletCount: input.palletCount,
                cargoType: input.cargoType,
                spoilageDeadline: new Date(input.spoilageDeadline),
                status: ShipmentStatus.BOOKED,
                originHubId: originHub.id,
                destinationHubId: destHub.id,
              },
            });

            for (const leg of legs) {
              await tx.allocation.create({
                data: {
                  shipmentId: shipment.id,
                  truckId: leg.truckId,
                  zone: input.zone,
                  palletCount: leg.pallets,
                  role: AllocationRole.ORIGINAL,
                },
              });
            }

            const updatedCaps = await tx.zoneCapacity.findMany({
              where: {
                truckId: { in: legs.map((l) => l.truckId) },
                zone: input.zone,
              },
            });

            const assignedTrucks = legs.map((leg) => {
              const truck = truckById.get(leg.truckId)!;
              const cap = updatedCaps.find((c) => c.truckId === leg.truckId);
              return {
                truckId: leg.truckId,
                truckCode: truck.code,
                registrationNumber: truck.registrationNumber,
                allocatedPallets: leg.pallets,
                remainingFreeSlots: cap
                  ? cap.totalSlots - cap.reservedSlots
                  : 0,
                totalSlots: cap?.totalSlots ?? 0,
              };
            });

            const body = {
              confirmationId: shipment.id,
              bookingReference: idempotencyKey,
              externalId: shipment.externalId,
              status: shipment.status,
              originHubCode: input.originHubCode,
              destinationHubCode: input.destinationHubCode,
              zone: input.zone,
              palletCount: input.palletCount,
              assignedTrucks,
              allocationResult: 'CONFIRMED',
            };

            await this.audit.log(
              tx,
              'system',
              'BOOKING_CREATED',
              'shipment',
              String(shipment.id),
              body,
            );

            await this.idempotency.complete(tx, idempotencyKey, 201, body);
            return { status: 201, body };
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            timeout: 30_000,
          },
        );
        if (result.status === 201) {
          this.realtime.emitFleetUpdated();
          this.realtime.emitBookingUpdated();
        }
        return result;
      } catch (error) {
        if (isDeadlockError(error) && attempts < 3) {
          continue;
        }
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          throw new ConflictException('Duplicate idempotency or shipment id');
        }
        throw error;
      }
    }

    throw new ConflictException('Booking failed after retries');
  }

  async listShipments() {
    return this.prisma.shipment.findMany({
      orderBy: { id: 'desc' },
      include: {
        originHub: true,
        destinationHub: true,
        allocations: {
          where: { releasedAt: null },
          include: {
            truck: {
              select: { code: true, registrationNumber: true },
            },
          },
        },
      },
    });
  }

  async releaseShipment(shipmentId: number) {
    return this.prisma.$transaction(async (tx) => {
      const shipment = await tx.shipment.findUnique({
        where: { id: shipmentId },
        include: {
          allocations: { where: { releasedAt: null } },
          rescuePlans: { where: { status: 'APPROVED' } },
        },
      });
      if (!shipment) {
        throw new NotFoundException('Shipment not found');
      }
      if (shipment.rescuePlans.length > 0) {
        throw new ConflictException('Shipment has approved rescue in flight');
      }

      const truckIds = shipment.allocations.map((a) => a.truckId);
      await lockTrucksOrdered(tx, truckIds);
      await lockZoneCapacitiesOrdered(tx, truckIds);

      for (const alloc of shipment.allocations) {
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

      await tx.shipment.update({
        where: { id: shipmentId },
        data: { status: ShipmentStatus.RELEASED },
      });

      await this.audit.log(tx, 'system', 'SHIPMENT_RELEASED', 'shipment', String(shipmentId));

      this.realtime.emitFleetUpdated();
      this.realtime.emitBookingUpdated();

      return { shipmentId, status: ShipmentStatus.RELEASED };
    });
  }
}