import prisma from '../lib/prisma.js'
import { getIO } from '../plugins/socket.plugin.js'

const EXPIRY_WARN_DAYS = 30

async function runExpiryCheck() {
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() + EXPIRY_WARN_DAYS)

  const batches = await prisma.purchaseBatch.findMany({
    where: {
      expiryDate: { lte: cutoff, gte: new Date() },
      remainingQty: { gt: 0 },
    },
    include: { product: { select: { name: true } } },
    orderBy: { expiryDate: 'asc' },
  })

  if (batches.length === 0) return

  // Create notifications for owner
  await prisma.notification.createMany({
    data: batches.map((b) => ({
      type: 'EXPIRY_ALERT' as any,
      referenceId: b.id,
      referenceType: 'purchase_batch',
      message: `Produk "${b.product.name}" batch ${b.batchNumber ?? b.id.slice(0, 8)} kadaluarsa ${b.expiryDate?.toISOString().slice(0, 10)}`,
      targetRole: 'OWNER',
    })),
    skipDuplicates: true,
  })

  // Notify over Socket.io if server is up
  try {
    getIO().to('owner-room').emit('inventory:expiry_alert', {
      count: batches.length,
      items: batches.map((b) => ({
        productName: b.product.name,
        expiryDate: b.expiryDate?.toISOString().slice(0, 10),
        remainingQty: Number(b.remainingQty),
      })),
    })
  } catch { /* socket may not be up */ }

  console.log(`[expiry-check] ${batches.length} batch(es) expiring within ${EXPIRY_WARN_DAYS} days`)
}

export function startExpiryCheckJob() {
  // Run immediately on startup, then every 24h
  runExpiryCheck().catch(console.error)

  const intervalMs = 24 * 60 * 60 * 1000
  setInterval(() => runExpiryCheck().catch(console.error), intervalMs)
}
