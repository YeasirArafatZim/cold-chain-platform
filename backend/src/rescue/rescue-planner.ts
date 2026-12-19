import type { TemperatureZone } from '@prisma/client';
import { isBookableStatus } from '../common/truck-status.js';
import { transferMinutes } from '../common/geo.js';
import type { RescueLegDraft, RescuePlanDraft, TruckSnapshot } from './rescue-types.js';
import { validateRescuePlan } from './rescue-validator.js';

export function buildFeasibleRescuePlans(
  shipmentId: number,
  distressedTruckId: number,
  palletsToMove: number,
  zone: TemperatureZone,
  spoilageDeadline: Date,
  distressed: TruckSnapshot,
  candidates: TruckSnapshot[],
  now: Date = new Date(),
): RescuePlanDraft[] {
  const active = candidates
    .filter(
      (t) =>
        t.id !== distressedTruckId &&
        isBookableStatus(t.status) &&
        (t.freeByZone[zone] ?? 0) > 0,
    )
    .sort((a, b) => (b.freeByZone[zone] ?? 0) - (a.freeByZone[zone] ?? 0));

  const trucksById = new Map<number, TruckSnapshot>([
    [distressed.id, distressed],
    ...active.map((t) => [t.id, t] as const),
  ]);

  const plans: RescuePlanDraft[] = [];

  for (const single of active) {
    const free = single.freeByZone[zone] ?? 0;
    if (free < palletsToMove) {
      continue;
    }
    const eta = transferMinutes(
      distressed.lat,
      distressed.lng,
      single.lat,
      single.lng,
    );
    const legs: RescueLegDraft[] = [
      {
        fromTruckId: distressedTruckId,
        toTruckId: single.id,
        zone,
        palletCount: palletsToMove,
        etaMinutes: eta,
      },
    ];
    const plan: RescuePlanDraft = {
      shipmentId,
      distressedTruckId,
      palletsToMove,
      zone,
      spoilageDeadline,
      legs,
    };
    if (
      validateRescuePlan({
        distressedTruckId,
        palletsToMove,
        zone,
        spoilageDeadline,
        legs,
        trucksById,
        now,
      })
    ) {
      plans.push(plan);
    }
  }

  if (palletsToMove > 1 && active.length >= 2) {
    const greedyLegs: RescueLegDraft[] = [];
    let remaining = palletsToMove;
    for (const target of active) {
      if (remaining <= 0) break;
      const free = target.freeByZone[zone] ?? 0;
      if (free <= 0) continue;
      const take = Math.min(remaining, free);
      if (take <= 0) continue;
      const eta = transferMinutes(
        distressed.lat,
        distressed.lng,
        target.lat,
        target.lng,
      );
      greedyLegs.push({
        fromTruckId: distressedTruckId,
        toTruckId: target.id,
        zone,
        palletCount: take,
        etaMinutes: eta,
      });
      remaining -= take;
    }
    if (remaining === 0 && greedyLegs.length > 1) {
      const plan: RescuePlanDraft = {
        shipmentId,
        distressedTruckId,
        palletsToMove,
        zone,
        spoilageDeadline,
        legs: greedyLegs,
      };
      if (
        validateRescuePlan({
          distressedTruckId,
          palletsToMove,
          zone,
          spoilageDeadline,
          legs: greedyLegs,
          trucksById,
          now,
        })
      ) {
        plans.push(plan);
      }
    }
  }

  const seen = new Set<string>();
  return plans.filter((p) => {
    const key = p.legs
      .map((l) => `${l.toTruckId}:${l.palletCount}`)
      .join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}