import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from '@/lib/api'

interface User {
  id: string
  name: string
  role: 'OWNER' | 'KASIR'
}

interface AuthStore {
  user: User | null
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,

      login: async (email, password) => {
        const res = await api.post('/auth/login', { email, password })
        const { accessToken, user } = res.data
        localStorage.setItem('access_token', accessToken)
        // Cookie for middleware (15 min, SameSite=Strict)
        document.cookie = `access_token=${accessToken}; path=/; max-age=900; SameSite=Strict`
        set({ user, isAuthenticated: true })
      },

      logout: async () => {
        try { await api.post('/auth/logout') } catch { /* ignore */ }
        localStorage.removeItem('access_token')
        document.cookie = 'access_token=; path=/; max-age=0; SameSite=Strict'
        set({ user: null, isAuthenticated: false })
        window.location.href = '/login'
      },
    }),
    {
      name: 'warku-auth',
      partialize: (s) => ({ user: s.user, isAuthenticated: s.isAuthenticated }),
    }
  )
)
