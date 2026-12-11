import { describe, expect, it } from 'vitest'
import type { Contribution, Database, Goal, Recurring, Settings, Transaction } from '@/lib/types'
import { periodFor } from '@/lib/dates'
import { defaultSettings, emptyDatabase, rebaseRates } from './defaults'
import { accountBalance, forecast, goalPlan, periodTotals, safeToSpend, toBase, totalBalance, totalSetAside } from './finance'

const REF = '2026-03-11' // a 31-day month; 21 days left counting today

const base = { createdAt: 0, updatedAt: 0 }
let n = 0
const id = () => `t${++n}`

function world(patch: Partial<Settings> = {}): { db: Database; s: Settings } {
  const db = emptyDatabase()
  db.accounts.push({ ...base, id: 'card', name: 'Card', type: 'card', currency: 'RON', initialBalance: 500000, order: 0 } as Database['accounts'][number])
  const s: Settings = { ...defaultSettings(), baseCurrency: 'RON', monthStartDay: 1, monthlyBudget: 300000, ...patch }
  return { db, s }
}
const expense = (db: Database, amount: number, date: string, extra: Partial<Transaction> = {}) =>
  db.transactions.push({ ...base, id: id(), type: 'expense', amount, currency: 'RON', date, accountId: 'card', categoryId: 'cat_groceries', ...extra } as Transaction)
const bill = (db: Database, amount: number, nextDate: string, extra: Partial<Recurring> = {}) =>
  db.recurring.push({ ...base, id: id(), title: 'Bill', type: 'expense', amount, currency: 'RON', frequency: 'monthly', nextDate, ...extra } as Recurring)
const goal = (db: Database, target: number, deadline?: string): Goal => {
  const g = { ...base, id: id(), name: 'Goal', target, currency: 'RON', deadline, icon: 'target', color: 1 } as Goal
  db.goals.push(g)
  return g
}
const put = (db: Database, goalId: string, amount: number, date: string) =>
  db.contributions.push({ ...base, id: id(), goalId, amount, date } as Contribution)

describe('safe to spend', () => {
  it('splits what is left of the budget over the days left', () => {
    const { db, s } = world()
    expense(db, 90000, '2026-03-05')
    const r = safeToSpend(db, s, REF)
    expect(r.left).toBe(210000)
    expect(r.daysLeft).toBe(21)
    expect(r.perDay).toBe(10000)
    expect(r.todayLeft).toBe(10000)
  })

  it('holds back bills still to come this period, not those of the next', () => {
    const { db, s } = world()
    expense(db, 90000, '2026-03-05')
    bill(db, 42000, '2026-03-20')
    bill(db, 99000, '2026-04-02')
    const r = safeToSpend(db, s, REF)
    expect(r.billsLeft).toBe(42000)
    expect(r.perDay).toBe(8000)
  })

  it('holds back a bill that is late and still unpaid, once', () => {
    const { db, s } = world()
    bill(db, 21000, '2026-03-09')
    expect(safeToSpend(db, s, REF).billsLeft).toBe(21000)
    bill(db, 10000, '2026-01-05') // two months late still counts once
    expect(safeToSpend(db, s, REF).billsLeft).toBe(31000)
  })

  it('holds back what goals with a deadline still need this month', () => {
    const { db, s } = world()
    const g = goal(db, 120000, '2026-06-15') // March to June: four periods, 300 lei each
    expect(goalPlan(db, g, periodFor(REF, 1), REF).perMonth).toBe(30000)
    expect(safeToSpend(db, s, REF).goalsLeft).toBe(30000)
    put(db, g.id, 30000, '2026-03-08')
    expect(safeToSpend(db, s, REF).goalsLeft).toBe(0)
  })

  it('keeps the allowance for the day fixed while you spend it', () => {
    const { db, s } = world()
    expense(db, 90000, '2026-03-05')
    expense(db, 4000, REF)
    const r = safeToSpend(db, s, REF)
    expect(r.perDay).toBe(10000)
    expect(r.todayLeft).toBe(6000)
  })

  it('goes negative for the day when overspent, and never invents an allowance', () => {
    const { db, s } = world()
    expense(db, 320000, '2026-03-05')
    const r = safeToSpend(db, s, REF)
    expect(r.left).toBeLessThan(0)
    expect(r.perDay).toBe(0)
    expense(db, 5000, REF)
    expect(safeToSpend(db, s, REF).todayLeft).toBe(-5000)
  })

  it('falls back to category budgets, then to income, when no budget is set', () => {
    const { db, s } = world({ monthlyBudget: 0 })
    expect(safeToSpend(db, s, REF).known).toBe(false)
    db.transactions.push({ ...base, id: id(), type: 'income', amount: 420000, currency: 'RON', date: '2026-03-02', accountId: 'card' } as Transaction)
    expect(safeToSpend(db, s, REF)).toMatchObject({ known: true, basis: 'income', budget: 420000 })
    db.categories[0].budget = 100000
    expect(safeToSpend(db, s, REF)).toMatchObject({ basis: 'categories', budget: 100000 })
  })

  it('follows a payday that is not the first of the month', () => {
    const { db, s } = world({ monthStartDay: 10 })
    expense(db, 50000, '2026-03-09') // previous period
    expense(db, 20000, '2026-03-10')
    const r = safeToSpend(db, s, REF)
    expect(r.period).toMatchObject({ start: '2026-03-10', end: '2026-04-09' })
    expect(r.spent).toBe(20000)
  })
})

