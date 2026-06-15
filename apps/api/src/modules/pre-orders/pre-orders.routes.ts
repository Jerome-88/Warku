import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth } from '../../plugins/auth.plugin.js'

const CreatePreOrderSchema = z.object({
  productId: z.string().uuid(),
  customerPhone: z.string().min(8),
  qty: z.number().positive(),
})

export default async function preOrdersRoutes(app: FastifyInstance) {
  // List all waiting entries (OWNER)
  app.get('/', { preHandler: requireAuth('OWNER') }, async (req) => {
    const { productId } = req.query as { productId?: string }
    return app.prisma.preOrderWaiting.findMany({
      where: {
        notified: false,
        ...(productId ? { productId } : {}),
      },
      include: { product: { select: { name: true, unit: true } } },
      orderBy: { createdAt: 'asc' },
    })
  })

  // Customer registers interest (public — used by WA bot)
  app.post('/', async (req) => {
    const data = CreatePreOrderSchema.parse(req.body)
    return app.prisma.preOrderWaiting.create({ data })
  })

  // Mark notified (OWNER after restocking)
  app.patch('/:id/notify', { preHandler: requireAuth('OWNER') }, async (req, reply) => {
    const { id } = req.params as { id: string }
    const entry = await app.prisma.preOrderWaiting.findUnique({ where: { id } })
    if (!entry) return reply.code(404).send({ error: 'Not found' })
    return app.prisma.preOrderWaiting.update({ where: { id }, data: { notified: true } })
  })
}
