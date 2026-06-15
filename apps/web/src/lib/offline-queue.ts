import { openDB } from 'idb'

const getDB = () =>
  openDB('warku', 1, {
    upgrade(db) {
      db.createObjectStore('offlineTransactions', { keyPath: 'localId' })
      const ps = db.createObjectStore('productCache', { keyPath: 'id' })
      ps.createIndex('by-barcode', 'barcode')
    },
  })

export async function queueOfflineTransaction(payload: unknown) {
  const db = await getDB()
  const localId = `local_${Date.now()}_${Math.random().toString(36).slice(2)}`
  await db.put('offlineTransactions', {
    localId,
    payload,
    createdAt: new Date().toISOString(),
    synced: false,
  })
  return localId
}

export async function syncOfflineQueue(syncFn: (p: unknown) => Promise<void>) {
  const db = await getDB()
  const pending = (await db.getAll('offlineTransactions')).filter((t) => !t.synced)
  let synced = 0
  let failed = 0
  for (const tx of pending) {
    try {
      await syncFn(tx.payload)
      await db.put('offlineTransactions', { ...tx, synced: true })
      synced++
    } catch (err) {
      await db.put('offlineTransactions', { ...tx, syncError: String(err) })
      failed++
    }
  }
  return { synced, failed }
}

export async function getPendingCount() {
  const db = await getDB()
  const all = await db.getAll('offlineTransactions')
  return all.filter((t) => !t.synced).length
}

export async function cacheProducts(products: unknown[]) {
  const db = await getDB()
  const tx = db.transaction('productCache', 'readwrite')
  for (const p of products) {
    await tx.store.put(p)
  }
  await tx.done
}

export async function getCachedProductByBarcode(barcode: string) {
  const db = await getDB()
  return db.getFromIndex('productCache', 'by-barcode', barcode)
}

export async function getAllCachedProducts() {
  const db = await getDB()
  return db.getAll('productCache')
}
