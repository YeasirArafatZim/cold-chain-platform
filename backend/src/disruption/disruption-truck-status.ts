import { DisruptionKind, TruckStatus } from '@prisma/client';

export function truckStatusAfterDisruption(kind: DisruptionKind): TruckStatus {
  switch (kind) {
    case DisruptionKind.COOLING_FAILURE:
    case DisruptionKind.TEMPERATURE_DEVIATION:
      return TruckStatus.COOLING_FAILURE;
    case DisruptionKind.TRUCK_BREAKDOWN:
      return TruckStatus.MAINTENANCE;
    case DisruptionKind.ROUTE_DISRUPTION:
    case DisruptionKind.DELAYED_DELIVERY:
      return TruckStatus.DELAYED;
    default:
      return TruckStatus.DELAYED;
  }
}