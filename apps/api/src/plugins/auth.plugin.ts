import fp from 'fastify-plugin'
import jwt from 'jsonwebtoken'
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'

interface JWTPayload {
  userId: string
  role: 'OWNER' | 'KASIR'
  name: string
}

declare module 'fastify' {
  interface FastifyRequest {
    user: JWTPayload | null
  }
}

export default fp(async (fastify: FastifyInstance) => {
  fastify.decorateRequest('user', null)

  fastify.addHook('onRequest', async (request: FastifyRequest) => {
    const token = request.headers.authorization?.split(' ')[1]
    if (!token) return
    try {
      request.user = jwt.verify(token, process.env['JWT_SECRET']!) as JWTPayload
    } catch {
      // token invalid — stays null; route guards return 401
    }
  })
})

export function requireAuth(role?: 'OWNER' | 'KASIR') {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }
    if (role === 'OWNER' && request.user.role !== 'OWNER') {
      return reply.code(403).send({ error: 'Forbidden' })
    }
  }
}
