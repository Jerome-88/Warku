import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth } from '../../plugins/auth.plugin.js'

const CreateCashFlowSchema = z.object({
  type: z.enum(['IN', 'OUT']),
  amount: z.number().positive(),
  notes: z.string().min(1),
  flowDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export default async function cashflowRoutes(app: FastifyInstance) {
  // POST /api/v1/cashflow — manual entry
  app.post('/', { preHandler: requireAuth('OWNER') }, async (req, reply) => {
    const data = CreateCashFlowSchema.parse(req.body)
    const entry = await app.prisma.cashFlow.create({
      data: {
        type: data.type as any,
        category: 'MANUAL' as any,
        amount: data.amount,
        notes: data.notes,
        flowDate: new Date(data.flowDate),
        createdBy: req.user!.userId,
      },
    })
    return reply.code(201).send(entry)
  })
}
