type Status = 'OK' | 'LOW' | 'EMPTY'

function getStatus(stock: number, minStock: number): Status {
  if (stock <= 0) return 'EMPTY'
  if (stock <= minStock) return 'LOW'
  return 'OK'
}

const PILL: Record<Status, string> = {
  OK:    'bg-emerald-50 text-emerald-700 border-emerald-200',
  LOW:   'bg-amber-50  text-amber-700  border-amber-200',
  EMPTY: 'bg-red-50    text-red-600    border-red-200',
}

const DOT: Record<Status, string> = {
  OK:    'bg-emerald-500',
  LOW:   'bg-amber-500',
  EMPTY: 'bg-red-500',
}

const LABEL: Record<Status, string> = {
  OK:    'Tersedia',
  LOW:   'Sedikit',
  EMPTY: 'Habis',
}

export function StockBadge({
  stock,
  minStock,
  unit,
  showLabel = false,
}: {
  stock: number
  minStock: number
  unit?: string
  showLabel?: boolean
}) {
  const s = getStatus(stock, minStock)
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-semibold leading-none ${PILL[s]}`}
    >
      <span className={`shrink-0 w-1.5 h-1.5 rounded-full ${DOT[s]}`} />
      {showLabel ? LABEL[s] : `${stock}${unit ? ' ' + unit : ''}`}
    </span>
  )
}
