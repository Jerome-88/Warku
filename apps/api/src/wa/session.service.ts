import redis from '../lib/redis.js'

const SESSION_TTL_SECONDS = 60 * 60 * 24  // 24 jam

export interface WaSession {
  state: 'IDLE' | 'ACTIVE' | 'ORDER_BUILDING' | 'AWAITING_CONFIRM' | 'ORDER_PLACED'
  cart: Array<{ productId: string; name: string; qty: number; price: number }>
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  lastActive: number
}

const DEFAULT_SESSION: WaSession = {
  state: 'IDLE',
  cart: [],
  history: [],
  lastActive: Date.now(),
}

export async function getSession(phone: string): Promise<WaSession> {
  const raw = await redis.get(`wa:session:${phone}`)
  if (!raw) return { ...DEFAULT_SESSION, lastActive: Date.now() }
  return JSON.parse(raw) as WaSession
}

export async function setSession(phone: string, session: WaSession): Promise<void> {
  const updated = { ...session, lastActive: Date.now() }
  // Selalu trim history sebelum simpan — maks 18 entry (9 turns)
  updated.history = updated.history.slice(-18)
  await redis.setex(`wa:session:${phone}`, SESSION_TTL_SECONDS, JSON.stringify(updated))
}

export async function clearSession(phone: string): Promise<void> {
  await redis.del(`wa:session:${phone}`)
}
