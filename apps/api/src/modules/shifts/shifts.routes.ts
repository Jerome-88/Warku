import { z } from 'zod'
import type { FastifyInstance } from 'fastify'
import { OpenShiftSchema, CloseShiftSchema } from '@warku/shared'
import { requireAuth } from '../../plugins/auth.plugin.js'
import { getCurrentShift, openShift, closeShift, getShiftReport } from './shifts.service.js'

export default async function shiftsRoutes(app: FastifyInstance) {
  app.get('/current', { preHandler: requireAuth() }, async () => {
    return getCurrentShift(app)
  })

  app.post('/open', { preHandler: requireAuth() }, async (request, reply) => {
    const data = OpenShiftSchema.parse(request.body)
    const shift = await openShift(app, data, request.user!.userId)
    return reply.code(201).send(shift)
  })

  app.post('/:id/close', { preHandler: requireAuth() }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const data = CloseShiftSchema.parse(request.body)
    return closeShift(app, id, data)
  })

  app.get('/:id/report', { preHandler: requireAuth() }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    return getShiftReport(app, id)
  })
}
