import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys'
import { Boom } from '@hapi/boom'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import { handleIncomingMessage } from './message.handler.js'

type WASocketType = ReturnType<typeof makeWASocket>

let sock: WASocketType | null = null

export async function startBaileys(): Promise<void> {
  console.log('[WA] Starting Baileys...')
  const { state, saveCreds } = await useMultiFileAuthState(
    process.env['WA_SESSION_PATH'] ?? './wa-session'
  )
  console.log('[WA] Session loaded, fetching WA version...')
  const { version } = await fetchLatestBaileysVersion()
  console.log('[WA] Version:', version)

  sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: true,
    generateHighQualityLinkPreview: false,
    logger: pino({ level: 'silent' }),
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('\n[WA] Scan QR ini dari WhatsApp → Perangkat Tertaut:\n')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'close') {
      const code = (lastDisconnect?.error as Boom)?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        console.error('[WA] Logged out — hapus folder wa-session dan restart server')
        process.exit(1)
      }
      console.warn('[WA] Disconnected, reconnecting...')
      startBaileys()
    }
    if (connection === 'open') {
      console.log('[WA] ✓ WhatsApp bot connected')
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const msg of messages) {
      if (msg.key.remoteJid?.endsWith('@g.us')) continue  // ABAIKAN: grup
      if (msg.key.fromMe) continue                         // ABAIKAN: pesan sendiri
      if (!msg.message) continue                           // ABAIKAN: pesan kosong
      handleIncomingMessage(sock!, msg).catch((err) =>
        console.error('[WA] Unhandled error in message handler:', err)
      )
    }
  })
}

export function getSocket(): WASocketType {
  if (!sock) throw new Error('Baileys socket belum diinisialisasi')
  return sock
}
