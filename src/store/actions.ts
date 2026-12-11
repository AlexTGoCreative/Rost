import { addMonths, nextOccurrence, today } from '@/lib/dates'
import type {
  CarDue,
  CarLog,
  ColorSlot,
  Currency,
  Goal,
  GoalLink,
  ID,
  ISODate,
  Transaction,
} from '@/lib/types'
import { goalSaved } from './finance'
import { useStore } from './store'

const st = () => useStore.getState()

/** Lower-case, no diacritics, single spaces. Used for matching and learning. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------------------------------------------------------------- transactions

export type TxInput = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>

export function defaultAccountId(): ID | undefined {
  const { settings, db } = st()
  const open = db.accounts.filter((a) => !a.archived)
  return open.find((a) => a.id === settings.defaultAccountId)?.id ?? open[0]?.id
}

function learn(note: string | undefined, categoryId: ID | undefined) {
  if (!note || !categoryId) return
  const key = normalize(note)
  if (key.length < 3 || key.length > 40) return
  const { settings, setSettings } = st()
  if (settings.learned[key] === categoryId) return
  setSettings({ learned: { ...settings.learned, [key]: categoryId } })
}

export function addTransaction(input: TxInput): Transaction {
  const tx = st().add('transactions', input)
  if (input.type !== 'transfer') learn(input.note, input.categoryId)
  return tx
}

export function updateTransaction(id: ID, patch: Partial<Transaction>) {
  st().update('transactions', id, patch)
  if (patch.categoryId) learn(patch.note ?? st().db.transactions.find((t) => t.id === id)?.note, patch.categoryId)
}

export function deleteTransaction(id: ID) {
  const { db, remove, update } = st()
  for (const log of db.carLogs) {
    if (log.transactionId === id) update('carLogs', log.id, { transactionId: undefined })
  }
  remove('transactions', id)
}

// ---------------------------------------------------------------- recurring

/** Records a bill or income as paid and moves it to its next date. */
export function payRecurring(id: ID, opts: { date?: ISODate; amount?: number; accountId?: ID } = {}) {
  const { db, update } = st()
  const rec = db.recurring.find((r) => r.id === id)
  if (!rec) return
  const accountId = opts.accountId ?? rec.accountId ?? defaultAccountId()
  if (accountId) {
    addTransaction({
      type: rec.type,
      amount: opts.amount ?? rec.amount,
      currency: rec.currency,
      date: opts.date ?? today(),
      categoryId: rec.categoryId,
      accountId,
      note: rec.title,
      recurringId: rec.id,
    })
  }
  update('recurring', id, { nextDate: nextOccurrence(rec.nextDate, rec.frequency) })
}

export function skipRecurring(id: ID) {
  const { db, update } = st()
  const rec = db.recurring.find((r) => r.id === id)
  if (rec) update('recurring', id, { nextDate: nextOccurrence(rec.nextDate, rec.frequency) })
}

// ---------------------------------------------------------------- goals

export function contribute(goalId: ID, amount: number, date: ISODate = today(), note?: string) {
  if (!amount) return
  st().add('contributions', { goalId, amount, date, note })
}

export function createGoal(input: {
  name: string
  target: number
  currency: Currency
  deadline?: ISODate
  icon?: string
  color?: ColorSlot
  link?: GoalLink
  note?: string
}): Goal {
  const count = st().db.goals.length
  return st().add('goals', {
    icon: 'target',
    color: ((count % 8) + 1) as ColorSlot,
    ...input,
  })
}

export function closeGoal(id: ID) {
  st().update('goals', id, { closedAt: Date.now() })
}

export function reopenGoal(id: ID) {
  st().update('goals', id, { closedAt: undefined })
}

export function deleteGoal(id: ID) {
  const { db, remove, update } = st()
  remove(
    'contributions',
    db.contributions.filter((c) => c.goalId === id).map((c) => c.id),
  )
  for (const w of db.wishes) if (w.goalId === id) update('wishes', w.id, { goalId: undefined })
  for (const t of db.trips) if (t.goalId === id) update('trips', t.id, { goalId: undefined })
  for (const d of db.carDues) if (d.goalId === id) update('carDues', d.id, { goalId: undefined })
  remove('goals', id)
}

/**
 * Spends the money of a goal: records the expense and closes the goal.
 * The saved amount is the default, but the real price can differ.
 */
export function spendGoal(id: ID, opts: { amount?: number; accountId?: ID; categoryId?: ID; date?: ISODate } = {}) {
  const { db } = st()
  const goal = db.goals.find((g) => g.id === id)
  if (!goal) return
  const accountId = opts.accountId ?? defaultAccountId()
  const amount = opts.amount ?? Math.max(0, goalSaved(db, id))
  if (accountId && amount > 0) {
    addTransaction({
      type: 'expense',
      amount,
      currency: goal.currency,
      date: opts.date ?? today(),
      categoryId: opts.categoryId,
      accountId,
      note: goal.name,
    })
  }
  closeGoal(id)
}

// ---------------------------------------------------------------- wishlist

export function buyWish(id: ID, opts: { price?: number; accountId?: ID; date?: ISODate; categoryId?: ID } = {}) {
  const { db, update } = st()
  const wish = db.wishes.find((w) => w.id === id)
  if (!wish) return
  const accountId = opts.accountId ?? defaultAccountId()
  if (accountId) {
    addTransaction({
      type: 'expense',
      amount: opts.price ?? wish.price,
      currency: wish.currency,
      date: opts.date ?? today(),
      categoryId: opts.categoryId ?? 'cat_shopping',
      accountId,
      note: wish.name,
      wishId: wish.id,
    })
  }
  update('wishes', id, { boughtAt: Date.now() })
  if (wish.goalId) closeGoal(wish.goalId)
}

