import { Prisma } from '@prisma/client'

export interface CartItem {
  productId: string
  qty: number
  unitPrice: number
  discountAmount?: number
}

interface FIFOResult {
  transactionItemData: {
    transactionId: string
    productId: string
    batchId: string | null
    qty: number
    unitPrice: number
    hppPrice: number
    discountAmount: number
    subtotal: number
  }[]
  stockMovementData: {
    productId: string
    batchId: string
    type: string
    qtyChange: number
    referenceId: string
    referenceType: string
    createdBy: string
  }[]
  batchUpdates: Array<{ id: string; decrement: number }>
}

export async function calculateFIFO(
  tx: Prisma.TransactionClient,
  cartItems: CartItem[],
  transactionId: string,
  kasirId: string
): Promise<FIFOResult> {
  const transactionItemData: FIFOResult['transactionItemData'] = []
  const stockMovementData: FIFOResult['stockMovementData'] = []
  const batchUpdates: FIFOResult['batchUpdates'] = []

  for (const item of cartItems) {
    let remainingQty = item.qty
    let hppTotal = 0
    let primaryBatchId: string | null = null

    // FOR UPDATE lock prevents concurrent oversell
    const batches = await tx.$queryRaw<
      Array<{ id: string; purchase_price: number; remaining_qty: number }>
    >`
      SELECT id, purchase_price::float, remaining_qty::float
      FROM purchase_batches
      WHERE product_id = ${item.productId}::uuid
        AND remaining_qty > 0
      ORDER BY received_at ASC
      FOR UPDATE
    `

    for (const batch of batches) {
      if (remainingQty <= 0) break
      const take = Math.min(batch.remaining_qty, remainingQty)
      hppTotal += take * batch.purchase_price
      if (!primaryBatchId) primaryBatchId = batch.id

      batchUpdates.push({ id: batch.id, decrement: take })
      stockMovementData.push({
        productId: item.productId,
        batchId: batch.id,
        type: 'SALE',
        qtyChange: -take,
        referenceId: transactionId,
        referenceType: 'transaction',
        createdBy: kasirId,
      })
      remainingQty -= take
    }

    if (remainingQty > 0) {
      throw new Error(`INSUFFICIENT_STOCK:${item.productId}`)
    }

    transactionItemData.push({
      transactionId,
      productId: item.productId,
      batchId: primaryBatchId,
      qty: item.qty,
      unitPrice: item.unitPrice,
      hppPrice: hppTotal / item.qty,           // IMMUTABLE after COMPLETED
      discountAmount: item.discountAmount ?? 0,
      subtotal: (item.unitPrice - (item.discountAmount ?? 0)) * item.qty,
    })
  }

  return { transactionItemData, stockMovementData, batchUpdates }
}
