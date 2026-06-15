import { z } from 'zod'

const CartItemSchema = z.object({
  productId: z.string().uuid(),
  qty: z.number().positive(),
  unitPrice: z.number().positive(),
  discountAmount: z.number().min(0).default(0),
  overridePrice: z.number().positive().optional(),
})

export const CreateTransactionSchema = z.object({
  shiftId: z.string().uuid(),
  customerId: z.string().uuid().optional().nullable(),
  waOrderId: z.string().uuid().optional().nullable(),
  pricingTier: z.enum(['RETAIL', 'GROSIR', 'MEMBER']).default('RETAIL'),
  items: z.array(CartItemSchema).min(1),
  discountAmount: z.number().min(0).default(0),
  paymentMethod: z.enum(['CASH', 'QRIS', 'TRANSFER', 'KASBON']),
  cashTendered: z.number().positive().optional(),
  notes: z.string().optional().nullable(),
  redeemPoints: z.number().int().min(0).optional().default(0),
})

export const VoidTransactionSchema = z.object({
  ownerPin: z.string().length(6).regex(/^\d{6}$/),
  reason: z.string().min(1),
})

export type CreateTransactionInput = z.infer<typeof CreateTransactionSchema>
export type VoidTransactionInput = z.infer<typeof VoidTransactionSchema>
