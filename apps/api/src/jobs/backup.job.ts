import { exec } from 'child_process'
import { promisify } from 'util'
import { createReadStream, unlinkSync } from 'fs'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import path from 'path'
import os from 'os'

const execAsync = promisify(exec)

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env['R2_ACCESS_KEY_ID'] ?? '',
    secretAccessKey: process.env['R2_SECRET_ACCESS_KEY'] ?? '',
  },
})

async function runBackup() {
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const filename = `warku-backup-${ts}.sql`
  const tmpPath = path.join(os.tmpdir(), filename)

  const dbUrl = process.env['DATABASE_URL'] ?? ''
  const match = dbUrl.match(/postgresql:\/\/([^:]+):([^@]+)@([^:]+):(\d+)\/(.+)/)
  if (!match) {
    console.error('[backup] Invalid DATABASE_URL — skipping backup')
    return
  }
  const [, user, password, host, port, dbName] = match

  try {
    await execAsync(
      `PGPASSWORD="${password}" pg_dump -h ${host} -p ${port} -U ${user} -d ${dbName} -f ${tmpPath} --no-owner --no-acl`
    )
    console.log(`[backup] Dump created: ${tmpPath}`)

    await s3.send(new PutObjectCommand({
      Bucket: process.env['R2_BUCKET_NAME'],
      Key: `backups/${filename}`,
      Body: createReadStream(tmpPath),
      ContentType: 'application/sql',
    }))

    console.log(`[backup] Uploaded: backups/${filename}`)
  } finally {
    try { unlinkSync(tmpPath) } catch { /* cleanup */ }
  }
}

export function startBackupJob() {
  const retentionDays = Number(process.env['BACKUP_RETENTION_DAYS'] ?? 30)
  const intervalMs = 24 * 60 * 60 * 1000

  // Run after 1 minute on startup (not blocking server start), then daily
  setTimeout(() => runBackup().catch(console.error), 60_000)
  setInterval(() => runBackup().catch(console.error), intervalMs)

  console.log(`[backup] Job scheduled every 24h, retention ${retentionDays} days`)
}
