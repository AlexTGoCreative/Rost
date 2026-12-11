import { addDays, inRange, nextOccurrence, today } from '@/lib/dates'
import type { CollectionName, Currency, Database, ID, ISODate } from '@/lib/types'

export type AgendaKind = 'event' | 'task' | 'bill' | 'income' | 'car' | 'goal' | 'wish' | 'trip'

export interface AgendaItem {
  key: string
  kind: AgendaKind
  date: ISODate
  time?: string
  title: string
  /** For car items without a custom title: the translation key suffix. */
  carKind?: string
  amount?: number
  currency?: Currency
  done?: boolean
  overdue?: boolean
  ref: { collection: CollectionName; id: ID }
  /** Trips: last day. */
  endDate?: ISODate
}

/**
 * Everything with a date, from every part of the app, between two dates.
 * Unfinished tasks and unpaid bills from before `from` are included as
 * overdue when `withOverdue` is set.
 */
export function agenda(db: Database, from: ISODate, to: ISODate, withOverdue = false): AgendaItem[] {
  const out: AgendaItem[] = []
  const ref = today()

  for (const e of db.events) {
    const end = e.endDate && e.endDate > e.date ? e.endDate : e.date
    if (end < from || e.date > to) continue
    out.push({
      key: `event:${e.id}`,
      kind: 'event',
      date: e.date < from ? from : e.date,
      time: e.time,
      title: e.title,
      endDate: e.endDate,
      ref: { collection: 'events', id: e.id },
    })
  }

  for (const t of db.tasks) {
    if (!t.due) continue
    const overdue = !t.done && t.due < ref
    if (inRange(t.due, from, to) || (withOverdue && overdue && t.due < from)) {
      out.push({
        key: `task:${t.id}`,
        kind: 'task',
        date: t.due,
        time: t.time,
        title: t.title,
        done: t.done,
        overdue,
        ref: { collection: 'tasks', id: t.id },
      })
    }
  }

  for (const r of db.recurring) {
    if (r.paused) continue
    let d = r.nextDate
    let guard = 0
    let first = true
    while (d <= to && guard++ < 400) {
      const overdue = first && d < ref
      if (d >= from || (withOverdue && overdue)) {
        out.push({
          key: `rec:${r.id}:${d}`,
          kind: r.type === 'income' ? 'income' : 'bill',
          date: d,
          title: r.title,
          amount: r.amount,
          currency: r.currency,
          overdue: overdue && r.type === 'expense',
          ref: { collection: 'recurring', id: r.id },
        })
      }
      first = false
      d = nextOccurrence(d, r.frequency)
    }
  }

  for (const d of db.carDues) {
    if (!d.dueDate) continue
    const overdue = d.dueDate < ref
    if (inRange(d.dueDate, from, to) || (withOverdue && overdue && d.dueDate < from)) {
      out.push({
        key: `car:${d.id}`,
        kind: 'car',
        date: d.dueDate,
        title: d.title ?? '',
        carKind: d.kind,
        amount: d.estCost,
        currency: d.currency,
        overdue,
        ref: { collection: 'carDues', id: d.id },
      })
    }
  }

  for (const g of db.goals) {
    if (g.closedAt || !g.deadline || !inRange(g.deadline, from, to)) continue
    out.push({
      key: `goal:${g.id}`,
      kind: 'goal',
      date: g.deadline,
      title: g.name,
      amount: g.target,
      currency: g.currency,
      ref: { collection: 'goals', id: g.id },
    })
  }

  for (const w of db.wishes) {
    if (w.boughtAt || !w.targetDate || !inRange(w.targetDate, from, to)) continue
    out.push({
      key: `wish:${w.id}`,
      kind: 'wish',
      date: w.targetDate,
      title: w.name,
      amount: w.price,
      currency: w.currency,
      ref: { collection: 'wishes', id: w.id },
    })
  }

  for (const t of db.trips) {
    if (t.end < from || t.start > to) continue
    out.push({
      key: `trip:${t.id}`,
      kind: 'trip',
      date: t.start < from ? from : t.start,
      endDate: t.end,
      title: t.name,
      ref: { collection: 'trips', id: t.id },
    })
  }

  return out.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || (a.time ?? '99:99').localeCompare(b.time ?? '99:99') || a.title.localeCompare(b.title),
  )
}

/** Which days in a range have something on them, for calendar dots. */
export function busyDays(db: Database, from: ISODate, to: ISODate): Map<ISODate, Set<AgendaKind>> {
  const map = new Map<ISODate, Set<AgendaKind>>()
  const mark = (d: ISODate, k: AgendaKind) => {
    if (d < from || d > to) return
    let set = map.get(d)
    if (!set) map.set(d, (set = new Set()))
    set.add(k)
  }
  for (const item of agenda(db, from, to)) {
    if (item.kind === 'task' && item.done) continue
    if ((item.kind === 'trip' || item.kind === 'event') && item.endDate && item.endDate > item.date) {
      let d = item.date
      let guard = 0
      while (d <= item.endDate && guard++ < 370) {
        mark(d, item.kind)
        d = addDays(d, 1)
      }
    } else {
      mark(item.date, item.kind)
    }
  }
  return map
}
