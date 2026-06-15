import { z } from 'zod'

export const CreateBatchSchema = z.object({
  productId: z.string().uuid(),
  purchasePrice: z.number().positive(),
  quantity: z.number().positive(),
  expiryDate: z.string().date().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  batchNumber: z.string().optional().nullable(),
})

export const StockMovementQuerySchema = z.object({
  product_id: z.string().uuid().optional(),
  type: z.enum(['PURCHASE', 'SALE', 'VOID_REVERSAL', 'RETURN_IN', 'RETURN_OUT', 'OPNAME', 'ADJUSTMENT']).optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

export const OpnameSchema = z.object({
  items: z.array(z.object({
    productId: z.string().uuid(),
    physicalCount: z.number().min(0),
    notes: z.string().optional(),
  })).min(1),
})

export type CreateBatchInput = z.infer<typeof CreateBatchSchema>
export type OpnameInput = z.infer<typeof OpnameSchema>
