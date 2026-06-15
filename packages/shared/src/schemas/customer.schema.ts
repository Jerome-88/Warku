import { z } from 'zod'

export const CreateCustomerSchema = z.object({
  name: z.string().min(1).max(200),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  customerType: z.enum(['RETAIL', 'GROSIR', 'MEMBER']).default('RETAIL'),
  notes: z.string().optional().nullable(),
})

export const UpdateCustomerSchema = CreateCustomerSchema.partial()

export const KasbonPaymentSchema = z.object({
  amount: z.number().positive(),
  notes: z.string().optional().nullable(),
})

export const CustomerQuerySchema = z.object({
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export type CreateCustomerInput = z.infer<typeof CreateCustomerSchema>
export type UpdateCustomerInput = z.infer<typeof UpdateCustomerSchema>
export type KasbonPaymentInput = z.infer<typeof KasbonPaymentSchema>
