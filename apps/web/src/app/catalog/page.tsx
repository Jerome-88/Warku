import { CatalogClient } from './CatalogClient'

export const revalidate = 300 // ISR: revalidate every 5 minutes

interface CatalogProduct {
  id: string
  name: string
  unit: string
  description: string | null
  category: { id: string; name: string } | null
  prices: Array<{ tier: string; price: string; isActive: boolean }>
  currentStock: number
}

async function getCatalogProducts(): Promise<CatalogProduct[]> {
  try {
    const apiUrl = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3001'
    const res = await fetch(`${apiUrl}/api/v1/products?limit=500`, {
      next: { revalidate: 300 },
    })
    if (!res.ok) return []
    const data = await res.json()
    return data.items ?? []
  } catch {
    return []
  }
}

export default async function CatalogPage() {
  const products = await getCatalogProducts()
  const storeName = process.env['STORE_NAME'] ?? 'Warku Sembako'
  const waNumber = process.env['WA_STORE_NUMBER'] ?? ''

  return (
    <CatalogClient products={products} storeName={storeName} waNumber={waNumber} />
  )
}
