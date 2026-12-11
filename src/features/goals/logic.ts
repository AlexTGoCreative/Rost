import { daysBetween, today, type Period } from '@/lib/dates'
import type { Currency, Database, Goal, ISODate, Settings, Wish } from '@/lib/types'
import { currentPeriod, goalPlan, openGoals, toBase, type GoalPlan } from '@/store/finance'

/**
 * Derived values for goals and wishes that the screens in this folder share.
 * Everything here is pure; the totals themselves come from store/finance.ts.
 */

export type GoalState = 'reached' | 'behind' | 'onTrack' | 'noDeadline'

export const periodHalfOver = (period: Period, ref: ISODate) => (daysBetween(period.start, ref) + 1) * 2 > period.days

/** Behind = past the deadline, or this period's share is still missing after mid-period. */
export function goalState(goal: Goal, plan: GoalPlan, period: Period, ref: ISODate): GoalState {
  if (plan.done) return 'reached'
  if (plan.late) return 'behind'
  if (!goal.deadline) return 'noDeadline'
  if (plan.dueThisPeriod > 0 && periodHalfOver(period, ref)) return 'behind'
  return 'onTrack'
}

export interface GoalView {
  goal: Goal
  plan: GoalPlan
  state: GoalState
}

export function viewGoal(db: Database, goal: Goal, period: Period, ref: ISODate): GoalView {
  const plan = goalPlan(db, goal, period, ref)
  return { goal, plan, state: goalState(goal, plan, period, ref) }
}

/** Soonest deadline first, goals without a deadline last. */
export function sortGoals(goals: Goal[]): Goal[] {
  return [...goals].sort((a, b) => {
    if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline) || a.createdAt - b.createdAt
    if (a.deadline) return -1
    if (b.deadline) return 1
    return a.createdAt - b.createdAt
  })
}

export interface GoalsOverview {
  open: GoalView[]
  closed: GoalView[]
  /** Still to set aside this period across open goals, in the base currency. */
  due: number
  /** True when at least one open goal has a monthly plan. */
  planned: boolean
}

export function goalsOverview(db: Database, s: Settings, ref: ISODate = today()): GoalsOverview {
  const period = currentPeriod(s, ref)
  const open = sortGoals(openGoals(db)).map((g) => viewGoal(db, g, period, ref))
  const closed = db.goals
    .filter((g) => g.closedAt)
    .sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0))
    .map((g) => viewGoal(db, g, period, ref))
  const due = open.reduce((sum, v) => sum + toBase(v.plan.dueThisPeriod, v.goal.currency, s), 0)
  return { open, closed, due, planned: open.some((v) => v.goal.deadline && !v.plan.done) }
}

/** Priority 1 first, then the nearest target date, items without a date last. */
export function sortWishes(wishes: Wish[]): Wish[] {
  return [...wishes].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority
    if (a.targetDate && b.targetDate) return a.targetDate.localeCompare(b.targetDate) || a.createdAt - b.createdAt
    if (a.targetDate) return -1
    if (b.targetDate) return 1
    return a.createdAt - b.createdAt
  })
}

export const wantedWishes = (wishes: Wish[]) => sortWishes(wishes.filter((w) => !w.boughtAt))

export const boughtWishes = (wishes: Wish[]) =>
  wishes.filter((w) => w.boughtAt).sort((a, b) => (b.boughtAt ?? 0) - (a.boughtAt ?? 0))

/** Round amounts for the quick chips, in whole units of the currency. */
const QUICK: Record<Currency, [number, number, number]> = {
  RON: [50, 100, 500],
  PLN: [50, 100, 500],
  BGN: [20, 50, 200],
  HUF: [5000, 10000, 50000],
  CZK: [200, 500, 2000],
  MDL: [200, 500, 2000],
  TRY: [500, 1000, 5000],
}

export function quickAmounts(currency: Currency): number[] {
  return (QUICK[currency] ?? [10, 50, 100]).map((n) => n * 100)
}

/** Makes what the user typed openable: adds https:// when no scheme was given. */
export function normalizeUrl(input: string): string {
  const s = input.trim()
  if (!s) return ''
  return /^https?:\/\//i.test(s) ? s : `https://${s.replace(/^\/+/, '')}`
}
