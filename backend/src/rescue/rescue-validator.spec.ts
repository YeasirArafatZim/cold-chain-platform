import { TemperatureZone, TruckStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { validateRescuePlan } from './rescue-validator.js';
import type { TruckSnapshot } from './rescue-types.js';

const zone = TemperatureZone.CHILLED;
const deadline = new Date(Date.now() + 120 * 60_000);

function truck(
  id: number,
  free: number,
  eta = 30,
): TruckSnapshot {
  return {
    id,
    status: TruckStatus.IN_TRANSIT,
    lat: 23 + id * 0.01,
    lng: 90 + id * 0.01,
    etaMinutes: eta,
    reliability: 0.9,
    freeByZone: { [zone]: free },
  };
}

describe('validateRescuePlan', () => {
  it('rejects when combined free slots are insufficient', () => {
    const trucks = new Map([
      [1, truck(1, 2)],
      [10, truck(10, 2)],
    ]);
    expect(
      validateRescuePlan({
        distressedTruckId: 1,
        palletsToMove: 6,
        zone,
        spoilageDeadline: deadline,
        legs: [
          {
            fromTruckId: 1,
            toTruckId: 10,
            zone,
            palletCount: 6,
            etaMinutes: 20,
          },
        ],
        trucksById: trucks,
      }),
    ).toBe(false);
  });

  it('rejects when one leg exceeds that truck capacity despite enough combined', () => {
    const trucks = new Map([
      [1, truck(1, 0)],
      [10, truck(10, 8)],
      [11, truck(11, 4)],
    ]);
    expect(
      validateRescuePlan({
        distressedTruckId: 1,
        palletsToMove: 6,
        zone,
        spoilageDeadline: deadline,
        legs: [
          {
            fromTruckId: 1,
            toTruckId: 10,
            zone,
            palletCount: 9,
            etaMinutes: 20,
          },
          {
            fromTruckId: 1,
            toTruckId: 11,
            zone,
            palletCount: 1,
            etaMinutes: 25,
          },
        ],
        trucksById: trucks,
      }),
    ).toBe(false);
  });

  it('accepts valid single-truck rescue', () => {
    const trucks = new Map([
      [1, truck(1, 0)],
      [10, truck(10, 8)],
    ]);
    expect(
      validateRescuePlan({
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
            etaMinutes: 20,
          },
        ],
        trucksById: trucks,
      }),
    ).toBe(true);
  });
});