import { TrendingUp, TrendingDown, Minus } from 'lucide-react'

interface Props {
  icon: React.ElementType
  label: string
  value: string
  sub?: string
  trend?: { pct: number; label?: string }
  accentBg?: string
  accentIcon?: string
  loading?: boolean
}

export function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  trend,
  accentBg = 'bg-slate-100',
  accentIcon = 'text-slate-600',
  loading,
}: Props) {
  const trendPos = trend && trend.pct > 0
  const trendNeg = trend && trend.pct < 0
  const trendZero = trend && trend.pct === 0

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 animate-pulse">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-xl bg-slate-100" />
          <div className="h-3 w-24 bg-slate-100 rounded" />
        </div>
        <div className="h-7 w-32 bg-slate-100 rounded mb-2" />
        <div className="h-3 w-20 bg-slate-100 rounded" />
      </div>
    )
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col gap-3">
      {/* Icon + label row */}
      <div className="flex items-center gap-2.5">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${accentBg}`}>
          <Icon className={`w-4.5 h-4.5 ${accentIcon}`} />
        </div>
        <span className="text-[13px] font-medium text-slate-500 leading-tight">{label}</span>
      </div>

      {/* Value */}
      <div>
        <p className="text-[22px] font-extrabold text-slate-900 leading-none tabular-nums tracking-tight">
          {value}
        </p>

        {/* Sub + trend */}
        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
          {sub && <span className="text-[11px] text-slate-400">{sub}</span>}

          {trend && (
            <span
              className={[
                'inline-flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-full leading-none',
                trendPos ? 'bg-emerald-50 text-emerald-700'
                : trendNeg ? 'bg-red-50 text-red-600'
                : 'bg-slate-100 text-slate-500',
              ].join(' ')}
            >
              {trendPos && <TrendingUp className="w-3 h-3" />}
              {trendNeg && <TrendingDown className="w-3 h-3" />}
              {trendZero && <Minus className="w-3 h-3" />}
              {Math.abs(trend.pct).toFixed(1)}%
              {trend.label && <span className="font-normal opacity-70">&nbsp;{trend.label}</span>}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
