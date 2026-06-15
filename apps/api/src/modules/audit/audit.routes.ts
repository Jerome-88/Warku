import type { FastifyInstance } from 'fastify'
import { requireAuth } from '../../plugins/auth.plugin.js'

export default async function auditRoutes(app: FastifyInstance) {
  app.get('/', { preHandler: requireAuth('OWNER') }, async (req) => {
    const { limit, resourceType } = req.query as { limit?: string; resourceType?: string }
    return app.prisma.activityLog.findMany({
      where: resourceType ? { resourceType } : undefined,
      include: { user: { select: { name: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(limit ?? 100), 500),
    })
  })
}
