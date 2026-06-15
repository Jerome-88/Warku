import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth } from '../../plugins/auth.plugin.js'
import { getSocket } from '../../wa/baileys.client.js'

const BroadcastSchema = z.object({
  message: z.string().min(1).max(1000),
  segment: z.enum(['ALL', 'KASBON', 'CUSTOM']).default('ALL'),
  phones: z.array(z.string()).optional(), // for CUSTOM segment
})

export default async function waBroadcastRoutes(app: FastifyInstance) {
  app.post('/send', { preHandler: requireAuth('OWNER') }, async (request, reply) => {
    const { message, segment, phones } = BroadcastSchema.parse(request.body)

    let targetPhones: string[] = []

    if (segment === 'CUSTOM' && phones?.length) {
      targetPhones = phones
    } else if (segment === 'KASBON') {
      // Customers who have outstanding kasbon (positive balance)
      const credits = await app.prisma.customerCredit.groupBy({
        by: ['customerId'],
        _sum: { amount: true },
        having: { amount: { _sum: { gt: 0 } } },
      })
      const ids = credits.map((c) => c.customerId)
      const customers = await app.prisma.customer.findMany({
        where: { id: { in: ids }, phone: { not: null } },
        select: { phone: true },
      })
      targetPhones = customers.map((c) => c.phone!).filter(Boolean)
    } else {
      // ALL customers with phone
      const customers = await app.prisma.customer.findMany({
        where: { phone: { not: null }, isActive: true },
        select: { phone: true },
      })
      targetPhones = customers.map((c) => c.phone!).filter(Boolean)
    }

    if (targetPhones.length === 0) {
      return reply.code(422).send({ error: 'No target recipients' })
    }

    let socket: ReturnType<typeof getSocket> | null = null
    try {
      socket = getSocket()
    } catch {
      return reply.code(503).send({ error: 'WhatsApp not connected' })
    }

    let sent = 0
    const errors: string[] = []

    for (const phone of targetPhones) {
      const jid = phone.replace(/\D/g, '') + '@s.whatsapp.net'
      try {
        await socket.sendMessage(jid, { text: message })
        sent++
        // Small delay to avoid rate limiting
        await new Promise((r) => setTimeout(r, 500))
      } catch (e: unknown) {
        errors.push(phone)
      }
    }

    return { sent, failed: errors.length, errors }
  })
}
