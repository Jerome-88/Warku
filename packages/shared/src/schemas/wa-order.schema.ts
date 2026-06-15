import { z } from 'zod'

export const RejectWAOrderSchema = z.object({
  reason: z.string().min(1),
})

export const WAOrderQuerySchema = z.object({
  status: z.enum(['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'COMPLETED', 'CANCELLED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

export type RejectWAOrderInput = z.infer<typeof RejectWAOrderSchema>
