import axios from 'axios'

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

export const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
  withCredentials: true,
})

// Attach access token from localStorage on each request
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('access_token')
    if (token) config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Auto-refresh on 401
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true
      try {
        const res = await axios.post(`${API_URL}/api/v1/auth/refresh`, {}, { withCredentials: true })
        const { accessToken } = res.data
        localStorage.setItem('access_token', accessToken)
        document.cookie = `access_token=${accessToken}; path=/; max-age=900; SameSite=Strict`
        original.headers.Authorization = `Bearer ${accessToken}`
        return api(original)
      } catch {
        localStorage.removeItem('access_token')
        document.cookie = 'access_token=; path=/; max-age=0; SameSite=Strict'
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)
