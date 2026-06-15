import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from '@/lib/api'

interface Shift {
  id: string
  kasirId: string
  status: 'OPEN' | 'CLOSED'
  openingCash: number
  openedAt: string
  kasir: { id: string; name: string }
}

interface ShiftStore {
  shift: Shift | null
  isOpen: boolean
  fetch: () => Promise<void>
  open: (openingCash: number) => Promise<void>
  close: (shiftId: string, closingCash: number) => Promise<void>
}

export const useShiftStore = create<ShiftStore>()(
  persist(
    (set) => ({
      shift: null,
      isOpen: false,

      fetch: async () => {
        try {
          const res = await api.get('/shifts/current')
          const shift = res.data
          set({ shift, isOpen: !!shift })
        } catch {
          set({ shift: null, isOpen: false })
        }
      },

      open: async (openingCash) => {
        const res = await api.post('/shifts/open', { openingCash })
        set({ shift: res.data, isOpen: true })
      },

      close: async (shiftId, closingCash) => {
        await api.post(`/shifts/${shiftId}/close`, { closingCashCounted: closingCash })
        set({ shift: null, isOpen: false })
      },
    }),
    {
      name: 'warku-shift',
      partialize: (s) => ({ shift: s.shift, isOpen: s.isOpen }),
    }
  )
)
