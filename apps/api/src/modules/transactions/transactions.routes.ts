import { z } from 'zod'
import type { FastifyInstance } from 'fastify'
import { CreateTransactionSchema, VoidTransactionSchema } from '@warku/shared'
import { requireAuth } from '../../plugins/auth.plugin.js'
import { createTransaction, voidTransaction, getTransaction } from './transactions.service.js'

export default async function transactionsRoutes(app: FastifyInstance) {
  app.post('/', { preHandler: requireAuth() }, async (request, reply) => {
    const data = CreateTransactionSchema.parse(request.body)
    const result = await createTransaction(app, data, request.user!.userId)
    return reply.code(201).send(result)
  })

  app.get('/:id', { preHandler: requireAuth() }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    return getTransaction(app, id)
  })

  app.post('/:id/void', { preHandler: requireAuth() }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const data = VoidTransactionSchema.parse(request.body)
    await voidTransaction(app, id, data, request.user!.userId)
    return { ok: true }
  })
}
