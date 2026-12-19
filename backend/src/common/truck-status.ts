import { TruckStatus } from '@prisma/client';

export const BOOKABLE_TRUCK_STATUSES: TruckStatus[] = [
  TruckStatus.AVAILABLE,
  TruckStatus.IN_TRANSIT,
];

export function isBookableStatus(status: TruckStatus): boolean {
  return BOOKABLE_TRUCK_STATUSES.includes(status);
}