import fp from 'fastify-plugin'
import { Server } from 'socket.io'
import type { FastifyInstance } from 'fastify'

let io: Server | null = null

declare module 'fastify' {
  interface FastifyInstance {
    io: Server
  }
}

export default fp(async (fastify: FastifyInstance) => {
  const socketIO = new Server(fastify.server, {
    cors: {
      origin: process.env['WEB_ORIGIN'] ?? 'http://localhost:3000',
      credentials: true,
    },
  })

  socketIO.on('connection', (socket) => {
    const role = socket.handshake.auth['role'] as string
    if (role === 'OWNER') {
      socket.join('owner-room')
    }
  })

  io = socketIO
  fastify.decorate('io', socketIO)

  fastify.addHook('onClose', async () => {
    socketIO.close()
  })
})

export function getIO(): Server {
  if (!io) throw new Error('Socket.io not initialized')
  return io
}
