import { Prisma, type PrismaClient } from '@prisma/client';
import type { TemperatureZone } from '@prisma/client';

type Tx = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$extends'
>;

export type LockedTruck = {
  id: number;
  status: string;
  lat: number;
  lng: number;
  eta_minutes: number;
  reliability: number;
};

export type LockedCapacity = {
  truck_id: number;
  zone: TemperatureZone;
  total_slots: number;
  reserved_slots: number;
};

export async function lockTrucksOrdered(
  tx: Tx,
  truckIds: number[],
): Promise<LockedTruck[]> {
  const sorted = [...new Set(truckIds)].sort((a, b) => a - b);
  if (sorted.length === 0) {
    return [];
  }
  return tx.$queryRaw<LockedTruck[]>(
    Prisma.sql`
      SELECT id, status::text as status, lat, lng, eta_minutes, reliability
      FROM truck
      WHERE id IN (${Prisma.join(sorted)})
      ORDER BY id
      FOR UPDATE
    `,
  );
}

export async function lockZoneCapacitiesOrdered(
  tx: Tx,
  truckIds: number[],
): Promise<LockedCapacity[]> {
  const sorted = [...new Set(truckIds)].sort((a, b) => a - b);
  if (sorted.length === 0) {
    return [];
  }
  return tx.$queryRaw<LockedCapacity[]>(
    Prisma.sql`
      SELECT truck_id, zone, total_slots, reserved_slots
      FROM zone_capacity
      WHERE truck_id IN (${Prisma.join(sorted)})
      ORDER BY truck_id, zone
      FOR UPDATE
    `,
  );
}

export async function lockDisruption(
  tx: Tx,
  disruptionId: number,
): Promise<void> {
  await tx.$queryRaw(
    Prisma.sql`SELECT id FROM disruption WHERE id = ${disruptionId} FOR UPDATE`,
  );
}

export async function incrementReservedSlots(
  tx: Tx,
  truckId: number,
  zone: TemperatureZone,
  pallets: number,
): Promise<boolean> {
  const updated = await tx.$executeRaw(
    Prisma.sql`
      UPDATE zone_capacity
      SET reserved_slots = reserved_slots + ${pallets}
      WHERE truck_id = ${truckId}
        AND zone = ${zone}::"TemperatureZone"
        AND total_slots - reserved_slots >= ${pallets}
    `,
  );
  return Number(updated) > 0;
}

export async function decrementReservedSlots(
  tx: Tx,
  truckId: number,
  zone: TemperatureZone,
  pallets: number,
): Promise<void> {
  await tx.$executeRaw(
    Prisma.sql`
      UPDATE zone_capacity
      SET reserved_slots = reserved_slots - ${pallets}
      WHERE truck_id = ${truckId}
        AND zone = ${zone}::"TemperatureZone"
        AND reserved_slots >= ${pallets}
    `,
  );
}

export function freeSlots(row: LockedCapacity): number {
  return row.total_slots - row.reserved_slots;
}