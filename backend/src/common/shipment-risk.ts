export type SpoilageRisk = 'ON_TIME' | 'AT_RISK' | 'CRITICAL';

export function spoilageRisk(
  spoilageDeadline: Date,
  etaMinutes: number,
  now: Date = new Date(),
): SpoilageRisk {
  const arrival = new Date(now.getTime() + etaMinutes * 60_000);
  if (arrival >= spoilageDeadline) {
    return 'CRITICAL';
  }
  const slackMs = spoilageDeadline.getTime() - arrival.getTime();
  if (slackMs < 90 * 60_000) {
    return 'AT_RISK';
  }
  return 'ON_TIME';
}