export function deleteWish(id: ID) {
  st().remove('wishes', id)
}

// ---------------------------------------------------------------- car

export type CarLogInput = Omit<CarLog, 'id' | 'createdAt' | 'updatedAt' | 'transactionId'>

/** Adds a car log entry and, when it has a cost, the matching expense. */
export function addCarLog(input: CarLogInput, opts: { expense?: boolean; accountId?: ID } = {}): CarLog {
  const { db, add, update } = st()
  const vehicle = db.vehicles.find((v) => v.id === input.vehicleId)
  let transactionId: ID | undefined
  const accountId = opts.accountId ?? defaultAccountId()
  if ((opts.expense ?? true) && input.cost > 0 && accountId) {
    transactionId = addTransaction({
      type: 'expense',
      amount: input.cost,
      currency: input.currency,
      date: input.date,
      categoryId: 'cat_car',
      accountId,
      note: input.note,
      vehicleId: input.vehicleId,
    }).id
  }
  const log = add('carLogs', { ...input, transactionId })
  if (vehicle && input.odometer && input.odometer > (vehicle.odometer ?? 0)) {
    update('vehicles', vehicle.id, { odometer: input.odometer })
  }
  return log
}

export function deleteCarLog(id: ID, alsoExpense = true) {
  const { db, remove } = st()
  const log = db.carLogs.find((l) => l.id === id)
  if (log?.transactionId && alsoExpense) remove('transactions', log.transactionId)
  remove('carLogs', id)
}

const DUE_TO_LOG: Record<CarDue['kind'], CarLog['kind']> = {
  rca: 'insurance',
  casco: 'insurance',
  itp: 'inspection',
  rovinieta: 'tax',
  oil: 'oil',
  service: 'service',
  tires: 'tires',
  firstaid: 'other',
  extinguisher: 'other',
  licence: 'other',
  other: 'other',
}

/**
 * Marks a car deadline as done: logs it (with its expense when there is a
 * cost), then either schedules the next one or removes it.
 */
export function completeCarDue(
  id: ID,
  opts: { date?: ISODate; cost?: number; odometer?: number; note?: string; accountId?: ID } = {},
) {
  const { db, update, remove } = st()
  const due = db.carDues.find((d) => d.id === id)
  if (!due) return
  const date = opts.date ?? today()
  const cost = opts.cost ?? 0
  addCarLog(
    {
      vehicleId: due.vehicleId,
      kind: DUE_TO_LOG[due.kind],
      date,
      odometer: opts.odometer,
      cost,
      currency: due.currency ?? st().settings.baseCurrency,
      note: opts.note ?? due.title,
    },
    { accountId: opts.accountId },
  )
  if (due.goalId) closeGoal(due.goalId)
  if (due.everyMonths || due.everyKm) {
    update('carDues', id, {
      dueDate: due.everyMonths ? addMonths(date, due.everyMonths) : undefined,
      dueOdometer: due.everyKm && opts.odometer ? opts.odometer + due.everyKm : undefined,
      goalId: undefined,
    })
  } else {
    remove('carDues', id)
  }
}

export function deleteVehicle(id: ID) {
  const { db, remove, update } = st()
  remove(
    'carLogs',
    db.carLogs.filter((l) => l.vehicleId === id).map((l) => l.id),
  )
  remove(
    'carDues',
    db.carDues.filter((d) => d.vehicleId === id).map((d) => d.id),
  )
  for (const t of db.transactions) if (t.vehicleId === id) update('transactions', t.id, { vehicleId: undefined })
  remove('vehicles', id)
}

// ---------------------------------------------------------------- trips

export function deleteTrip(id: ID) {
  const { db, remove, update } = st()
  for (const t of db.transactions) if (t.tripId === id) update('transactions', t.id, { tripId: undefined })
  remove('trips', id)
}

// ---------------------------------------------------------------- tasks

/** Ticks a task. A repeating task moves to its next date instead of closing. */
export function toggleTask(id: ID) {
  const { db, update } = st()
  const task = db.tasks.find((t) => t.id === id)
  if (!task) return
  if (!task.done && task.repeat) {
    const base = task.due && task.due >= today() ? task.due : today()
    update('tasks', id, { due: nextOccurrence(base, task.repeat) })
    return
  }
  update('tasks', id, { done: !task.done, completedAt: task.done ? undefined : Date.now() })
}

// ---------------------------------------------------------------- accounts and categories

/** Accounts and categories that are in use are archived instead of deleted. */
export function removeAccount(id: ID): 'deleted' | 'archived' {
  const { db, remove, update } = st()
  const used = db.transactions.some((t) => t.accountId === id || t.toAccountId === id)
  if (used) {
    update('accounts', id, { archived: true })
    return 'archived'
  }
  remove('accounts', id)
  return 'deleted'
}

export function removeCategory(id: ID): 'deleted' | 'archived' {
  const { db, remove, update } = st()
  const used = db.transactions.some((t) => t.categoryId === id) || db.recurring.some((r) => r.categoryId === id)
  if (used) {
    update('categories', id, { archived: true })
    return 'archived'
  }
  remove('categories', id)
  return 'deleted'
}
