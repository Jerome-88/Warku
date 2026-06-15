import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth } from '../../plugins/auth.plugin.js'
import {
  listCustomers, getCustomer, createCustomer, updateCustomer,
  getKasbonBalance, recordKasbonPayment, redeemLoyaltyPoints,
} from './customers.service.js'

const CreateCustomerSchema = z.object({
  name: z.string().min(1),
  phone: z.string().optional(),
  address: z.string().optional(),
  customerType: z.enum(['RETAIL', 'WHOLESALE', 'RESELLER']).optional(),
  notes: z.string().optional(),
})

const KasbonPaymentSchema = z.object({
  amount: z.number().positive(),
  notes: z.string().optional(),
})

export default async function customersRoutes(app: FastifyInstance) {
  app.get('/', { preHandler: requireAuth() }, async (req) => {
    const { q } = req.query as { q?: string }
    return listCustomers(app, q)
  })

  app.get('/:id', { preHandler: requireAuth() }, async (req, reply) => {
    const { id } = req.params as { id: string }
    try { return await getCustomer(app, id) }
    catch (e: any) { return reply.code(e.statusCode ?? 500).send({ error: e.message }) }
  })

  app.post('/', { preHandler: requireAuth() }, async (req) => {
    return createCustomer(app, CreateCustomerSchema.parse(req.body))
  })

  app.patch('/:id', { preHandler: requireAuth() }, async (req) => {
    const { id } = req.params as { id: string }
    return updateCustomer(app, id, CreateCustomerSchema.partial().parse(req.body))
  })

  // Kasbon balance
  app.get('/:id/kasbon', { preHandler: requireAuth() }, async (req) => {
    const { id } = req.params as { id: string }
    const balance = await getKasbonBalance(app, id)
    return { balance }
  })

  // Record payment
  app.post('/:id/kasbon/pay', { preHandler: requireAuth() }, async (req, reply) => {
    const { id } = req.params as { id: string }
    try {
      const { amount, notes } = KasbonPaymentSchema.parse(req.body)
      return await recordKasbonPayment(app, id, amount, notes)
    } catch (e: any) { return reply.code(e.statusCode ?? 500).send({ error: e.message }) }
  })

  // Redeem loyalty points  (1 pt = Rp100 discount)
  app.post('/:id/loyalty/redeem', { preHandler: requireAuth() }, async (req, reply) => {
    const { id } = req.params as { id: string }
    const { points } = z.object({ points: z.number().int().positive() }).parse(req.body)
    try {
      return await redeemLoyaltyPoints(app, id, points)
    } catch (e: any) { return reply.code(e.statusCode ?? 500).send({ error: e.message }) }
  })
}
