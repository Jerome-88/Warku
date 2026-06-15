import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'

const prisma = new PrismaClient()

async function main() {
  const ownerEmail = 'owner@warku.app'
  const existing = await prisma.user.findUnique({ where: { email: ownerEmail } })
  if (existing) {
    console.log('Seed already applied — owner exists.')
    return
  }

  const passwordHash = await bcrypt.hash('owner123', 12)
  const ownerPinHash = await bcrypt.hash('123456', 12)

  const owner = await prisma.user.create({
    data: {
      name: 'Owner',
      email: ownerEmail,
      passwordHash,
      role: 'OWNER',
      ownerPinHash,
    },
  })

  console.log(`✅ Created OWNER user: ${owner.email} (password: owner123, PIN: 123456)`)

  await prisma.productCategory.createMany({
    data: [
      { name: 'Beras & Serealia' },
      { name: 'Minyak & Lemak' },
      { name: 'Gula & Pemanis' },
      { name: 'Tepung & Roti' },
      { name: 'Bumbu & Rempah' },
      { name: 'Minuman' },
      { name: 'Snack & Camilan' },
      { name: 'Kebersihan & Perawatan' },
      { name: 'Lain-lain' },
    ],
    skipDuplicates: true,
  })

  console.log('✅ Seeded product categories')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
