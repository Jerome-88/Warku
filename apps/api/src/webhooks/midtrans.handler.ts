import type { FastifyInstance } from 'fastify'
import { verifyMidtransSignature } from '../services/midtrans.service.js'
import { finalizeQRISTransaction } from '../modules/transactions/transactions.service.js'
import { getIO } from '../plugins/socket.plugin.js'

export default async function midtransWebhookRoutes(app: FastifyInstance) {
  app.post('/midtrans', async (request, reply) => {
    const body = request.body as Record<string, string>

    const { order_id, status_code, gross_amount, signature_key, transaction_status, fraud_status } = body

    if (!order_id || !status_code || !gross_amount || !signature_key) {
      return reply.code(400).send({ error: 'Missing required fields' })
    }

    // MUST verify signature first — before any DB writes
    const valid = verifyMidtransSignature(order_id, status_code, gross_amount, signature_key)
    if (!valid) {
      app.log.warn({ order_id }, 'Invalid Midtrans webhook signature')
      return reply.code(401).send({ error: 'Invalid signature' })
    }

    const isSuccess =
      transaction_status === 'settlement' ||
      (transaction_status === 'capture' && fraud_status === 'accept')

    if (isSuccess) {
      const tx = await finalizeQRISTransaction(app, order_id)
      if (tx) {
        try {
          getIO().to('owner-room').emit('shift:transaction', {
            transactionId: tx.id,
            total: Number(tx.total),
            paymentMethod: 'QRIS',
          })
        } catch { /* ignore */ }
      }
    }

    return reply.send({ ok: true })
  })
}
