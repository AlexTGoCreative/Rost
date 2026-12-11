import { convert } from '@/lib/money'
import { fold, type Parsed } from '@/lib/quick'
import type { CarLogKind, CollectionName, ID } from '@/lib/types'
import { addCarLog, addTransaction, contribute, createGoal, defaultAccountId } from '@/store/actions'
import { tripStatus } from '@/store/finance'
import { newId, useStore } from '@/store/store'

export interface Committed {
  /** What to say in the toast. */
  label: string
  /** Removes everything this entry created. */
  undo: () => void
}

const CAR_KINDS: [RegExp, CarLogKind][] = [
  [/benzin|motorin|carburant|combustibil|fuel|petrol|diesel|plin|omv|petrom|rompetrol|lukoil|\bmol\b/, 'fuel'],
  [/ulei|oil/, 'oil'],
  [/anvelope|cauciuc|tires|tyres|vulcaniz/, 'tires'],
  [/rca|casco|asigurare|insurance/, 'insurance'],
  [/itp|inspect/, 'inspection'],
  [/rovinieta|taxa|impozit|tax/, 'tax'],
  [/spalat|wash/, 'wash'],
  [/repar|placut|brake|frana|baterie/, 'repair'],
  [/revizie|service/, 'service'],
]

export function carKind(text: string): CarLogKind {
  const f = fold(text)
  return CAR_KINDS.find(([re]) => re.test(f))?.[1] ?? 'other'
}

/** The single vehicle a car expense should be logged against, if that is unambiguous. */
export function carFor(p: Parsed): ID | undefined {
  const { vehicles } = useStore.getState().db
  return p.car && vehicles.length === 1 ? vehicles[0].id : undefined
}

/** The trip in progress on the entry's date, for expenses. */
export function tripFor(p: Parsed) {
  if (p.intent !== 'expense' || !p.date) return undefined
  return useStore.getState().db.trips.find((t) => tripStatus(t, p.date) === 'ongoing')
}

/**
 * Saves a parsed quick entry. `useGoal` says whether a matched goal should
 * receive the money (true) or a new goal should be created (false).
 */
export function commit(p: Parsed, labels: { shoppingList: string; noTitle: string }, useGoal: boolean): Committed | null {
  const st = useStore.getState()
  const { db, settings } = st
  const made: [CollectionName, ID][] = []
  const undoAll = () => {
    const s = useStore.getState()
    for (const [name, id] of made.reverse()) s.remove(name, id)
  }
  const title = p.title || labels.noTitle

  switch (p.intent) {
    case 'expense':
    case 'income': {
      const accountId = defaultAccountId()
      if (!p.amount || !accountId) return null
      const currency = p.currency ?? settings.baseCurrency
      const vehicleId = p.intent === 'expense' ? carFor(p) : undefined
      if (vehicleId) {
        const log = addCarLog({
          vehicleId,
          kind: carKind(p.raw),
          date: p.date!,
          odometer: p.odometer,
          cost: p.amount,
          currency,
          note: p.title || undefined,
        })
        made.push(['carLogs', log.id])
        if (log.transactionId) made.push(['transactions', log.transactionId])
      } else {
        const tx = addTransaction({
          type: p.intent,
          amount: p.amount,
          currency,
          date: p.date!,
          categoryId: p.categoryId ?? (p.intent === 'expense' ? 'cat_other' : 'cat_other_in'),
          accountId,
          note: p.title || undefined,
          tripId: tripFor(p)?.id,
        })
        made.push(['transactions', tx.id])
      }
      return { label: title, undo: undoAll }
    }
    case 'goal': {
      if (!p.amount) return null
      const currency = p.currency ?? settings.baseCurrency
      const goal = useGoal ? db.goals.find((g) => g.id === p.goalId) : undefined
      if (goal) {
        const before = new Set(db.contributions.map((c) => c.id))
        contribute(goal.id, convert(p.amount, currency, goal.currency, settings.rates))
        for (const c of useStore.getState().db.contributions) if (!before.has(c.id)) made.push(['contributions', c.id])
        return { label: goal.name, undo: undoAll }
      }
      const created = createGoal({ name: title, target: p.amount, currency, deadline: p.date, icon: p.car ? 'car' : 'target' })
      made.push(['goals', created.id])
      return { label: title, undo: undoAll }
    }
    case 'wish': {
      const w = st.add('wishes', {
        name: title,
        price: p.amount ?? 0,
        currency: p.currency ?? settings.baseCurrency,
        priority: 2,
        targetDate: p.date,
      })
      made.push(['wishes', w.id])
      return { label: title, undo: undoAll }
    }
    case 'task': {
      const t = st.add('tasks', { title, done: false, due: p.date, time: p.time, remind: Boolean(p.remind && p.date) })
      made.push(['tasks', t.id])
      return { label: title, undo: undoAll }
    }
    case 'event': {
      const e = st.add('events', { title, date: p.date ?? '', time: p.time, remindMinutes: p.time ? 30 : undefined })
      made.push(['events', e.id])
      return { label: title, undo: undoAll }
    }
    case 'note': {
      const n = st.add('notes', { kind: 'note', title: '', body: p.title || p.raw, items: [] })
      made.push(['notes', n.id])
      return { label: p.title || p.raw, undo: undoAll }
    }
    case 'list': {
      const items = (p.items ?? []).map((text) => ({ id: newId(), text, done: false }))
      if (!items.length) return null
      const existing = db.notes.find((n) => n.kind === 'list' && fold(n.title) === fold(labels.shoppingList))
      if (existing) {
        const before = existing.items
        st.update('notes', existing.id, { items: [...before, ...items] })
        return {
          label: labels.shoppingList,
          undo: () => {
            const ids = new Set(items.map((i) => i.id))
            const cur = useStore.getState().db.notes.find((n) => n.id === existing.id)
            if (cur) useStore.getState().update('notes', existing.id, { items: cur.items.filter((i) => !ids.has(i.id)) })
          },
        }
      }
      const n = st.add('notes', { kind: 'list', title: labels.shoppingList, body: '', items, pinned: true })
      made.push(['notes', n.id])
      return { label: labels.shoppingList, undo: undoAll }
    }
  }
}
