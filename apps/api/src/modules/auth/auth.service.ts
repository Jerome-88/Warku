import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import type { FastifyInstance } from 'fastify'

const ACCESS_EXPIRES = process.env['JWT_ACCESS_EXPIRES'] ?? '15m'
const REFRESH_EXPIRES_DAYS = 30

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function signAccessToken(payload: { userId: string; role: string; name: string }): string {
  return jwt.sign(payload, process.env['JWT_SECRET']!, { expiresIn: ACCESS_EXPIRES } as jwt.SignOptions)
}

export function signRefreshToken(userId: string): string {
  return jwt.sign({ userId }, process.env['JWT_REFRESH_SECRET']!, { expiresIn: '30d' } as jwt.SignOptions)
}

export async function login(
  app: FastifyInstance,
  email: string,
  password: string
): Promise<{ accessToken: string; refreshToken: string; user: { id: string; name: string; role: string } }> {
  const user = await app.prisma.user.findUnique({ where: { email } })

  if (!user || !user.isActive) {
    throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 })
  }

  const valid = await bcrypt.compare(password, user.passwordHash)
  if (!valid) {
    throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 })
  }

  const accessToken = signAccessToken({ userId: user.id, role: user.role, name: user.name })
  const refreshToken = signRefreshToken(user.id)
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_DAYS * 86400 * 1000)

  await app.prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    },
  })

  return {
    accessToken,
    refreshToken,
    user: { id: user.id, name: user.name, role: user.role },
  }
}

export async function refresh(
  app: FastifyInstance,
  rawToken: string
): Promise<{ accessToken: string; refreshToken: string }> {
  let payload: { userId: string }
  try {
    payload = jwt.verify(rawToken, process.env['JWT_REFRESH_SECRET']!) as { userId: string }
  } catch {
    throw Object.assign(new Error('Invalid refresh token'), { statusCode: 401 })
  }

  const tokenHash = hashToken(rawToken)
  const stored = await app.prisma.refreshToken.findFirst({
    where: { userId: payload.userId, tokenHash, expiresAt: { gt: new Date() } },
    include: { user: true },
  })

  if (!stored) {
    throw Object.assign(new Error('Refresh token revoked or expired'), { statusCode: 401 })
  }

  // Rotate: delete old, issue new
  await app.prisma.refreshToken.delete({ where: { id: stored.id } })

  const newAccessToken = signAccessToken({
    userId: stored.user.id,
    role: stored.user.role,
    name: stored.user.name,
  })
  const newRefreshToken = signRefreshToken(stored.user.id)
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_DAYS * 86400 * 1000)

  await app.prisma.refreshToken.create({
    data: {
      userId: stored.user.id,
      tokenHash: hashToken(newRefreshToken),
      expiresAt,
    },
  })

  return { accessToken: newAccessToken, refreshToken: newRefreshToken }
}

export async function logout(app: FastifyInstance, rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken)
  await app.prisma.refreshToken.deleteMany({ where: { tokenHash } })
}

export async function verifyOwnerPin(app: FastifyInstance, userId: string, pin: string): Promise<boolean> {
  const user = await app.prisma.user.findUnique({ where: { id: userId } })
  if (!user?.ownerPinHash) return false
  return bcrypt.compare(pin, user.ownerPinHash)
}

export async function registerUser(
  app: FastifyInstance,
  data: { name: string; email: string; password: string; role: 'KASIR' | 'OWNER' }
) {
  const existing = await app.prisma.user.findUnique({ where: { email: data.email } })
  if (existing) throw Object.assign(new Error('Email already registered'), { statusCode: 409 })

  const passwordHash = await bcrypt.hash(data.password, 10)
  const user = await app.prisma.user.create({
    data: { name: data.name, email: data.email, passwordHash, role: data.role },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  })
  return user
}

export async function listUsers(app: FastifyInstance) {
  return app.prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  })
}
