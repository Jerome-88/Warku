import { z } from 'zod'
import type { FastifyInstance } from 'fastify'
import { CreateBatchSchema, StockMovementQuerySchema, OpnameSchema } from '@warku/shared'
import { requireAuth } from '../../plugins/auth.plugin.js'
import {
  createBatch,
  getMovements,
  getAlerts,
  processOpname,
} from './inventory.service.js'
import { invalidateCatalogCache } from '../../wa/claude.service.js'

export default async function inventoryRoutes(app: FastifyInstance) {
  // GET /inventory/alerts — low stock + expiry
  app.get('/alerts', { preHandler: requireAuth() }, async () => {
    return getAlerts(app)
  })

  // GET /inventory/movements
  app.get('/movements', { preHandler: requireAuth() }, async (request) => {
    const query = StockMovementQuerySchema.parse(request.query)
    return getMovements(app, query)
  })

  // POST /inventory/batches — manual stock-in
  app.post('/batches', { preHandler: requireAuth() }, async (request, reply) => {
    const data = CreateBatchSchema.parse(request.body)
    const batch = await createBatch(app, data, request.user!.userId)
    // Invalidate WA catalog cache setelah stok masuk
    invalidateCatalogCache().catch(() => {})
    return reply.code(201).send(batch)
  })

  // POST /inventory/opname
  app.post('/opname', { preHandler: requireAuth('OWNER') }, async (request) => {
    const input = OpnameSchema.parse(request.body)
    return processOpname(app, input, request.user!.userId)
  })
}
