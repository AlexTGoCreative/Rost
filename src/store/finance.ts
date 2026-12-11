import {
  addDays,
  addMonths,
  daysBetween,
  inRange,
  nextOccurrence,
  periodFor,
  today,
  type Period,
} from '@/lib/dates'
import { convert } from '@/lib/money'
import type {
  Account,
  Category,
  Currency,
  Database,
  Goal,
  ID,
  ISODate,
  Recurring,
  Settings,
  Transaction,
  Trip,
  Wish,
} from '@/lib/types'

export const toBase = (amount: number, currency: Currency, s: Settings) =>
  convert(amount, currency, s.baseCurrency, s.rates)

// ---------------------------------------------------------------- accounts

export function accountBalance(db: Database, acc: Account, s: Settings): number {
  let bal = acc.initialBalance
  for (const t of db.transactions) {
    if (t.accountId === acc.id) {
      const v = convert(t.amount, t.currency, acc.currency, s.rates)
      bal += t.type === 'income' ? v : -v
    }
    if (t.type === 'transfer' && t.toAccountId === acc.id) {
      bal += convert(t.amount, t.currency, acc.currency, s.rates)
    }
  }
  return bal
}

export function totalBalance(db: Database, s: Settings): number {
  return db.accounts
    .filter((a) => !a.archived)
    .reduce((sum, a) => sum + toBase(accountBalance(db, a, s), a.currency, s), 0)
}

// ---------------------------------------------------------------- goals

export function goalSaved(db: Database, goalId: ID): number {
  let sum = 0
  for (const c of db.contributions) if (c.goalId === goalId) sum += c.amount
  return sum
}

export const openGoals = (db: Database): Goal[] => db.goals.filter((g) => !g.closedAt)

/** Money set aside in open goals, in the base currency. */
export function totalSetAside(db: Database, s: Settings): number {
  return openGoals(db).reduce((sum, g) => sum + toBase(Math.max(0, goalSaved(db, g.id)), g.currency, s), 0)
}

export interface GoalPlan {
  saved: number
  remaining: number
  progress: number
  /** Whole months left until the deadline, at least 1. Undefined without a deadline. */
  monthsLeft?: number
  /** What to set aside per month to arrive on time. */
  perMonth?: number
  daysLeft?: number
  /** Set aside this period so far. */
  thisPeriod: number
  /** Still to set aside this period to stay on pace. */
  dueThisPeriod: number
  done: boolean
  late: boolean
}

export function goalPlan(db: Database, g: Goal, period: Period, ref: ISODate = today()): GoalPlan {
  const saved = goalSaved(db, g.id)
  const remaining = Math.max(0, g.target - saved)
  const progress = g.target > 0 ? Math.min(1, Math.max(0, saved / g.target)) : 0
  let thisPeriod = 0
  for (const c of db.contributions) {
    if (c.goalId === g.id && inRange(c.date, period.start, period.end)) thisPeriod += c.amount
  }
  const plan: GoalPlan = {
    saved,
    remaining,
    progress,
    thisPeriod,
    dueThisPeriod: 0,
    done: remaining === 0 && g.target > 0,
    late: false,
  }
  if (g.deadline) {
    const daysLeft = daysBetween(ref, g.deadline)
    plan.daysLeft = daysLeft
    plan.late = daysLeft < 0 && remaining > 0
    // Count this period and every further period that starts before the deadline.
    let months = 1
    let cursor = addMonths(period.start, 1)
    while (cursor <= g.deadline && months < 600) {
      months++
      cursor = addMonths(cursor, 1)
    }
    plan.monthsLeft = months
    // What was still missing when this period began, spread over the periods left.
    const missingAtStart = remaining + Math.max(0, thisPeriod)
    plan.perMonth = Math.ceil(missingAtStart / months)
    plan.dueThisPeriod = Math.max(0, Math.min(remaining, plan.perMonth - Math.max(0, thisPeriod)))
  }
  return plan
}

// ---------------------------------------------------------------- periods

export interface PeriodTotals {
  income: number
  expense: number
  net: number
  byCategory: Map<ID, number>
  /** Expense per day of the period, index 0 = period start. */
  byDay: number[]
  count: number
}

export function txInPeriod(db: Database, p: Period): Transaction[] {
  return db.transactions.filter((t) => inRange(t.date, p.start, p.end))
}

export function periodTotals(db: Database, s: Settings, p: Period): PeriodTotals {
  const out: PeriodTotals = {
    income: 0,
    expense: 0,
    net: 0,
    byCategory: new Map(),
    byDay: new Array(p.days).fill(0),
    count: 0,
  }
  for (const t of db.transactions) {
    if (t.type === 'transfer' || !inRange(t.date, p.start, p.end)) continue
    const v = toBase(t.amount, t.currency, s)
    out.count++
    if (t.type === 'income') {
      out.income += v
    } else {
      out.expense += v
      const key = t.categoryId ?? 'none'
      out.byCategory.set(key, (out.byCategory.get(key) ?? 0) + v)
      const i = daysBetween(p.start, t.date)
      if (i >= 0 && i < out.byDay.length) out.byDay[i] += v
    }
  }
  out.net = out.income - out.expense
  return out
}

