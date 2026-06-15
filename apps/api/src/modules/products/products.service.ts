import type { FastifyInstance } from 'fastify'
import type { CreateProductInput, UpdateProductInput, CreateProductPriceInput, ProductQueryInput } from '@warku/shared'

export async function getProducts(app: FastifyInstance, query: ProductQueryInput) {
  const { q, category, low_stock, page, limit } = query
  const skip = (page - 1) * limit

  const where: Record<string, unknown> = { isActive: true }
  if (category) where['categoryId'] = category
  if (q) {
    where['name'] = { contains: q, mode: 'insensitive' }
  }

  const [products, total] = await Promise.all([
    app.prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true } },
        prices: { where: { isActive: true }, orderBy: { effectiveFrom: 'desc' } },
      },
      orderBy: { name: 'asc' },
      skip,
      take: limit,
    }),
    app.prisma.product.count({ where }),
  ])

  // Attach computed current_stock and currentHpp for each product
  const productIds = products.map((p) => p.id)
  const [stockMap, hppMap] = await Promise.all([
    getStockMap(app, productIds),
    getHppMap(app, productIds),
  ])

  const items = products.map((p) => {
    const currentStock = stockMap[p.id] ?? 0
    const isLowStock = Number(p.minStock) > 0 && currentStock <= Number(p.minStock)
    const stockStatus = currentStock === 0 ? 'EMPTY' : isLowStock ? 'LOW' : 'OK'
    return { ...p, currentStock, stockStatus, currentHpp: hppMap[p.id] ?? null }
  })

  const filtered = low_stock ? items.filter((i) => i.stockStatus !== 'OK') : items

  return { items: filtered, total, page, limit }
}

export async function getProductById(app: FastifyInstance, id: string) {
  const product = await app.prisma.product.findFirst({
    where: { id, isActive: true },
    include: {
      category: { select: { id: true, name: true } },
      prices: { where: { isActive: true }, orderBy: { effectiveFrom: 'desc' } },
    },
  })
  if (!product) throw Object.assign(new Error('Product not found'), { statusCode: 404 })

  const [currentStock, hppMap] = await Promise.all([
    getStock(app, id),
    getHppMap(app, [id]),
  ])
  const isLowStock = Number(product.minStock) > 0 && currentStock <= Number(product.minStock)
  const stockStatus = currentStock === 0 ? 'EMPTY' : isLowStock ? 'LOW' : 'OK'

  return { ...product, currentStock, stockStatus, currentHpp: hppMap[id] ?? null }
}

export async function getProductByBarcode(app: FastifyInstance, barcode: string) {
  const product = await app.prisma.product.findFirst({
    where: { barcode, isActive: true },
    include: {
      category: { select: { id: true, name: true } },
      prices: { where: { isActive: true }, orderBy: { effectiveFrom: 'desc' } },
    },
  })
  if (!product) throw Object.assign(new Error('Product not found'), { statusCode: 404 })

  const [currentStock, hppMap] = await Promise.all([
    getStock(app, product.id),
    getHppMap(app, [product.id]),
  ])
  const isLowStock = Number(product.minStock) > 0 && currentStock <= Number(product.minStock)
  const stockStatus = currentStock === 0 ? 'EMPTY' : isLowStock ? 'LOW' : 'OK'

  return { ...product, currentStock, stockStatus, currentHpp: hppMap[product.id] ?? null }
}

export async function getProductHpp(app: FastifyInstance, productId: string): Promise<number | null> {
  const batch = await app.prisma.purchaseBatch.findFirst({
    where: { productId, remainingQty: { gt: 0 } },
    orderBy: { receivedAt: 'asc' },
    select: { purchasePrice: true },
  })
  return batch ? Number(batch.purchasePrice) : null
}

export async function createProduct(app: FastifyInstance, data: CreateProductInput) {
  if (data.barcode) {
    const exists = await app.prisma.product.findUnique({ where: { barcode: data.barcode } })
    if (exists) throw Object.assign(new Error('Barcode already in use'), { statusCode: 409 })
  }

  return app.prisma.product.create({
    data: {
      name: data.name,
      barcode: data.barcode ?? null,
      categoryId: data.categoryId ?? null,
      unit: data.unit as any,
      description: data.description ?? null,
      imageUrl: data.imageUrl ?? null,
      minStock: data.minStock,
    },
    include: { category: { select: { id: true, name: true } } },
  })
}

