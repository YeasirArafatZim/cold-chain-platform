import { z } from 'zod';

export const createBookingSchema = z.object({
  externalId: z.string().min(1),
  originHubCode: z.string().min(1),
  destinationHubCode: z.string().min(1),
  zone: z.enum(['FROZEN', 'CHILLED']),
  palletCount: z.number().int().positive(),
  cargoType: z.enum(['PHARMA', 'SEAFOOD', 'PERISHABLE']),
  spoilageDeadline: z.string().datetime(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;