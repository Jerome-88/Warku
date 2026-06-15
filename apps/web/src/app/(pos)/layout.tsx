import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Kasir — Warku',
}

export default function POSLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