export async function updateProduct(app: FastifyInstance, id: string, data: UpdateProductInput) {
  const product = await app.prisma.product.findFirst({ where: { id, isActive: true } })
  if (!product) throw Object.assign(new Error('Product not found'), { statusCode: 404 })

  if (data.barcode && data.barcode !== product.barcode) {
    const exists = await app.prisma.product.findFirst({
      where: { barcode: data.barcode, id: { not: id } },
    })
    if (exists) throw Object.assign(new Error('Barcode already in use'), { statusCode: 409 })
  }

  return app.prisma.product.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.barcode !== undefined && { barcode: data.barcode }),
      ...(data.categoryId !== undefined && { categoryId: data.categoryId }),
      ...(data.unit !== undefined && { unit: data.unit as any }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.imageUrl !== undefined && { imageUrl: data.imageUrl }),
      ...(data.minStock !== undefined && { minStock: data.minStock }),
    },
    include: { category: { select: { id: true, name: true } } },
  })
}

export async function softDeleteProduct(app: FastifyInstance, id: string) {
  const product = await app.prisma.product.findFirst({ where: { id, isActive: true } })
  if (!product) throw Object.assign(new Error('Product not found'), { statusCode: 404 })
  await app.prisma.product.update({ where: { id }, data: { isActive: false } })
}

export async function getStock(app: FastifyInstance, productId: string): Promise<number> {
  const result = await app.prisma.stockMovement.aggregate({
    where: { productId },
    _sum: { qtyChange: true },
  })
  return Number(result._sum.qtyChange ?? 0)
}

async function getHppMap(app: FastifyInstance, productIds: string[]): Promise<Record<string, number>> {
  if (productIds.length === 0) return {}
  // Fetch all relevant batches ordered oldest-first, keep first hit per product
  const batches = await app.prisma.purchaseBatch.findMany({
    where: { productId: { in: productIds }, remainingQty: { gt: 0 } },
    orderBy: [{ productId: 'asc' }, { receivedAt: 'asc' }],
    select: { productId: true, purchasePrice: true },
  })
  const map: Record<string, number> = {}
  for (const b of batches) {
    if (!(b.productId in map)) map[b.productId] = Number(b.purchasePrice)
  }
  return map
}

async function getStockMap(app: FastifyInstance, productIds: string[]): Promise<Record<string, number>> {
  if (productIds.length === 0) return {}

  const rows = await app.prisma.stockMovement.groupBy({
    by: ['productId'],
    where: { productId: { in: productIds } },
    _sum: { qtyChange: true },
  })

  const map: Record<string, number> = {}
  for (const row of rows) {
    map[row.productId] = Number(row._sum.qtyChange ?? 0)
  }
  return map
}

// ── Prices ──────────────────────────────────────────────────────────────────

export async function getProductPrices(app: FastifyInstance, productId: string) {
  const product = await app.prisma.product.findFirst({ where: { id: productId } })
  if (!product) throw Object.assign(new Error('Product not found'), { statusCode: 404 })

  return app.prisma.productPrice.findMany({
    where: { productId, isActive: true },
    orderBy: [{ tier: 'asc' }, { minQty: 'asc' }],
  })
}

export async function createProductPrice(
  app: FastifyInstance,
  productId: string,
  data: CreateProductPriceInput
) {
  const product = await app.prisma.product.findFirst({ where: { id: productId } })
  if (!product) throw Object.assign(new Error('Product not found'), { statusCode: 404 })

  return app.prisma.productPrice.create({
    data: {
      productId,
      tier: data.tier as any,
      minQty: data.minQty,
      price: data.price,
    },
  })
}

export async function updateProductPrice(
  app: FastifyInstance,
  productId: string,
  priceId: string,
  data: Partial<CreateProductPriceInput>
) {
  const price = await app.prisma.productPrice.findFirst({ where: { id: priceId, productId } })
  if (!price) throw Object.assign(new Error('Price not found'), { statusCode: 404 })

  return app.prisma.productPrice.update({
    where: { id: priceId },
    data: {
      ...(data.price !== undefined && { price: data.price }),
      ...(data.minQty !== undefined && { minQty: data.minQty }),
      ...(data.tier !== undefined && { tier: data.tier as any }),
    },
  })
}

// ── Categories ───────────────────────────────────────────────────────────────

export async function getCategories(app: FastifyInstance) {
  return app.prisma.productCategory.findMany({ orderBy: { name: 'asc' } })
}

export async function createCategory(app: FastifyInstance, name: string) {
  return app.prisma.productCategory.create({ data: { name } })
}

export async function updateCategory(app: FastifyInstance, id: string, name: string) {
  const cat = await app.prisma.productCategory.findUnique({ where: { id } })
  if (!cat) throw Object.assign(new Error('Category not found'), { statusCode: 404 })
  return app.prisma.productCategory.update({ where: { id }, data: { name } })
}
