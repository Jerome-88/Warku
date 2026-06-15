import Midtrans from 'midtrans-client'
import crypto from 'crypto'

let snap: InstanceType<typeof Midtrans.Snap> | null = null

function getSnap() {
  if (!snap) {
    snap = new Midtrans.Snap({
      isProduction: process.env['MIDTRANS_IS_PRODUCTION'] === 'true',
      serverKey: process.env['MIDTRANS_SERVER_KEY']!,
      clientKey: process.env['MIDTRANS_CLIENT_KEY']!,
    })
  }
  return snap
}

export interface QRISOrder {
  orderId: string
  amount: number
  customerName?: string
}

export async function createQRIS(order: QRISOrder): Promise<{ token: string; redirectUrl: string }> {
  const result = await getSnap().createTransaction({
    transaction_details: {
      order_id: order.orderId,
      gross_amount: order.amount,
    },
    payment_type: 'qris',
    ...(order.customerName && {
      customer_details: { first_name: order.customerName },
    }),
    expiry: {
      unit: 'minutes',
      duration: 5,
    },
  })

  return { token: result.token as string, redirectUrl: result.redirect_url as string }
}

export function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  incomingSignature: string
): boolean {
  const raw = `${orderId}${statusCode}${grossAmount}${process.env['MIDTRANS_SERVER_KEY']!}`
  const computed = crypto.createHash('sha512').update(raw).digest('hex')
  return computed === incomingSignature
}
