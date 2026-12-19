import { TemperatureZone, TruckStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { rankRescuePlans } from './rescue-ranker.js';
import type { RescuePlanDraft, TruckSnapshot } from './rescue-types.js';

const zone = TemperatureZone.CHILLED;
const deadline = new Date(Date.now() + 180 * 60_000);

describe('rankRescuePlans', () => {
  it('produces stable ordering for identical inputs', () => {
    const distressed: TruckSnapshot = {
      id: 1,
      status: TruckStatus.COOLING_FAILED,
      lat: 23.5,
      lng: 91,
      etaMinutes: 40,
      reliability: 0.5,
      freeByZone: { [zone]: 0 },
    };
    const t10: TruckSnapshot = {
      id: 10,
      status: TruckStatus.IN_TRANSIT,
      lat: 23.6,
      lng: 91.1,
      etaMinutes: 30,
      reliability: 0.95,
      freeByZone: { [zone]: 10 },
    };
    const t11: TruckSnapshot = {
      id: 11,
      status: TruckStatus.IN_TRANSIT,
      lat: 24,
      lng: 92,
      etaMinutes: 60,
      reliability: 0.7,
      freeByZone: { [zone]: 10 },
    };
    const map = new Map([
      [10, t10],
      [11, t11],
    ]);

    const base: RescuePlanDraft = {
      shipmentId: 1,
      distressedTruckId: 1,
      palletsToMove: 4,
      zone,
      spoilageDeadline: deadline,
      legs: [
        {
          fromTruckId: 1,
          toTruckId: 10,
          zone,
          palletCount: 4,
          etaMinutes: 15,
        },
      ],
    };

    const planB: RescuePlanDraft = {
      ...base,
      legs: [
        {
          fromTruckId: 1,
          toTruckId: 11,
          zone,
          palletCount: 4,
          etaMinutes: 40,
        },
      ],
    };

    const a = rankRescuePlans([base, planB], distressed, map, deadline);
    const b = rankRescuePlans([base, planB], distressed, map, deadline);
    expect(a.map((p) => p.legs[0]?.toTruckId)).toEqual(
      b.map((p) => p.legs[0]?.toTruckId),
    );
    expect(a[0]?.legs[0]?.toTruckId).toBe(10);
  });
});