import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import bcrypt from 'bcrypt'
import { LoginSchema, VerifyOwnerPinSchema } from '@warku/shared'
import { login, refresh, logout, verifyOwnerPin, registerUser, listUsers } from './auth.service.js'
import { requireAuth } from '../../plugins/auth.plugin.js'

const COOKIE_NAME = 'refresh_token'
const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env['NODE_ENV'] === 'production',
  sameSite: 'strict' as const,
  path: '/api/v1/auth',
  maxAge: 30 * 24 * 60 * 60,
}

export default async function authRoutes(app: FastifyInstance) {
  // POST /api/v1/auth/login
  app.post('/login', async (request, reply) => {
    const body = LoginSchema.parse(request.body)
    const result = await login(app, body.email, body.password)

    reply.setCookie(COOKIE_NAME, result.refreshToken, COOKIE_OPTS)

    return reply.send({
      accessToken: result.accessToken,
      user: result.user,
    })
  })

  // POST /api/v1/auth/logout
  app.post('/logout', { preHandler: requireAuth() }, async (request, reply) => {
    const rawToken = request.cookies[COOKIE_NAME]
    if (rawToken) await logout(app, rawToken)
    reply.clearCookie(COOKIE_NAME, { path: '/api/v1/auth' })
    return reply.send({ ok: true })
  })

  // POST /api/v1/auth/refresh
  app.post('/refresh', async (request, reply) => {
    const rawToken = request.cookies[COOKIE_NAME]
    if (!rawToken) {
      return reply.code(401).send({ error: 'No refresh token' })
    }

    const result = await refresh(app, rawToken)
    reply.setCookie(COOKIE_NAME, result.refreshToken, COOKIE_OPTS)

    return reply.send({ accessToken: result.accessToken })
  })

  // POST /api/v1/auth/register  (OWNER only)
  app.post('/register', { preHandler: requireAuth('OWNER') }, async (request, reply) => {
    const body = request.body as { name: string; email: string; password: string; role?: string }
    const user = await registerUser(app, {
      name: body.name,
      email: body.email,
      password: body.password,
      role: (body.role as 'KASIR' | 'OWNER') ?? 'KASIR',
    })
    return reply.code(201).send(user)
  })

  // GET /api/v1/auth/users  (OWNER only)
  app.get('/users', { preHandler: requireAuth('OWNER') }, async (_request, reply) => {
    const users = await listUsers(app)
    return reply.send(users)
  })

  // POST /api/v1/auth/verify-pin  (OWNER only — verifies requesting user's PIN)
  app.post('/verify-pin', { preHandler: requireAuth('OWNER') }, async (request: FastifyRequest, reply) => {
    const body = VerifyOwnerPinSchema.parse(request.body)
    const valid = await verifyOwnerPin(app, request.user!.userId, body.pin)
    if (!valid) {
      return reply.code(401).send({ error: 'Invalid PIN' })
    }
    return reply.send({ ok: true })
  })

  // POST /api/v1/auth/check-owner-pin  (any auth — kasir calls this to verify owner PIN)
  app.post('/check-owner-pin', { preHandler: requireAuth() }, async (request: FastifyRequest, reply) => {
    const { pin } = z.object({ pin: z.string().length(6).regex(/^\d{6}$/) }).parse(request.body)
    const owners = await app.prisma.user.findMany({
      where: { role: 'OWNER', isActive: true, ownerPinHash: { not: null } },
      select: { id: true, ownerPinHash: true },
    })
    for (const owner of owners) {
      if (owner.ownerPinHash && await bcrypt.compare(pin, owner.ownerPinHash)) {
        return reply.send({ ok: true })
      }
    }
    return reply.code(401).send({ error: 'PIN owner salah' })
  })
}
