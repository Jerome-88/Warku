import { z } from 'zod'

const UnitEnum = z.enum(['pcs', 'kg', 'liter', 'pak', 'karton', 'gram', 'ml'])
const PricingTierEnum = z.enum(['RETAIL', 'GROSIR', 'MEMBER'])

export const CreateProductSchema = z.object({
  name: z.string().min(1).max(200),
  barcode: z.string().optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  unit: UnitEnum,
  description: z.string().optional().nullable(),
  imageUrl: z.string().url().optional().nullable(),
  minStock: z.number().min(0).default(0),
})

export const UpdateProductSchema = CreateProductSchema.partial()

export const CreateProductPriceSchema = z.object({
  tier: PricingTierEnum,
  minQty: z.number().min(0).default(1),
  price: z.number().positive(),
})

export const UpdateProductPriceSchema = CreateProductPriceSchema.partial()

export const ProductQuerySchema = z.object({
  q: z.string().optional(),
  category: z.string().uuid().optional(),
  low_stock: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(20),
})

export type CreateProductInput = z.infer<typeof CreateProductSchema>
export type UpdateProductInput = z.infer<typeof UpdateProductSchema>
export type CreateProductPriceInput = z.infer<typeof CreateProductPriceSchema>
export type ProductQueryInput = z.infer<typeof ProductQuerySchema>