describe('balances', () => {
  it('counts income, expenses and transfers, and ignores other accounts', () => {
    const { db, s } = world()
    db.accounts.push({ ...base, id: 'cash', name: 'Cash', type: 'cash', currency: 'RON', initialBalance: 10000, order: 1 } as Database['accounts'][number])
    expense(db, 25000, '2026-03-01')
    db.transactions.push({ ...base, id: id(), type: 'income', amount: 100000, currency: 'RON', date: '2026-03-02', accountId: 'card' } as Transaction)
    db.transactions.push({ ...base, id: id(), type: 'transfer', amount: 30000, currency: 'RON', date: '2026-03-03', accountId: 'card', toAccountId: 'cash' } as Transaction)
    expect(accountBalance(db, db.accounts[0], s)).toBe(545000)
    expect(accountBalance(db, db.accounts[1], s)).toBe(40000)
    expect(totalBalance(db, s)).toBe(585000)
  })

  it('leaves transfers out of spending and income', () => {
    const { db, s } = world()
    db.accounts.push({ ...base, id: 'cash', name: 'Cash', type: 'cash', currency: 'RON', initialBalance: 0, order: 1 } as Database['accounts'][number])
    db.transactions.push({ ...base, id: id(), type: 'transfer', amount: 30000, currency: 'RON', date: '2026-03-03', accountId: 'card', toAccountId: 'cash' } as Transaction)
    expect(periodTotals(db, s, periodFor(REF, 1))).toMatchObject({ expense: 0, income: 0 })
  })

  it('converts foreign amounts through the rates', () => {
    const { s } = world()
    s.rates = { RON: 1, EUR: 5 }
    expect(toBase(10000, 'EUR', s)).toBe(50000)
    expect(rebaseRates(s.rates, 'EUR')).toMatchObject({ EUR: 1, RON: 0.2 })
  })

  it('sums what is set aside in open goals only', () => {
    const { db, s } = world()
    const a = goal(db, 100000)
    const b = goal(db, 100000)
    put(db, a.id, 40000, '2026-03-01')
    put(db, b.id, 25000, '2026-03-01')
    put(db, a.id, -10000, '2026-03-02')
    expect(totalSetAside(db, s)).toBe(55000)
    b.closedAt = 1
    expect(totalSetAside(db, s)).toBe(30000)
  })
})

describe('goal plan', () => {
  it('marks a goal late once its deadline has passed unfinished', () => {
    const { db } = world()
    const g = goal(db, 50000, '2026-03-01')
    expect(goalPlan(db, g, periodFor(REF, 1), REF)).toMatchObject({ late: true, done: false })
    put(db, g.id, 50000, '2026-03-10')
    expect(goalPlan(db, g, periodFor(REF, 1), REF)).toMatchObject({ late: false, done: true, remaining: 0 })
  })
})

describe('forecast', () => {
  it('walks the balance through upcoming bills and income', () => {
    const { db, s } = world()
    bill(db, 100000, '2026-03-15')
    bill(db, 400000, '2026-03-25', { type: 'income' })
    const f = forecast(db, s, 30, REF)
    expect(f[0].balance).toBe(500000)
    expect(f.find((p) => p.date === '2026-03-15')?.balance).toBe(400000)
    // 30 days end on 10 April, before either repeats: 5,000 - 1,000 + 4,000 lei.
    expect(f[f.length - 1].balance).toBe(800000)
  })
})
