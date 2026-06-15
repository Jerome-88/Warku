import type { Metadata } from 'next'
import Link from 'next/link'
import ChatWidget from '@/components/dashboard/ChatWidget'

export const metadata: Metadata = { title: 'Dashboard — Warku' }

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-zinc-50">
      <nav className="bg-white border-b border-zinc-200 px-4 py-3 flex items-center gap-1 overflow-x-auto">
        <span className="font-bold text-zinc-900 mr-3 shrink-0">Warku</span>
        {[
          { href: '/dashboard', label: 'Dashboard' },
          { href: '/dashboard/products', label: 'Produk' },
          { href: '/dashboard/analytics', label: 'Analitik' },
          { href: '/dashboard/inventory', label: 'Inventaris' },
          { href: '/dashboard/customers', label: 'Pelanggan' },
          { href: '/wa-orders', label: 'Pesanan WA' },
          { href: '/dashboard/pre-orders', label: 'Pre-Order' },
          { href: '/dashboard/suppliers', label: 'Supplier' },
          { href: '/dashboard/expenses', label: 'Pengeluaran' },
          { href: '/cashflow', label: 'Cashflow' },
          { href: '/dashboard/reports', label: 'Laporan' },
          { href: '/dashboard/broadcast', label: 'Broadcast WA' },
          { href: '/dashboard/users', label: 'Users' },
          { href: '/dashboard/audit', label: 'Audit' },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="shrink-0 px-3 py-1.5 text-sm text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors"
          >
            {item.label}
          </Link>
        ))}
        <Link
          href="/pos"
          className="ml-auto shrink-0 px-3 py-1.5 text-sm text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors"
        >
        Kasir
        </Link>
      </nav>
      <main className="p-4 md:p-6 max-w-6xl mx-auto">{children}</main>
      <ChatWidget />
    </div>
  )
}
