import { useEffect, useMemo, useRef } from 'react'
import { motion } from 'motion/react'
import { Card, IconButton, cx, slotColor } from '@/ui'
import { useT } from '@/i18n'
import { formatLongDate, formatMonth, monthGrid, weekdayHeaders } from '@/lib/dates'
import type { ISODate } from '@/lib/types'
import { agenda, busyDays } from '@/store/agenda'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { KIND, KIND_ORDER, dayCounts } from './rows'

/** A month to look at and pick a day from, with dots for what each day holds. */
export function MonthCard({
  month,
  selected,
  today,
  onSelect,
  onShift,
  onToday,
}: {
  /** Any day of the month shown. */
  month: ISODate
  selected: ISODate
  today: ISODate
  onSelect: (day: ISODate) => void
  onShift: (months: number) => void
  onToday: () => void
}) {
  const t = useT()
  const db = useStore((s) => s.db)
  const monday = useStore((s) => s.settings.weekStartsMonday)
  const direction = useRef(0)
  const touch = useRef<{ x: number; y: number } | null>(null)
  // The grid slides in when the month changes, not when the screen first appears.
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
  }, [])

  const grid = useMemo(() => monthGrid(month, monday), [month, monday])
  const { busy, counts } = useMemo(() => {
    const from = grid[0]
    const to = grid[grid.length - 1]
    return { busy: busyDays(db, from, to), counts: dayCounts(agenda(db, from, to), from, to) }
  }, [db, grid])

  const shift = (n: number) => {
    direction.current = n
    haptic('select')
    onShift(n)
  }
  const inMonth = (d: ISODate) => d.slice(0, 7) === month.slice(0, 7)
  const showToday = !inMonth(today) || selected !== today

  return (
    <Card className="!p-3">
      <div className="flex items-center pb-1">
        <h2 className="min-w-0 flex-1 truncate pl-2 text-headline font-semibold text-ink">{formatMonth(month, t.lang)}</h2>
        {showToday && (
          <button
            type="button"
            onClick={() => {
              direction.current = today < month ? -1 : 1
              onToday()
            }}
            className="press min-h-11 px-3 text-subhead font-semibold text-primary"
          >
            {t('common.today')}
          </button>
        )}
        <IconButton icon="left" label={t('agenda.prevMonth')} onClick={() => shift(-1)} />
        <IconButton icon="right" label={t('agenda.nextMonth')} onClick={() => shift(1)} />
      </div>

      <div aria-hidden className="grid grid-cols-7 pb-1">
        {weekdayHeaders(t.lang, monday).map((d, i) => (
          <span key={i} className="text-center text-caption font-semibold text-ink-3 uppercase">
            {d}
          </span>
        ))}
      </div>

      <motion.div
        key={month.slice(0, 7)}
        initial={mounted.current ? { opacity: 0, x: direction.current * 18 } : false}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.2 }}
        className="grid grid-cols-7 gap-y-0.5"
        // A sideways swipe turns the page.
        onTouchStart={(e) => {
          const p = e.touches[0]
          touch.current = p ? { x: p.clientX, y: p.clientY } : null
        }}
        onTouchEnd={(e) => {
          const from = touch.current
          const p = e.changedTouches[0]
          touch.current = null
          if (!from || !p) return
          const dx = p.clientX - from.x
          const dy = p.clientY - from.y
          if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) shift(dx < 0 ? 1 : -1)
        }}
      >
        {grid.map((day) => {
          const isToday = day === today
          const isSelected = day === selected
          const outside = !inMonth(day)
          const n = counts.get(day) ?? 0
          const kinds = busy.get(day)
          const dots = kinds ? KIND_ORDER.filter((k) => kinds.has(k)).slice(0, 3) : []
          return (
            <button
              key={day}
              type="button"
              aria-label={`${formatLongDate(day, t.lang)}, ${n ? t.n('agenda.dayItems', n) : t('agenda.dayNone')}`}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              onClick={() => {
                if (outside) direction.current = day < month ? -1 : 1
                haptic('select')
                onSelect(day)
              }}
              className={cx('press flex h-11 flex-col items-center pt-0.5', outside && 'opacity-45')}
            >
              <span
                className={cx(
                  'tnum grid h-[30px] w-[30px] place-items-center rounded-full text-subhead',
                  isToday ? 'bg-primary-fill font-semibold text-on-primary' : outside ? 'text-ink-3' : 'text-ink',
                  isSelected && !isToday && 'font-semibold ring-2 ring-primary',
                  isSelected && isToday && 'ring-2 ring-primary ring-offset-2 ring-offset-surface',
                )}
              >
                {Number(day.slice(8))}
              </span>
              {/* Low enough to stay clear of the ring around a selected today. */}
              <span aria-hidden className="mt-[7px] flex h-1 gap-[3px]">
                {dots.map((k) => (
                  <span key={k} className="h-1 w-1 rounded-full" style={{ background: slotColor(KIND[k].color) }} />
                ))}
              </span>
            </button>
          )
        })}
      </motion.div>
    </Card>
  )
}
