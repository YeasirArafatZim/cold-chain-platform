import { createHash } from 'node:crypto';

export function hashRequestPayload(payload: unknown): string {
  const normalized =
    payload !== null && typeof payload === 'object' && !Array.isArray(payload)
      ? JSON.stringify(payload, Object.keys(payload).sort())
      : JSON.stringify(payload);
  return createHash('sha256').update(normalized).digest('hex');
}