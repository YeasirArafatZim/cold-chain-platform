import { distanceKm } from '../common/geo.js';
import type { RescuePlanDraft, TruckSnapshot } from './rescue-types.js';

export type RankedPlan = RescuePlanDraft & {
  score: number;
  rationale: string;
};

export function rankRescuePlans(
  plans: RescuePlanDraft[],
  distressed: TruckSnapshot,
  trucksById: Map<number, TruckSnapshot>,
  spoilageDeadline: Date,
  now: Date = new Date(),
): RankedPlan[] {
  const deadlineMs = spoilageDeadline.getTime();

  const scored = plans.map((plan) => {
    const primaryLeg = plan.legs[0];
    const target = trucksById.get(primaryLeg?.toTruckId ?? -1);
    const transferKm =
      target !== undefined
        ? distanceKm(distressed.lat, distressed.lng, target.lat, target.lng)
        : 9999;

    const minArrivalMinutes =
      plan.legs.reduce((min, leg) => {
        const t = trucksById.get(leg.toTruckId);
        const arrival = leg.etaMinutes + (t?.etaMinutes ?? 9999);
        return Math.min(min, arrival);
      }, Number.POSITIVE_INFINITY) ?? 9999;

    const slackMinutes = (deadlineMs - now.getTime()) / 60_000 - minArrivalMinutes;
    const spareAfter =
      plan.legs.reduce((sum, leg) => {
        const t = trucksById.get(leg.toTruckId);
        const free = t?.freeByZone[plan.zone] ?? 0;
        return sum + (free - leg.palletCount);
      }, 0) / Math.max(plan.legs.length, 1);

    const reliability =
      plan.legs.reduce((sum, leg) => {
        const t = trucksById.get(leg.toTruckId);
        return sum + (t?.reliability ?? 0);
      }, 0) / Math.max(plan.legs.length, 1);

    const score =
      slackMinutes * 10 +
      spareAfter * 5 +
      reliability * 100 -
      transferKm * 2;

    const rationale =
      `${Math.round(spareAfter)} free ${plan.zone.toLowerCase()} slots after move, ` +
      `${Math.round(slackMinutes)} min slack, ${Math.round(transferKm)} km`;

    return { ...plan, score, rationale };
  });

  return scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const aid = a.legs[0]?.toTruckId ?? 0;
    const bid = b.legs[0]?.toTruckId ?? 0;
    return aid - bid;
  });
}