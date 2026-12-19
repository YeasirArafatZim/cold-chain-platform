import type { RescueLegDraft, RescuePlanDraft, TruckSnapshot } from './rescue-types.js';
import { isBookableStatus } from '../common/truck-status.js';

export type RescueValidationContext = {
  distressedTruckId: number;
  palletsToMove: number;
  zone: RescuePlanDraft['zone'];
  spoilageDeadline: Date;
  legs: RescueLegDraft[];
  trucksById: Map<number, TruckSnapshot>;
  now?: Date;
};

export function validateRescuePlan(ctx: RescueValidationContext): boolean {
  const now = ctx.now ?? new Date();
  if (ctx.palletsToMove <= 0) {
    return false;
  }
  if (ctx.spoilageDeadline <= now) {
    return false;
  }

  const legSum = ctx.legs.reduce((s, l) => s + l.palletCount, 0);
  if (legSum !== ctx.palletsToMove) {
    return false;
  }

  const targetsUsed = new Set<number>();
  let combinedFree = 0;

  for (const leg of ctx.legs) {
    if (leg.palletCount <= 0) {
      return false;
    }
    if (leg.toTruckId === ctx.distressedTruckId) {
      return false;
    }
    if (leg.zone !== ctx.zone) {
      return false;
    }
    if (targetsUsed.has(leg.toTruckId)) {
      return false;
    }
    targetsUsed.add(leg.toTruckId);

    const target = ctx.trucksById.get(leg.toTruckId);
    if (!target || !isBookableStatus(target.status)) {
      return false;
    }

    const free = target.freeByZone[ctx.zone] ?? 0;
    if (leg.palletCount > free) {
      return false;
    }
    combinedFree += free;

    const arrivalMinutes = leg.etaMinutes + target.etaMinutes;
    const arrivalTime = new Date(now.getTime() + arrivalMinutes * 60_000);
    if (arrivalTime >= ctx.spoilageDeadline) {
      return false;
    }
  }

  return combinedFree >= ctx.palletsToMove;
}