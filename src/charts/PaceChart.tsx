import { useMemo, useRef, useState } from 'react'
import { addDays, formatDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import type { Currency, ISODate } from '@/lib/types'
import { useT } from '@/i18n'
import { clamp, niceScale, tickLabel, useWidth } from './util'

/**
 * Spending so far this period as one line, against the even pace that would
 * use the budget exactly (a dashed reference line). One series, so no legend:
 * the card title says what is plotted. Touch or arrow keys read any day.
 */
export function PaceChart({
  values,
  days,
  budget,
  start,
  currency,
  height = 150,
}: {
  /** Cumulative spending per elapsed day, minor units. */
  values: number[]
  /** Length of the whole period in days. */
  days: number
  /** The budget for the period. Leave out for no reference line. */
  budget?: number
  start: ISODate
  currency: Currency
  height?: number
}) {
  const t = useT()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const padL = 36
  const padR = 10
  const padT = 10
  const padB = 20
  const w = Math.max(0, width - padL - padR)
  const h = height - padT - padB
  const last = values.length ? values[values.length - 1] : 0
  const scale = useMemo(() => niceScale(Math.max(last, budget ?? 0)), [last, budget])
  const compact = scale.max >= 1_000_000
  const x = (i: number) => padL + (days > 1 ? (i / (days - 1)) * w : 0)
  const y = (v: number) => padT + h - (v / scale.max) * h
  const ticks: number[] = []
  for (let v = 0; v <= scale.max; v += scale.step) ticks.push(v)

  const path = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
  const area = values.length > 1 ? `${path}L${x(values.length - 1).toFixed(1)},${y(0)}L${x(0)},${y(0)}Z` : ''
  const pace = (i: number) => (budget ? (budget * (i + 1)) / days : 0)

  const pick = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect || !values.length) return
    const rel = clamp((clientX - rect.left - padL) / Math.max(1, w), 0, 1)
    setHover(clamp(Math.round(rel * (days - 1)), 0, values.length - 1))
  }
  const release = () => {
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setHover(null), 2200)
  }

  const money = (v: number) => formatMoney(v, currency, t.lang, { decimals: 'never' })
  const hx = hover !== null ? x(hover) : 0
  const tipLeft = clamp(hx, 78, Math.max(78, width - 78))

  return (
    <div
      ref={ref}
      className="relative select-none"
      style={{ height }}
      tabIndex={0}
      role="img"
      aria-label={
        budget
          ? t('home.paceAria', { spent: money(last), budget: money(budget) })
          : t('home.paceAriaNoBudget', { spent: money(last) })
      }
      onKeyDown={(e) => {
        if (!values.length) return
        if (e.key === 'ArrowRight') setHover((i) => clamp((i ?? -1) + 1, 0, values.length - 1))
        if (e.key === 'ArrowLeft') setHover((i) => clamp((i ?? values.length) - 1, 0, values.length - 1))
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
          <text x={padL} y={height - 4} fontSize={10.5} fill="var(--text-3)">
            {formatDate(start, t.lang, { year: false })}
          </text>
          <text x={width - padR} y={height - 4} textAnchor="end" fontSize={10.5} fill="var(--text-3)">
            {formatDate(addDays(start, days - 1), t.lang, { year: false })}
          </text>

          {budget ? (
            <line
              x1={x(0)}
              y1={y(pace(0))}
              x2={x(days - 1)}
              y2={y(budget)}
              stroke="var(--text-3)"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              strokeLinecap="round"
            />
          ) : null}

          {area && <path d={area} fill="var(--s1)" opacity={0.1} />}
          {values.length > 1 && <path d={path} fill="none" stroke="var(--s1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {values.length > 0 && hover === null && (
            <circle cx={x(values.length - 1)} cy={y(last)} r={5} fill="var(--s1)" stroke="var(--surface)" strokeWidth={2} />
          )}

          {hover !== null && (
            <g>
              <line x1={hx} x2={hx} y1={padT} y2={padT + h} stroke="var(--axis)" strokeWidth={1} />
              <circle cx={hx} cy={y(values[hover])} r={5} fill="var(--s1)" stroke="var(--surface)" strokeWidth={2} />
            </g>
          )}
        </svg>
      )}

      {/* Wider than the line: the whole plot scrubs. Vertical drags still scroll the page. */}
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

      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 w-[148px] -translate-x-1/2 rounded-[12px] border border-line bg-surface-2 px-2.5 py-1.5 shadow-float"
          style={{ left: tipLeft }}
        >
          <p className="text-caption text-ink-3">{formatDate(addDays(start, hover), t.lang, { weekday: true, year: false })}</p>
          <p className="amount text-footnote font-semibold text-ink">{money(values[hover])}</p>
          {budget ? (
            <p className="amount text-caption text-ink-3">
              {t('home.paceTip', { amount: money(Math.round(pace(hover))) })}
            </p>
          ) : null}
        </div>
      )}
    </div>
  )
}
