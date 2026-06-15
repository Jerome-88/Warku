import { z } from 'zod'
import type { FastifyInstance } from 'fastify'
import {
  ProductQuerySchema,
  CreateProductSchema,
  UpdateProductSchema,
  CreateProductPriceSchema,
} from '@warku/shared'
import { requireAuth } from '../../plugins/auth.plugin.js'
import { invalidateCatalogCache } from '../../wa/claude.service.js'
import {
  getProducts,
  getProductById,
  getProductByBarcode,
  createProduct,
  updateProduct,
  softDeleteProduct,
  getStock,
  getProductHpp,
  getProductPrices,
  createProductPrice,
  updateProductPrice,
  getCategories,
  createCategory,
  updateCategory,
} from './products.service.js'

export default async function productsRoutes(app: FastifyInstance) {
  // ── Categories ──────────────────────────────────────────────────────────

  app.get('/categories', { preHandler: requireAuth() }, async () => {
    return getCategories(app)
  })

  app.post('/categories', { preHandler: requireAuth('OWNER') }, async (request, reply) => {
    const { name } = z.object({ name: z.string().min(1).max(100) }).parse(request.body)
    const cat = await createCategory(app, name)
    return reply.code(201).send(cat)
  })

  app.patch('/categories/:id', { preHandler: requireAuth('OWNER') }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const { name } = z.object({ name: z.string().min(1).max(100) }).parse(request.body)
    return updateCategory(app, id, name)
  })

  // ── Products ────────────────────────────────────────────────────────────

  app.get('/', { preHandler: requireAuth() }, async (request) => {
    const query = ProductQuerySchema.parse(request.query)
    return getProducts(app, query)
  })

  app.post('/', { preHandler: requireAuth('OWNER') }, async (request, reply) => {
    const data = CreateProductSchema.parse(request.body)
    const product = await createProduct(app, data)
    invalidateCatalogCache().catch(() => {})
    return reply.code(201).send(product)
  })

  // Barcode lookup — must be before /:id to avoid conflict
  app.get('/barcode/:barcode', { preHandler: requireAuth() }, async (request) => {
    const { barcode } = z.object({ barcode: z.string().min(1) }).parse(request.params)
    return getProductByBarcode(app, barcode)
  })

  app.get('/:id', { preHandler: requireAuth() }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    return getProductById(app, id)
  })

  app.patch('/:id', { preHandler: requireAuth('OWNER') }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const data = UpdateProductSchema.parse(request.body)
    const product = await updateProduct(app, id, data)
    invalidateCatalogCache().catch(() => {})
    return product
  })

  app.delete('/:id', { preHandler: requireAuth('OWNER') }, async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    await softDeleteProduct(app, id)
    invalidateCatalogCache().catch(() => {})
    return reply.send({ ok: true })
  })

  app.get('/:id/stock', { preHandler: requireAuth() }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const currentStock = await getStock(app, id)
    return { productId: id, currentStock }
  })

  app.get('/:id/hpp', { preHandler: requireAuth() }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const hppPrice = await getProductHpp(app, id)
    return { productId: id, hppPrice }
  })

  // ── Prices ──────────────────────────────────────────────────────────────

  app.get('/:id/prices', { preHandler: requireAuth() }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    return getProductPrices(app, id)
  })

  app.post('/:id/prices', { preHandler: requireAuth('OWNER') }, async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const data = CreateProductPriceSchema.parse(request.body)
    const price = await createProductPrice(app, id, data)
    invalidateCatalogCache().catch(() => {})
    return reply.code(201).send(price)
  })

  app.patch('/:id/prices/:priceId', { preHandler: requireAuth('OWNER') }, async (request) => {
    const { id, priceId } = z
      .object({ id: z.string().uuid(), priceId: z.string().uuid() })
      .parse(request.params)
    const data = CreateProductPriceSchema.partial().parse(request.body)
    const price = await updateProductPrice(app, id, priceId, data)
    invalidateCatalogCache().catch(() => {})
    return price
  })
}
