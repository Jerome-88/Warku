import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth } from '../../plugins/auth.plugin.js'
import { listWAOrders, approveWAOrder, rejectWAOrder } from './wa-orders.service.js'
import { getIO } from '../../plugins/socket.plugin.js'
import { sendOrderConfirmation, sendOrderRejection } from '../../wa/order.handler.js'

const ApproveSchema = z.object({ shiftId: z.string().uuid() })
const RejectSchema = z.object({ reason: z.string().min(1) })

export default async function waOrdersRoutes(app: FastifyInstance) {
  // GET /wa-orders?status=PENDING_APPROVAL
  app.get('/', { preHandler: requireAuth('OWNER') }, async (request) => {
    const { status } = request.query as { status?: string }
    return listWAOrders(status)
  })

  // POST /wa-orders/:id/approve
  app.post('/:id/approve', { preHandler: requireAuth('OWNER') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const { shiftId } = ApproveSchema.parse(request.body)

    try {
      const transaction = await approveWAOrder(id, request.user!.userId, shiftId)
      getIO().to('owner-room').emit('wa_order:approved', { orderId: id, transactionId: transaction.id })

      // Kirim konfirmasi ke customer via WA (fire-and-forget)
      const order = await app.prisma.wAOrder.findUnique({ where: { id } })
      if (order) {
        const items = order.itemsSnapshot as Array<{ name: string; qty: number; unitPrice: number }>
        sendOrderConfirmation(order.customerPhone, order.id, items).catch(() => {})
      }

      return { ok: true, transactionId: transaction.id }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'UNKNOWN'
      if (msg === 'WA_ORDER_NOT_FOUND') return reply.code(404).send({ error: msg })
      if (msg === 'WA_ORDER_NOT_PENDING') return reply.code(409).send({ error: msg })
      if (msg === 'NO_OPEN_SHIFT') return reply.code(422).send({ error: msg })
      if (msg.startsWith('INSUFFICIENT_STOCK')) return reply.code(422).send({ error: msg })
      throw err
    }
  })

  // POST /wa-orders/:id/reject
  app.post('/:id/reject', { preHandler: requireAuth('OWNER') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const { reason } = RejectSchema.parse(request.body)

    try {
      const rejected = await rejectWAOrder(id, reason)

      // Kirim notifikasi penolakan ke customer via WA (fire-and-forget)
      sendOrderRejection(rejected.customerPhone, reason).catch(() => {})

      return { ok: true }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'UNKNOWN'
      if (msg === 'WA_ORDER_NOT_FOUND') return reply.code(404).send({ error: msg })
      if (msg === 'WA_ORDER_NOT_PENDING') return reply.code(409).send({ error: msg })
      throw err
    }
  })
}