export const currentPeriod = (s: Settings, ref: ISODate = today()) => periodFor(ref, s.monthStartDay)

// ---------------------------------------------------------------- recurring

export interface Occurrence {
  rec: Recurring
  date: ISODate
  /** In the base currency. */
  amount: number
}

/** Every occurrence of every active recurring item between two dates. */
export function occurrences(db: Database, s: Settings, from: ISODate, to: ISODate): Occurrence[] {
  const out: Occurrence[] = []
  for (const rec of db.recurring) {
    if (rec.paused) continue
    let d = rec.nextDate
    let guard = 0
    while (d <= to && guard++ < 400) {
      if (d >= from) out.push({ rec, date: d, amount: toBase(rec.amount, rec.currency, s) })
      d = nextOccurrence(d, rec.frequency)
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** Bills whose date has passed and were not marked paid. */
export function overdueBills(db: Database, ref: ISODate = today()): Recurring[] {
  return db.recurring.filter((r) => !r.paused && r.type === 'expense' && r.nextDate < ref)
}

// ---------------------------------------------------------------- budget and safe to spend

export interface SafeToSpend {
  /** False when there is no budget and no income to work from. */
  known: boolean
  budget: number
  /** Where the budget figure came from. */
  basis: 'budget' | 'categories' | 'income'
  spent: number
  billsLeft: number
  goalsLeft: number
  /** budget − spent − bills still to come − goal money still to set aside. */
  left: number
  daysLeft: number
  /** Allowance for today, before today's spending. */
  perDay: number
  spentToday: number
  /** What is left of today's allowance. Negative when over. */
  todayLeft: number
  period: Period
}

export function safeToSpend(db: Database, s: Settings, ref: ISODate = today()): SafeToSpend {
  const period = periodFor(ref, s.monthStartDay)
  const totals = periodTotals(db, s, period)
  const upcoming = occurrences(db, s, ref, period.end)

  let basis: SafeToSpend['basis'] = 'budget'
  let budget = s.monthlyBudget
  if (!budget) {
    const cats = db.categories.reduce((sum, c) => sum + (c.archived ? 0 : (c.budget ?? 0)), 0)
    if (cats > 0) {
      budget = cats
      basis = 'categories'
    } else {
      const expected = upcoming.filter((o) => o.rec.type === 'income').reduce((sum, o) => sum + o.amount, 0)
      budget = totals.income + expected
      basis = 'income'
    }
  }

  // Bills still to come this period, plus any that are late and still unpaid
  // (`upcoming` starts today, so a bill whose date has passed is not in it).
  const late = overdueBills(db, ref).reduce((sum, r) => sum + toBase(r.amount, r.currency, s), 0)
  const billsLeft = late + upcoming.filter((o) => o.rec.type === 'expense').reduce((sum, o) => sum + o.amount, 0)
  const goalsLeft = openGoals(db).reduce(
    (sum, g) => sum + toBase(goalPlan(db, g, period, ref).dueThisPeriod, g.currency, s),
    0,
  )
  const spentToday = db.transactions
    .filter((t) => t.type === 'expense' && t.date === ref)
    .reduce((sum, t) => sum + toBase(t.amount, t.currency, s), 0)

  const left = budget - totals.expense - billsLeft - goalsLeft
  const daysLeft = daysBetween(ref, period.end) + 1
  // Today's allowance is fixed at the start of the day, so spending during the
  // day eats into it instead of shrinking the allowance under your feet.
  const perDay = Math.max(0, Math.floor((left + spentToday) / daysLeft))
  return {
    known: budget > 0,
    budget,
    basis,
    spent: totals.expense,
    billsLeft,
    goalsLeft,
    left,
    daysLeft,
    perDay,
    spentToday,
    todayLeft: perDay - spentToday,
    period,
  }
}

export interface CategorySpend {
  category?: Category
  id: ID
  spent: number
  budget: number
  share: number
}

export function categorySpend(db: Database, totals: PeriodTotals): CategorySpend[] {
  const byId = new Map(db.categories.map((c) => [c.id, c]))
  const ids = new Set<ID>(totals.byCategory.keys())
  for (const c of db.categories) if (c.kind === 'expense' && !c.archived && c.budget) ids.add(c.id)
  const rows: CategorySpend[] = []
  for (const id of ids) {
    const category = byId.get(id)
    const spent = totals.byCategory.get(id) ?? 0
    rows.push({
      category,
      id,
      spent,
      budget: category?.budget ?? 0,
      share: totals.expense > 0 ? spent / totals.expense : 0,
    })
  }
  return rows.sort((a, b) => b.spent - a.spent || b.budget - a.budget)
}

/** Cumulative spending per day for a period, up to `ref` when it is the current one. */
export function cumulative(totals: PeriodTotals, period: Period, ref: ISODate = today()): number[] {
  const upto = ref < period.start ? 0 : Math.min(period.days, daysBetween(period.start, ref) + 1)
  const out: number[] = []
  let sum = 0
  for (let i = 0; i < upto; i++) {
    sum += totals.byDay[i] ?? 0
    out.push(sum)
  }
  return out
}

export interface MonthPoint {
  period: Period
  income: number
  expense: number
}

export function lastPeriods(db: Database, s: Settings, count: number, ref: ISODate = today()): MonthPoint[] {
  const out: MonthPoint[] = []
  const cur = periodFor(ref, s.monthStartDay)
  for (let i = count - 1; i >= 0; i--) {
    const p = periodFor(addMonths(cur.start, -i), s.monthStartDay)
    const t = periodTotals(db, s, p)
    out.push({ period: p, income: t.income, expense: t.expense })
  }
  return out
}

/**
 * What is left over per day on average, from the last 90 days of income and
 * spending. Null when there is not enough history or nothing is left over.
 */
export function savingRatePerDay(db: Database, s: Settings, ref: ISODate = today()): number | null {
  const from = addDays(ref, -89)
  let income = 0
  let expense = 0
  let first: ISODate | undefined
  for (const t of db.transactions) {
    if (t.type === 'transfer' || !inRange(t.date, from, ref)) continue
    if (!first || t.date < first) first = t.date
    const v = toBase(t.amount, t.currency, s)
    if (t.type === 'income') income += v
    else expense += v
  }
  if (!first || income === 0) return null
  const span = Math.max(14, daysBetween(first, ref) + 1)
  const perDay = (income - expense) / span
  return perDay > 0 ? perDay : null
}

export interface WishOutlook {
  /** Days of saving at the current rate. Null when the rate is unknown. */
  days: number | null
  affordableOn: ISODate | null
  /** Already covered by its linked goal. */
  covered: boolean
  saved: number
}

export function wishOutlook(db: Database, s: Settings, w: Wish, rate: number | null): WishOutlook {
  const saved = w.goalId ? Math.max(0, goalSaved(db, w.goalId)) : 0
  const missing = Math.max(0, toBase(w.price, w.currency, s) - toBase(saved, w.currency, s))
  if (missing === 0) return { days: 0, affordableOn: today(), covered: true, saved }
  if (!rate) return { days: null, affordableOn: null, covered: false, saved }
  const days = Math.ceil(missing / rate)
  return { days, affordableOn: addDays(today(), days), covered: false, saved }
}

// ---------------------------------------------------------------- forecast

export interface ForecastPoint {
  date: ISODate
  balance: number
}

/** Balance for the next `days` days, moved only by recurring items. */
export function forecast(db: Database, s: Settings, days = 30, ref: ISODate = today()): ForecastPoint[] {
  const end = addDays(ref, days)
  const occ = occurrences(db, s, ref, end)
  let balance = totalBalance(db, s)
  const out: ForecastPoint[] = []
  for (let i = 0; i <= days; i++) {
    const date = addDays(ref, i)
    for (const o of occ) {
      if (o.date === date) balance += o.rec.type === 'income' ? o.amount : -o.amount
    }
    out.push({ date, balance })
  }
  return out
}

// ---------------------------------------------------------------- trips

export interface TripMoney {
  planned: number
  paid: number
  spent: number
  /** Planned costs not yet paid, plus what was actually spent. */
  committed: number
  left: number
  days: number
}

export function tripMoney(db: Database, s: Settings, trip: Trip): TripMoney {
  const to = (a: number, c: Currency) => convert(a, c, trip.currency, s.rates)
  let planned = 0
  let paid = 0
  for (const it of trip.items) {
    const v = to(it.cost, it.currency)
    planned += v
    if (it.paid) paid += v
  }
  let spent = 0
  for (const t of db.transactions) {
    if (t.tripId === trip.id && t.type === 'expense') spent += to(t.amount, t.currency)
  }
  // Items marked paid are assumed to be among the recorded expenses only when
  // expenses exist; otherwise count them so the budget is not overstated.
  const committed = Math.max(spent, paid) + (planned - paid)
  return {
    planned,
    paid,
    spent,
    committed,
    left: trip.budget - committed,
    days: daysBetween(trip.start, trip.end) + 1,
  }
}

export function tripStatus(trip: Trip, ref: ISODate = today()): 'upcoming' | 'ongoing' | 'past' {
  if (ref < trip.start) return 'upcoming'
  if (ref > trip.end) return 'past'
  return 'ongoing'
}
