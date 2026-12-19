import { z } from 'zod';

export const createDisruptionSchema = z.object({
  truckId: z.number().int().positive(),
  kind: z.enum([
    'COOLING_FAILURE',
    'TEMPERATURE_DEVIATION',
    'TRUCK_BREAKDOWN',
    'ROUTE_DISRUPTION',
    'DELAYED_DELIVERY',
  ]),
});

export type CreateDisruptionInput = z.infer<typeof createDisruptionSchema>;