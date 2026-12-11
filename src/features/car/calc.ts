import { daysBetween, today } from '@/lib/dates'
import type { CarDue, CarLog, CarLogKind, ISODate, Lang, Settings } from '@/lib/types'
import { toBase } from '@/store/finance'

/** A deadline counts as "soon" from this many days, or kilometres, before it. */
export const SOON_DAYS = 15
export const SOON_KM = 1000

export type DueState = 'overdue' | 'soon' | 'ok'

export function dueState(due: CarDue, odometer: number | undefined, ref: ISODate = today()): DueState {
  let state: DueState = 'ok'
  if (due.dueDate) {
    const days = daysBetween(ref, due.dueDate)
    if (days < 0) return 'overdue'
    if (days <= SOON_DAYS) state = 'soon'
  }
  if (due.dueOdometer && odometer) {
    const km = due.dueOdometer - odometer
    if (km <= 0) return 'overdue'
    if (km <= SOON_KM) state = 'soon'
  }
  return state
}

/** By due date, soonest first; deadlines without a date come last, by odometer. */
export function sortDues(dues: CarDue[]): CarDue[] {
  return [...dues].sort((a, b) => {
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate) || a.createdAt - b.createdAt
    if (a.dueDate) return -1
    if (b.dueDate) return 1
    return (a.dueOdometer ?? Infinity) - (b.dueOdometer ?? Infinity) || a.createdAt - b.createdAt
  })
}

/** Newest first. */
export function sortLogs(logs: CarLog[]): CarLog[] {
  return [...logs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
}

export interface CarCosts {
  /** Base currency, minor units. */
  total: number
  perMonth: number
  /** Largest first. `share` is of the total, `bar` is relative to the largest. */
  byKind: { kind: CarLogKind; amount: number; share: number; bar: number }[]
}

/** What one car cost in the calendar year of `ref`, from its log entries. */
export function carCosts(logs: CarLog[], s: Settings, ref: ISODate = today()): CarCosts {
  const year = ref.slice(0, 4)
  const sums = new Map<CarLogKind, number>()
  let total = 0
  let first: ISODate | undefined
  for (const log of logs) {
    if (!log.date.startsWith(year) || log.date > ref) continue
    const v = toBase(log.cost, log.currency, s)
    if (!v) continue
    total += v
    sums.set(log.kind, (sums.get(log.kind) ?? 0) + v)
    if (!first || log.date < first) first = log.date
  }
  // Average over the months since the first entry of the year, this month included.
  const months = first ? Number(ref.slice(5, 7)) - Number(first.slice(5, 7)) + 1 : 1
  const ranked = [...sums.entries()].sort((a, b) => b[1] - a[1])
  const max = ranked[0]?.[1] ?? 0
  return {
    total,
    perMonth: Math.round(total / Math.max(1, months)),
    byKind: ranked.map(([kind, amount]) => ({
      kind,
      amount,
      share: total > 0 ? amount / total : 0,
      bar: max > 0 ? amount / max : 0,
    })),
  }
}

/**
 * Average consumption in litres per 100 km: the litres of every fill after
 * the first, over the distance between the first and the last fill. Null
 * until there are two fills with both an odometer reading and litres.
 */
export function fuelConsumption(logs: CarLog[]): number | null {
  const fills = logs
    .filter((l) => l.kind === 'fuel' && (l.odometer ?? 0) > 0 && (l.litres ?? 0) > 0)
    .sort((a, b) => a.odometer! - b.odometer!)
  if (fills.length < 2) return null
  const distance = fills[fills.length - 1].odometer! - fills[0].odometer!
  if (distance <= 0) return null
  const litres = fills.slice(1).reduce((sum, l) => sum + l.litres!, 0)
  return (litres / distance) * 100
}

const locales = { ro: 'ro-RO', en: 'en-GB' } as const
const formats = new Map<string, Intl.NumberFormat>()

/** "148.250" / "148,250": a plain number with grouping, for kilometres and litres. */
export function formatNumber(n: number, lang: Lang, decimals = 0): string {
  const key = `${lang}:${decimals}`
  let f = formats.get(key)
  if (!f) {
    f = new Intl.NumberFormat(locales[lang], {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: 'always',
    })
    formats.set(key, f)
  }
  return f.format(n)
}
