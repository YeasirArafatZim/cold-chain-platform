import { TemperatureZone, TruckStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { evaluateRescueCandidates } from './rescue-candidates.js';

describe('evaluateRescueCandidates', () => {
  it('rejects frozen truck for chilled cargo even with more capacity', () => {
    const deadline = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const rows = evaluateRescueCandidates({
      distressedTruckId: 1,
      distressedOriginHubId: 1,
      distressedDestHubId: 2,
      distressed: {
        id: 1,
        status: TruckStatus.COOLING_FAILURE,
        lat: 23,
        lng: 90,
        etaMinutes: 40,
        reliability: 0.5,
        freeByZone: { CHILLED: 0 },
        code: 'T-DIST',
        registrationNumber: 'REG-1',
        originHubId: 1,
        destinationHubId: 2,
        zonesSupported: ['CHILLED'],
      },
      shipmentZone: TemperatureZone.CHILLED,
      palletsToMove: 2,
      spoilageDeadline: deadline,
      shipmentOriginHubId: 1,
      shipmentDestHubId: 2,
      candidates: [
        {
          id: 99,
          status: TruckStatus.IN_TRANSIT,
          lat: 23.1,
          lng: 90.1,
          etaMinutes: 20,
          reliability: 0.99,
          code: 'FROZEN-BIG',
          registrationNumber: 'FZ-99',
          originHubId: 1,
          destinationHubId: 2,
          zonesSupported: [TemperatureZone.FROZEN],
          freeByZone: { FROZEN: 50 },
          totalByZone: { FROZEN: 50 },
        },
        {
          id: 10,
          status: TruckStatus.IN_TRANSIT,
          lat: 23.2,
          lng: 90.2,
          etaMinutes: 30,
          reliability: 0.9,
          code: 'CHILLED-OK',
          registrationNumber: 'CH-10',
          originHubId: 1,
          destinationHubId: 2,
          zonesSupported: [TemperatureZone.CHILLED],
          freeByZone: { CHILLED: 4 },
          totalByZone: { CHILLED: 6 },
        },
      ],
    });

    const frozen = rows.find((r) => r.truckCode === 'FROZEN-BIG');
    expect(frozen?.status).toBe('rejected');
    expect(frozen?.explanation).toMatch(/temperature/i);
    expect(rows.find((r) => r.truckCode === 'CHILLED-OK')?.ranking).toBe(1);
  });
});