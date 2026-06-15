import { create } from 'zustand'
import { formatRupiah } from '@/lib/utils'

export interface CartItem {
  productId: string
  name: string
  unit: string
  qty: number
  unitPrice: number
  discountAmount: number
  prices: Record<string, number>  // tier → price
  overridePrice?: number           // PIN-verified price override
  hppHint?: number                 // cached HPP from API, for margin display
}

interface CartCustomer {
  id: string
  name: string
  phone: string | null
  loyaltyPoints: number
  kasbonBalance: number
  customerType: string
}

interface CartStore {
  items: CartItem[]
  pricingTier: 'RETAIL' | 'GROSIR' | 'MEMBER'
  cartDiscount: number
  customer: CartCustomer | null
  addItem: (item: Omit<CartItem, 'discountAmount'>) => void
  updateQty: (productId: string, qty: number) => void
  setItemDiscount: (productId: string, amount: number) => void
  setItemOverridePrice: (productId: string, overridePrice: number | undefined) => void
  setItemHppHint: (productId: string, hppHint: number | null) => void
  removeItem: (productId: string) => void
  clear: () => void
  setPricingTier: (tier: 'RETAIL' | 'GROSIR' | 'MEMBER') => void
  setCartDiscount: (amount: number) => void
  setCustomer: (customer: CartCustomer | null) => void
  subtotal: () => number
  total: () => number
  itemCount: () => number
}

export type { CartCustomer }

export const useCartStore = create<CartStore>()((set, get) => ({
  items: [],
  pricingTier: 'RETAIL',
  cartDiscount: 0,
  customer: null,

  addItem: (item) =>
    set((s) => {
      const existing = s.items.find((i) => i.productId === item.productId)
      if (existing) {
        return {
          items: s.items.map((i) =>
            i.productId === item.productId ? { ...i, qty: i.qty + item.qty } : i
          ),
        }
      }
      return { items: [...s.items, { ...item, discountAmount: 0 }] }
    }),

  updateQty: (productId, qty) =>
    set((s) => ({
      items: qty <= 0
        ? s.items.filter((i) => i.productId !== productId)
        : s.items.map((i) => (i.productId === productId ? { ...i, qty } : i)),
    })),

  setItemDiscount: (productId, amount) =>
    set((s) => ({
      items: s.items.map((i) =>
        i.productId === productId ? { ...i, discountAmount: amount } : i
      ),
    })),

  setItemOverridePrice: (productId, overridePrice) =>
    set((s) => ({
      items: s.items.map((i) =>
        i.productId === productId ? { ...i, overridePrice } : i
      ),
    })),

  setItemHppHint: (productId, hppHint) =>
    set((s) => ({
      items: s.items.map((i) =>
        i.productId === productId ? { ...i, hppHint: hppHint ?? undefined } : i
      ),
    })),

  removeItem: (productId) =>
    set((s) => ({ items: s.items.filter((i) => i.productId !== productId) })),

  clear: () => set({ items: [], cartDiscount: 0, customer: null }),

  setCustomer: (customer) => set({ customer }),

  setPricingTier: (tier) =>
    set((s) => ({
      pricingTier: tier,
      items: s.items.map((i) => ({
        ...i,
        unitPrice: i.prices[tier] ?? i.prices['RETAIL'] ?? i.unitPrice,
        discountAmount: 0,
        overridePrice: undefined,  // clear override when tier changes
      })),
    })),

  setCartDiscount: (amount) => set({ cartDiscount: amount }),

  subtotal: () => {
    const { items } = get()
    return items.reduce(
      (s, i) => s + ((i.overridePrice ?? i.unitPrice) - i.discountAmount) * i.qty,
      0
    )
  },

  total: () => get().subtotal() - get().cartDiscount,

  itemCount: () => get().items.reduce((s, i) => s + i.qty, 0),
}))

export { formatRupiah }
