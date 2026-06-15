import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Warku POS',
    short_name: 'Warku',
    description: 'Sistem kasir & manajemen toko sembako',
    start_url: '/pos',
    scope: '/',
    display: 'standalone',
    orientation: 'landscape',
    background_color: '#ffffff',
    theme_color: '#09090b',
    lang: 'id',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Kasir', url: '/pos', description: 'Layar kasir POS' },
      { name: 'Dashboard', url: '/dashboard', description: 'Laporan & analitik' },
    ],
  }
}
