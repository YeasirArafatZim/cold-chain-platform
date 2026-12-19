import type { TemperatureZone, TruckStatus } from '@prisma/client';

export type TruckSnapshot = {
  id: number;
  status: TruckStatus;
  lat: number;
  lng: number;
  etaMinutes: number;
  reliability: number;
  freeByZone: Partial<Record<TemperatureZone, number>>;
};

export type RescueLegDraft = {
  fromTruckId: number;
  toTruckId: number;
  zone: TemperatureZone;
  palletCount: number;
  etaMinutes: number;
};

export type RescuePlanDraft = {
  shipmentId: number;
  distressedTruckId: number;
  palletsToMove: number;
  zone: TemperatureZone;
  spoilageDeadline: Date;
  legs: RescueLegDraft[];
};