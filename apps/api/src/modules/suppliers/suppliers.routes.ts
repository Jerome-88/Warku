import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth } from '../../plugins/auth.plugin.js'
import {
  listSuppliers, getSupplier, createSupplier, updateSupplier,
  listPOs, createPO, updatePOStatus, receiveGoods,
} from './suppliers.service.js'

const CreateSupplierSchema = z.object({
  name: z.string().min(1),
  phone: z.string().optional(),
  address: z.string().optional(),
  paymentTerms: z.number().int().nonnegative().optional(),
  notes: z.string().optional(),
})

const CreatePOSchema = z.object({
  supplierId: z.string().uuid(),
  items: z.array(z.object({
    productId: z.string().uuid(),
    expectedQty: z.number().positive(),
    expectedPrice: z.number().positive(),
  })).min(1),
  expectedDelivery: z.string().optional(),
  notes: z.string().optional(),
})

const ReceiveGoodsSchema = z.object({
  items: z.array(z.object({
    poItemId: z.string().uuid(),
    receivedQty: z.number().positive(),
    actualPrice: z.number().positive(),
    batchNumber: z.string().optional(),
    expiryDate: z.string().optional(),
  })).min(1),
})

export default async function suppliersRoutes(app: FastifyInstance) {
  app.get('/', { preHandler: requireAuth() }, async () => listSuppliers(app))

  app.get('/:id', { preHandler: requireAuth() }, async (req, reply) => {
    const { id } = req.params as { id: string }
    try { return await getSupplier(app, id) }
    catch (e: any) { return reply.code(e.statusCode ?? 500).send({ error: e.message }) }
  })

  app.post('/', { preHandler: requireAuth('OWNER') }, async (req) => {
    return createSupplier(app, CreateSupplierSchema.parse(req.body))
  })

  app.patch('/:id', { preHandler: requireAuth('OWNER') }, async (req) => {
    const { id } = req.params as { id: string }
    return updateSupplier(app, id, CreateSupplierSchema.partial().parse(req.body))
  })

  // ── POs ──────────────────────────────────────────────────────────────────────

  app.get('/purchase-orders', { preHandler: requireAuth() }, async (req) => {
    const { supplierId } = req.query as { supplierId?: string }
    return listPOs(app, supplierId)
  })

  app.post('/purchase-orders', { preHandler: requireAuth('OWNER') }, async (req) => {
    return createPO(app, CreatePOSchema.parse(req.body), req.user!.userId)
  })

  app.patch('/purchase-orders/:id/status', { preHandler: requireAuth('OWNER') }, async (req, reply) => {
    const { id } = req.params as { id: string }
    const { status } = req.body as { status: 'ORDERED' | 'CANCELLED' }
    try { return await updatePOStatus(app, id, status) }
    catch (e: any) { return reply.code(e.statusCode ?? 500).send({ error: e.message }) }
  })

  app.post('/purchase-orders/:id/receive', { preHandler: requireAuth('OWNER') }, async (req, reply) => {
    const { id } = req.params as { id: string }
    try {
      return await receiveGoods(app, id, req.user!.userId, ReceiveGoodsSchema.parse(req.body).items)
    } catch (e: any) { return reply.code(e.statusCode ?? 500).send({ error: e.message }) }
  })
}
