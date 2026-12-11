import { addDays } from '@/lib/dates'
import type { Database, Frequency, ISODate, Recurring, Settings, Transaction } from '@/lib/types'
import { occurrences, overdueBills, toBase } from '@/store/finance'

/** Newest first; entries of the same day in the order they were added, newest first. */
export function sortTx(txs: Transaction[]): Transaction[] {
  return [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
}

export interface DayGroup {
  date: ISODate
  items: Transaction[]
  /** Income minus expenses of the day, base currency. Transfers do not count. */
  net: number
}

/** Groups an already sorted list by day. */
export function groupByDay(txs: Transaction[], s: Settings): DayGroup[] {
  const out: DayGroup[] = []
  for (const tx of txs) {
    let g = out[out.length - 1]
    if (!g || g.date !== tx.date) {
      g = { date: tx.date, items: [], net: 0 }
      out.push(g)
    }
    g.items.push(tx)
    if (tx.type !== 'transfer') {
      const v = toBase(tx.amount, tx.currency, s)
      g.net += tx.type === 'income' ? v : -v
    }
  }
  return out
}

/** How many times a frequency falls in an average month. */
export const PER_MONTH: Record<Frequency, number> = {
  weekly: 52 / 12,
  monthly: 1,
  quarterly: 1 / 3,
  yearly: 1 / 12,
}

/** What the active recurring items of one type add up to per month, base currency. */
export function monthlyRecurring(db: Database, s: Settings, type: Recurring['type']): number {
  let sum = 0
  for (const r of db.recurring) {
    if (r.paused || r.type !== type) continue
    sum += toBase(r.amount, r.currency, s) * PER_MONTH[r.frequency]
  }
  return Math.round(sum)
}

export interface Upcoming {
  rec: Recurring
  date: ISODate
  overdue: boolean
}

/** Late items first, then the next occurrence of every other item due within `days`. */
export function upcomingRecurring(db: Database, s: Settings, ref: ISODate, days = 30): Upcoming[] {
  const late = [
    ...overdueBills(db, ref),
    ...db.recurring.filter((r) => !r.paused && r.type === 'income' && r.nextDate < ref),
  ].sort((a, b) => a.nextDate.localeCompare(b.nextDate))
  const out: Upcoming[] = late.map((rec) => ({ rec, date: rec.nextDate, overdue: true }))
  const seen = new Set(late.map((r) => r.id))
  for (const o of occurrences(db, s, ref, addDays(ref, days))) {
    if (seen.has(o.rec.id)) continue
    seen.add(o.rec.id)
    out.push({ rec: o.rec, date: o.date, overdue: false })
  }
  return out
}

/** Warning from 80% of a budget, negative above 100%. */
export function budgetTone(ratio: number): 'warning' | 'negative' | undefined {
  if (ratio > 1) return 'negative'
  if (ratio >= 0.8) return 'warning'
  return undefined
}
