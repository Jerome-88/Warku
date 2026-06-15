import { io, type Socket } from 'socket.io-client'

let socket: Socket | null = null

export function getSocket(role?: 'OWNER' | 'KASIR'): Socket {
  if (!socket) {
    const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null

    socket = io(API_URL, {
      auth: { token, role: role ?? 'KASIR' },
      transports: ['websocket'],
      autoConnect: true,
    })
  }
  return socket
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}
