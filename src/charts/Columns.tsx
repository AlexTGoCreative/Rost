import { useRef, useState } from 'react'
import { formatMoney } from '@/lib/money'
import type { Currency } from '@/lib/types'
import { useT } from '@/i18n'
import { clamp, niceScale, tickLabel, useWidth } from './util'

export interface ColumnGroup {
  label: string
  /** One value per series, minor units. */
  values: number[]
  /** Longer label for the tooltip and for screen readers. */
  title?: string
}

/**
 * Grouped columns for a few periods and one or two series. Columns are at
 * most 22px wide with a 2px gap; series colours follow the fixed slot order.
 * Tap a group (or use the arrow keys) to read its numbers.
 */
export function Columns({
  groups,
  series,
  currency,
  height = 170,
}: {
  groups: ColumnGroup[]
  series: string[]
  currency: Currency
  height?: number
}) {
  const t = useT()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const padL = 36
  const padR = 6
  const padT = 10
  const padB = 22
  const w = Math.max(0, width - padL - padR)
  const h = height - padT - padB
  const top = Math.max(0, ...groups.flatMap((g) => g.values))
  const scale = niceScale(top)
  const compact = scale.max >= 1_000_000
  const band = groups.length ? w / groups.length : 0
  const n = Math.max(1, series.length)
  const gap = 2
  const colW = clamp((band * 0.62 - gap * (n - 1)) / n, 4, 22)
  const groupW = colW * n + gap * (n - 1)
  const y = (v: number) => padT + h - (v / scale.max) * h
  const ticks: number[] = []
  for (let v = 0; v <= scale.max; v += scale.step) ticks.push(v)
  const money = (v: number) => formatMoney(v, currency, t.lang, { decimals: 'never' })

  const pick = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect || !groups.length) return
    setHover(clamp(Math.floor((clientX - rect.left - padL) / Math.max(1, band)), 0, groups.length - 1))
  }
  const release = () => {
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setHover(null), 2600)
  }
  const cx = (i: number) => padL + band * i + band / 2
  const tipLeft = hover !== null ? clamp(cx(hover), 80, Math.max(80, width - 80)) : 0

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1">
          {series.map((s, i) => (
            <li key={s} className="flex items-center gap-1.5 text-footnote text-ink-2">
              <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: `var(--s${i + 1})` }} />
              {s}
            </li>
          ))}
        </ul>
      )}
      <div
        ref={ref}
        className="relative select-none"
        style={{ height }}
        tabIndex={0}
        role="img"
        aria-label={groups.map((g) => `${g.title ?? g.label}: ${g.values.map((v, i) => `${series[i]} ${money(v)}`).join(', ')}`).join('. ')}
        onKeyDown={(e) => {
          if (!groups.length) return
          if (e.key === 'ArrowRight') setHover((i) => clamp((i ?? -1) + 1, 0, groups.length - 1))
          if (e.key === 'ArrowLeft') setHover((i) => clamp((i ?? groups.length) - 1, 0, groups.length - 1))
          if (e.key === 'Escape') setHover(null)
        }}
        onBlur={() => setHover(null)}
      >
        {width > 0 && (
          <svg width={width} height={height} aria-hidden>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={padL} x2={width - padR} y1={y(v)} y2={y(v)} stroke={v === 0 ? 'var(--axis)' : 'var(--grid)'} strokeWidth={1} />
                <text x={padL - 6} y={y(v) + 3.5} textAnchor="end" fontSize={10.5} fill="var(--text-3)" className="tnum">
                  {tickLabel(v, t.lang, compact)}
                </text>
              </g>
            ))}
            {groups.map((g, gi) => {
              const x0 = cx(gi) - groupW / 2
              const dim = hover !== null && hover !== gi
              return (
                <g key={gi} opacity={dim ? 0.45 : 1} style={{ transition: 'opacity 150ms' }}>
                  {g.values.map((v, si) => {
                    const bh = Math.max(v > 0 ? 2 : 0, (v / scale.max) * h)
                    const bx = x0 + si * (colW + gap)
                    const by = padT + h - bh
                    const r = Math.min(4, colW / 2, bh)
                    // Rounded at the data end, square on the baseline.
                    const d = `M${bx},${by + bh}V${by + r}Q${bx},${by} ${bx + r},${by}H${bx + colW - r}Q${bx + colW},${by} ${bx + colW},${by + r}V${by + bh}Z`
                    return <path key={si} d={d} fill={`var(--s${si + 1})`} />
                  })}
                  <text x={cx(gi)} y={height - 5} textAnchor="middle" fontSize={10.5} fill={hover === gi ? 'var(--text)' : 'var(--text-3)'}>
                    {g.label}
                  </text>
                </g>
              )
            })}
          </svg>
        )}
        <div
          className="absolute inset-0"
          style={{ touchAction: 'pan-y' }}
          onPointerDown={(e) => {
            clearTimeout(hideTimer.current)
            pick(e.clientX)
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse' || e.buttons || e.pressure > 0) pick(e.clientX)
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        />
        {hover !== null && groups[hover] && (
          <div
            className="pointer-events-none absolute top-0 z-10 w-[152px] -translate-x-1/2 rounded-[12px] border border-line bg-surface-2 px-2.5 py-1.5 shadow-float"
            style={{ left: tipLeft }}
          >
            <p className="text-caption text-ink-3">{groups[hover].title ?? groups[hover].label}</p>
            {groups[hover].values.map((v, i) => (
              <p key={i} className="flex items-center gap-1.5 text-footnote text-ink">
                <span aria-hidden className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: `var(--s${i + 1})` }} />
                {series.length > 1 && <span className="min-w-0 flex-1 truncate text-ink-2">{series[i]}</span>}
                <span className="amount font-semibold">{money(v)}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
