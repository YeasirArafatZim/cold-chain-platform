import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient, TemperatureZone, TruckStatus } from '@prisma/client';
import { hashRequestPayload } from '../src/common/request-hash.js';

const runIntegration =
  process.env.RUN_INTEGRATION === '1' && Boolean(process.env.DATABASE_URL);
const describeIfDb = runIntegration ? describe : describe.skip;

describeIfDb('booking concurrency integration', () => {
  const prisma = new PrismaClient();

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('does not oversell when many clients book last slots', async () => {
    const hub = await prisma.hub.upsert({
      where: { code: 'TST' },
      update: {},
      create: { code: 'TST', name: 'Test Hub', lat: 1, lng: 1 },
    });

    const truck = await prisma.truck.create({
      data: {
        code: `TST-${Date.now()}`,
        status: TruckStatus.IN_TRANSIT,
        lat: 1,
        lng: 1,
        etaMinutes: 10,
        originHubId: hub.id,
        destinationHubId: hub.id,
        zoneCapacities: {
          create: {
            zone: TemperatureZone.CHILLED,
            totalSlots: 5,
            reservedSlots: 0,
          },
        },
      },
    });

    const bookings = Array.from({ length: 40 }, (_, i) =>
      prisma.$transaction(async (tx) => {
        const key = `surge-${truck.id}-${i}-${Date.now()}`;
        const body = {
          externalId: `EXT-${truck.id}-${i}-${Date.now()}`,
          zone: 'CHILLED',
          palletCount: 1,
          cargoType: 'PERISHABLE',
          spoilageDeadline: new Date(Date.now() + 3600_000).toISOString(),
        };
        const hash = hashRequestPayload(body);
        await tx.$executeRaw`
          INSERT INTO idempotency_record (key, request_hash, status, updated_at)
          VALUES (${key}, ${hash}, 'PROCESSING', NOW())
          ON CONFLICT (key) DO NOTHING
        `;
        const updated = await tx.$executeRaw`
          UPDATE zone_capacity
          SET reserved_slots = reserved_slots + 1
          WHERE truck_id = ${truck.id}
            AND zone = 'CHILLED'::"TemperatureZone"
            AND total_slots - reserved_slots >= 1
        `;
        if (Number(updated) === 0) {
          return 'conflict';
        }
        await tx.shipment.create({
          data: {
            externalId: body.externalId,
            zone: TemperatureZone.CHILLED,
            palletCount: 1,
            cargoType: 'PERISHABLE',
            spoilageDeadline: new Date(body.spoilageDeadline),
          },
        });
        return 'ok';
      }),
    );

    const results = await Promise.all(bookings);
    const cap = await prisma.zoneCapacity.findFirstOrThrow({
      where: { truckId: truck.id, zone: TemperatureZone.CHILLED },
    });

    expect(cap.reservedSlots).toBeLessThanOrEqual(cap.totalSlots);
    expect(results.filter((r) => r === 'ok').length).toBeLessThanOrEqual(5);
  });
});