import { z } from 'zod'

export const CreateSupplierSchema = z.object({
  name: z.string().min(1).max(200),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  paymentTerms: z.number().int().min(0).default(0),
  notes: z.string().optional().nullable(),
})

export const UpdateSupplierSchema = CreateSupplierSchema.partial()

export const CreatePurchaseOrderSchema = z.object({
  supplierId: z.string().uuid(),
  expectedDelivery: z.string().date().optional().nullable(),
  notes: z.string().optional().nullable(),
  items: z.array(z.object({
    productId: z.string().uuid(),
    expectedQty: z.number().positive(),
    expectedPrice: z.number().positive(),
  })).min(1),
})

export const ReceiveGoodsSchema = z.object({
  items: z.array(z.object({
    poItemId: z.string().uuid(),
    receivedQty: z.number().positive(),
    actualPrice: z.number().positive(),
    expiryDate: z.string().date().optional().nullable(),
    batchNumber: z.string().optional().nullable(),
  })).min(1),
})

export type CreateSupplierInput = z.infer<typeof CreateSupplierSchema>
export type UpdateSupplierInput = z.infer<typeof UpdateSupplierSchema>
export type CreatePurchaseOrderInput = z.infer<typeof CreatePurchaseOrderSchema>
export type ReceiveGoodsInput = z.infer<typeof ReceiveGoodsSchema>
