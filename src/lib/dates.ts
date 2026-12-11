import type { Frequency, ISODate } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Parses 'YYYY-MM-DD' as a local date at midnight. */
export function fromISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

export function today(): ISODate {
  return toISO(new Date())
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** Adds months and clamps the day (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(s: ISODate, n: number): ISODate {
  const d = fromISO(s)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return toISO(d)
}

export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000)
}

export function daysUntil(s: ISODate): number {
  return daysBetween(today(), s)
}

export function monthKey(s: ISODate): string {
  return s.slice(0, 7)
}

export function nextOccurrence(s: ISODate, f: Frequency | 'daily'): ISODate {
  switch (f) {
    case 'daily':
      return addDays(s, 1)
    case 'weekly':
      return addDays(s, 7)
    case 'monthly':
      return addMonths(s, 1)
    case 'quarterly':
      return addMonths(s, 3)
    case 'yearly':
      return addMonths(s, 12)
  }
}

export interface Period {
  start: ISODate
  /** Inclusive. */
  end: ISODate
  days: number
}

/**
 * The budget period that contains `ref`. With startDay 1 this is the calendar
 * month; with startDay 10 it runs from the 10th to the 9th of the next month.
 */
export function periodFor(ref: ISODate, startDay: number): Period {
  const d = fromISO(ref)
  const sd = Math.min(Math.max(startDay, 1), 28)
  let y = d.getFullYear()
  let m = d.getMonth()
  if (d.getDate() < sd) m -= 1
  const start = new Date(y, m, sd)
  const next = new Date(start.getFullYear(), start.getMonth() + 1, sd)
  const end = new Date(next)
  end.setDate(end.getDate() - 1)
  const s = toISO(start)
  const e = toISO(end)
  return { start: s, end: e, days: daysBetween(s, e) + 1 }
}

export function shiftPeriod(p: Period, n: number, startDay: number): Period {
  return periodFor(addMonths(p.start, n), startDay)
}

export function inRange(s: ISODate, start: ISODate, end: ISODate): boolean {
  return s >= start && s <= end
}

// ---------------------------------------------------------------- formatting

const locales = { ro: 'ro-RO', en: 'en-GB' } as const
type L = keyof typeof locales

const cache = new Map<string, Intl.DateTimeFormat>()
function fmt(lang: L, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = lang + JSON.stringify(opts)
  let f = cache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(locales[lang], opts)
    cache.set(key, f)
  }
  return f
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** "15 ian." / "15 Jan"; adds the year when it is not the current one. */
export function formatDate(s: ISODate, lang: L, opts: { year?: boolean; weekday?: boolean } = {}): string {
  const d = fromISO(s)
  const showYear = opts.year ?? d.getFullYear() !== new Date().getFullYear()
  return fmt(lang, {
    day: 'numeric',
    month: 'short',
    ...(showYear ? { year: 'numeric' } : {}),
    ...(opts.weekday ? { weekday: 'short' } : {}),
  }).format(d)
}

export function formatLongDate(s: ISODate, lang: L): string {
  return cap(fmt(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(fromISO(s)))
}

export function formatMonth(s: ISODate, lang: L, withYear = true): string {
  return cap(fmt(lang, { month: 'long', ...(withYear ? { year: 'numeric' } : {}) }).format(fromISO(s)))
}

export function formatMonthShort(s: ISODate, lang: L): string {
  return fmt(lang, { month: 'short' }).format(fromISO(s)).replace('.', '')
}

export function formatWeekday(s: ISODate, lang: L, style: 'short' | 'narrow' | 'long' = 'short'): string {
  return fmt(lang, { weekday: style }).format(fromISO(s))
}

export function formatPeriod(p: Period, lang: L): string {
  const isCalendarMonth = p.start.endsWith('-01')
  if (isCalendarMonth) return formatMonth(p.start, lang)
  return `${formatDate(p.start, lang, { year: false })} – ${formatDate(p.end, lang, { year: false })}`
}

/** Month grid for a calendar: whole weeks covering the month of `ref`. */
export function monthGrid(ref: ISODate, mondayFirst: boolean): ISODate[] {
  const first = fromISO(ref.slice(0, 8) + '01')
  const offset = (first.getDay() - (mondayFirst ? 1 : 0) + 7) % 7
  const start = new Date(first)
  start.setDate(1 - offset)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
  const total = Math.ceil((offset + last.getDate()) / 7) * 7
  const out: ISODate[] = []
  for (let i = 0; i < total; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    out.push(toISO(d))
  }
  return out
}

export function weekdayHeaders(lang: L, mondayFirst: boolean): string[] {
  // 2024-01-01 was a Monday.
  const base = mondayFirst ? '2024-01-01' : '2023-12-31'
  return Array.from({ length: 7 }, (_, i) => formatWeekday(addDays(base, i), lang, 'narrow'))
}

export function nowTime(): string {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Local Date for a date and an optional 'HH:mm' (defaults to 09:00). */
export function atTime(s: ISODate, time?: string): Date {
  const d = fromISO(s)
  const [h, m] = (time ?? '09:00').split(':').map(Number)
  d.setHours(h ?? 9, m ?? 0, 0, 0)
  return d
}
