import Fastify from 'fastify'
import cors from '@fastify/cors'
import cookie from '@fastify/cookie'

import prismaPlugin from './plugins/prisma.plugin.js'
import redisPlugin from './plugins/redis.plugin.js'
import authPlugin from './plugins/auth.plugin.js'
import socketPlugin from './plugins/socket.plugin.js'

import { startBaileys } from './wa/baileys.client.js'
import { startExpiryCheckJob } from './jobs/expiry-check.job.js'
import { startBackupJob } from './jobs/backup.job.js'
import authRoutes from './modules/auth/auth.routes.js'
import productsRoutes from './modules/products/products.routes.js'
import inventoryRoutes from './modules/inventory/inventory.routes.js'
import shiftsRoutes from './modules/shifts/shifts.routes.js'
import transactionsRoutes from './modules/transactions/transactions.routes.js'
import midtransWebhook from './webhooks/midtrans.handler.js'
import analyticsRoutes from './modules/analytics/analytics.routes.js'
import waOrdersRoutes from './modules/wa-orders/wa-orders.routes.js'
import suppliersRoutes from './modules/suppliers/suppliers.routes.js'
import customersRoutes from './modules/customers/customers.routes.js'
import expensesRoutes from './modules/expenses/expenses.routes.js'
import reportsRoutes from './modules/reports/reports.routes.js'
import waBroadcastRoutes from './modules/wa-broadcast/wa-broadcast.routes.js'
import preOrdersRoutes from './modules/pre-orders/pre-orders.routes.js'
import auditRoutes from './modules/audit/audit.routes.js'
import cashflowRoutes from './modules/cashflow/cashflow.routes.js'
import chatRoutes from './modules/chat/chat.routes.js'

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: process.env['NODE_ENV'] === 'development' ? 'info' : 'warn',
    },
  })

  await app.register(cors, {
    origin: process.env['WEB_ORIGIN'] ?? 'http://localhost:3000',
    credentials: true,
  })

  await app.register(cookie, {
    secret: process.env['JWT_SECRET']!,
  })

  await app.register(prismaPlugin)
  await app.register(redisPlugin)
  await app.register(authPlugin)
  await app.register(socketPlugin)

  // Routes
  await app.register(authRoutes, { prefix: '/api/v1/auth' })
  await app.register(productsRoutes, { prefix: '/api/v1/products' })
  await app.register(inventoryRoutes, { prefix: '/api/v1/inventory' })
  await app.register(shiftsRoutes, { prefix: '/api/v1/shifts' })
  await app.register(transactionsRoutes, { prefix: '/api/v1/transactions' })
  await app.register(midtransWebhook, { prefix: '/api/v1/webhooks' })
  await app.register(analyticsRoutes, { prefix: '/api/v1/analytics' })
  await app.register(waOrdersRoutes, { prefix: '/api/v1/wa-orders' })
  await app.register(suppliersRoutes, { prefix: '/api/v1/suppliers' })
  await app.register(customersRoutes, { prefix: '/api/v1/customers' })
  await app.register(expensesRoutes, { prefix: '/api/v1/expenses' })
  await app.register(reportsRoutes, { prefix: '/api/v1/reports' })
  await app.register(waBroadcastRoutes, { prefix: '/api/v1/wa-broadcast' })
  await app.register(preOrdersRoutes, { prefix: '/api/v1/pre-orders' })
  await app.register(auditRoutes, { prefix: '/api/v1/audit' })
  await app.register(cashflowRoutes, { prefix: '/api/v1/cashflow' })
  await app.register(chatRoutes, { prefix: '/api/v1/chat' })

  app.get('/health', async () => ({ status: 'ok', ts: new Date().toISOString() }))

  return app
}

async function start() {
  const app = await buildApp()
  const port = Number(process.env['API_PORT'] ?? 3001)

  try {
    await app.listen({ port, host: '0.0.0.0' })
    console.log(`API running on http://localhost:${port}`)
    // Start WA bot after server is ready
    if (process.env['NODE_ENV'] !== 'test') {
      startBaileys().catch((err) => console.error('Baileys start error:', err))
      startExpiryCheckJob()
      startBackupJob()
    }
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()
