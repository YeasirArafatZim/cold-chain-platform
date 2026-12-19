import { TruckStatus, type TemperatureZone } from '@prisma/client';
import { transferMinutes } from '../common/geo.js';
import { isBookableStatus } from '../common/truck-status.js';
import type { TruckSnapshot } from './rescue-types.js';
import { validateRescuePlan } from './rescue-validator.js';

export type CandidateRow = {
  truckId: number;
  truckCode: string;
  registrationNumber: string;
  temperature: TemperatureZone | null;
  freeSlots: number;
  totalSlots: number;
  etaMinutes: number;
  ranking: number | null;
  status: 'ranked' | 'rejected';
  explanation: string;
};

type TruckRow = TruckSnapshot & {
  code: string;
  registrationNumber: string;
  originHubId: number;
  destinationHubId: number;
  zonesSupported: TemperatureZone[];
  totalByZone?: Partial<Record<TemperatureZone, number>>;
};

export function evaluateRescueCandidates(input: {
  distressedTruckId: number;
  distressedOriginHubId: number;
  distressedDestHubId: number;
  distressed: TruckRow;
  shipmentZone: TemperatureZone;
  palletsToMove: number;
  spoilageDeadline: Date;
  candidates: TruckRow[];
  shipmentOriginHubId: number;
  shipmentDestHubId: number;
  now?: Date;
}): CandidateRow[] {
  const now = input.now ?? new Date();
  const rows: CandidateRow[] = [];

  const sameCorridorAvailable = input.candidates.some(
    (c) =>
      c.id !== input.distressedTruckId &&
      isBookableStatus(c.status) &&
      c.originHubId === input.shipmentOriginHubId &&
      c.destinationHubId === input.shipmentDestHubId &&
      (c.freeByZone[input.shipmentZone] ?? 0) >= input.palletsToMove &&
      c.zonesSupported.includes(input.shipmentZone),
  );

  for (const truck of input.candidates) {
    if (truck.id === input.distressedTruckId) {
      continue;
    }

    const zoneCap = truck.zonesSupported.find((z) => z === input.shipmentZone);
    const free = zoneCap ? (truck.freeByZone[input.shipmentZone] ?? 0) : 0;
    const total = truck.totalByZone?.[input.shipmentZone] ?? free;

    const transfer = transferMinutes(
      input.distressed.lat,
      input.distressed.lng,
      truck.lat,
      truck.lng,
    );
    const eta = transfer + truck.etaMinutes;

    let explanation = '';

    if (!zoneCap) {
      explanation =
        'Rejected: truck does not support required temperature zone';
      rows.push({
        truckId: truck.id,
        truckCode: truck.code,
        registrationNumber: truck.registrationNumber,
        temperature: null,
        freeSlots: 0,
        totalSlots: 0,
        etaMinutes: eta,
        ranking: null,
        status: 'rejected',
        explanation,
      });
      continue;
    }

    if (!isBookableStatus(truck.status)) {
      explanation = `Rejected: operational status ${truck.status}`;
      rows.push({
        truckId: truck.id,
        truckCode: truck.code,
        registrationNumber: truck.registrationNumber,
        temperature: input.shipmentZone,
        freeSlots: free,
        totalSlots: total || free,
        etaMinutes: eta,
        ranking: null,
        status: 'rejected',
        explanation,
      });
      continue;
    }

    if (free < input.palletsToMove) {
      explanation = `Rejected: insufficient capacity (${free} free, need ${input.palletsToMove})`;
      rows.push({
        truckId: truck.id,
        truckCode: truck.code,
        registrationNumber: truck.registrationNumber,
        temperature: input.shipmentZone,
        freeSlots: free,
        totalSlots: total || free,
        etaMinutes: eta,
        ranking: null,
        status: 'rejected',
        explanation,
      });
      continue;
    }

    const arrival = new Date(now.getTime() + eta * 60_000);
    if (arrival >= input.spoilageDeadline) {
      explanation = 'Rejected: ETA misses spoilage deadline';
      rows.push({
        truckId: truck.id,
        truckCode: truck.code,
        registrationNumber: truck.registrationNumber,
        temperature: input.shipmentZone,
        freeSlots: free,
        totalSlots: total || free,
        etaMinutes: eta,
        ranking: null,
        status: 'rejected',
        explanation,
      });
      continue;
    }

    if (
      sameCorridorAvailable &&
      (truck.originHubId !== input.shipmentOriginHubId ||
        truck.destinationHubId !== input.shipmentDestHubId)
    ) {
      explanation = 'Rejected: route mismatch while same-corridor truck available';
      rows.push({
        truckId: truck.id,
        truckCode: truck.code,
        registrationNumber: truck.registrationNumber,
        temperature: input.shipmentZone,
        freeSlots: free,
        totalSlots: total || free,
        etaMinutes: eta,
        ranking: null,
        status: 'rejected',
        explanation,
      });
      continue;
    }

    const valid = validateRescuePlan({
      distressedTruckId: input.distressedTruckId,
      palletsToMove: input.palletsToMove,
      zone: input.shipmentZone,
      spoilageDeadline: input.spoilageDeadline,
      legs: [
        {
          fromTruckId: input.distressedTruckId,
          toTruckId: truck.id,
          zone: input.shipmentZone,
          palletCount: input.palletsToMove,
          etaMinutes: transfer,
        },
      ],
      trucksById: new Map([
        [input.distressedTruckId, input.distressed],
        [truck.id, truck],
      ]),
      now,
    });

    if (!valid) {
      explanation = 'Rejected: failed safety validation';
      rows.push({
        truckId: truck.id,
        truckCode: truck.code,
        registrationNumber: truck.registrationNumber,
        temperature: input.shipmentZone,
        freeSlots: free,
        totalSlots: total || free,
        etaMinutes: eta,
        ranking: null,
        status: 'rejected',
        explanation,
      });
      continue;
    }

    const sameCorridor =
      truck.originHubId === input.shipmentOriginHubId &&
      truck.destinationHubId === input.shipmentDestHubId
        ? 1
        : 0;
    const slack =
      (input.spoilageDeadline.getTime() - arrival.getTime()) / 60_000;
    explanation = `Accepted: temperature match, ${free} free slots, ETA ${eta} min`;
    const score = sameCorridor * 10_000 + free * 100 - eta + slack;
    rows.push({
      truckId: truck.id,
      truckCode: truck.code,
      registrationNumber: truck.registrationNumber,
      temperature: input.shipmentZone,
      freeSlots: free,
      totalSlots: total,
      etaMinutes: eta,
      ranking: null,
      status: 'ranked',
      explanation,
      sortScore: score,
    } as CandidateRow & { sortScore: number });
  }

  const ranked = (
    rows.filter((r) => r.status === 'ranked') as (CandidateRow & {
      sortScore: number;
    })[]
  ).sort((a, b) => b.sortScore - a.sortScore);

  const rankedClean = ranked
    .sort((a, b) => b.sortScore - a.sortScore)
    .map((r, index) => {
      const { sortScore: _s, ...rest } = r;
      return { ...rest, ranking: index + 1 };
    });

  const rejected = rows.filter((r) => r.status === 'rejected');
  return [...rankedClean, ...rejected];
}