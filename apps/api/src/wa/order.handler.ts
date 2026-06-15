import prisma from '../lib/prisma.js'
import { getIO } from '../plugins/socket.plugin.js'
import { getSocket } from './baileys.client.js'

interface CartItem {
  productId: string
  name: string
  qty: number
  price: number
}

export async function createWaOrder(phone: string, cart: CartItem[]) {
  const total = cart.reduce((sum, item) => sum + item.price * item.qty, 0)

  // Map cart ke snapshot format yang dipakai approveWAOrder (unitPrice bukan price)
  const itemsSnapshot = cart.map((i) => ({
    productId: i.productId,
    name: i.name,
    qty: i.qty,
    unitPrice: i.price,
  }))

  const order = await prisma.wAOrder.create({
    data: {
      customerPhone: phone,
      status: 'PENDING_APPROVAL',
      itemsSnapshot,
      total,
    },
  })

  // Notif real-time ke owner dashboard via Socket.io
  try {
    getIO().to('owner-room').emit('wa_order:new', {
      orderId: order.id,
      customerPhone: phone,
      total,
      itemsCount: cart.length,
      createdAt: order.createdAt,
    })
  } catch (err) {
    console.error('[WA order] Socket.io emit error:', err)
  }

  // WA message ke nomor pribadi owner
  const ownerNumber = process.env['WA_OWNER_NOTIFY_NUMBER']
  if (ownerNumber) {
    try {
      const itemLines = cart
        .map((i) => `• ${i.name} ×${i.qty} = Rp ${(i.price * i.qty).toLocaleString('id-ID')}`)
        .join('\n')
      await getSocket().sendMessage(`${ownerNumber}@s.whatsapp.net`, {
        text:
          `🛒 *Order baru masuk!*\n\n` +
          `📱 Dari: ${phone}\n` +
          `${itemLines}\n\n` +
          `*Total: Rp ${total.toLocaleString('id-ID')}*\n\n` +
          `Buka dashboard untuk setujui atau tolak pesanan.`,
      })
    } catch (err) {
      console.error('[WA order] Gagal kirim notif ke owner:', err)
    }
  }

  return order
}

// Dipanggil setelah owner approve dari dashboard
export async function sendOrderConfirmation(
  customerPhone: string,
  orderId: string,
  cart: Array<{ name: string; qty: number; price?: number; unitPrice?: number }>
) {
  const itemLines = cart.map((i) => `• ${i.name} ×${i.qty}`).join('\n')
  const total = cart.reduce((s, i) => s + (i.price ?? i.unitPrice ?? 0) * i.qty, 0)

  try {
    await getSocket().sendMessage(`${customerPhone}@s.whatsapp.net`, {
      text:
        `✅ *Pesanan dikonfirmasi!*\n\n` +
        `No. #${orderId.slice(-6).toUpperCase()}\n` +
        `${itemLines}\n\n` +
        `Total: Rp ${total.toLocaleString('id-ID')}\n\n` +
        `Silakan datang ke toko atau tunggu pengiriman.\nTerima kasih kak 😊`,
    })
  } catch (err) {
    console.error('[WA order] Gagal kirim konfirmasi ke customer:', err)
  }
}

// Dipanggil setelah owner reject dari dashboard
export async function sendOrderRejection(customerPhone: string, reason?: string) {
  try {
    await getSocket().sendMessage(`${customerPhone}@s.whatsapp.net`, {
      text:
        `❌ *Pesanan tidak dapat diproses*\n\n` +
        (reason ? `Alasan: ${reason}\n\n` : '') +
        `Silakan hubungi kami untuk info lebih lanjut.`,
    })
  } catch (err) {
    console.error('[WA order] Gagal kirim rejection ke customer:', err)
  }
}
