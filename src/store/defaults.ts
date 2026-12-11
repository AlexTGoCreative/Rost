import { FALLBACK_RON_RATES } from '@/lib/money'
import type { Category, CategoryKind, ColorSlot, Database, Settings } from '@/lib/types'

interface Seed {
  key: string
  kind: CategoryKind
  icon: string
  color: ColorSlot
}

/** Built-in categories. Names come from the translations (cat.<key>). */
export const CATEGORY_SEEDS: Seed[] = [
  { key: 'groceries', kind: 'expense', icon: 'basket', color: 3 },
  { key: 'restaurants', kind: 'expense', icon: 'utensils', color: 2 },
  { key: 'transport', kind: 'expense', icon: 'bus', color: 1 },
  { key: 'car', kind: 'expense', icon: 'car', color: 7 },
  { key: 'home', kind: 'expense', icon: 'home', color: 4 },
  { key: 'utilities', kind: 'expense', icon: 'zap', color: 6 },
  { key: 'health', kind: 'expense', icon: 'heart', color: 8 },
  { key: 'shopping', kind: 'expense', icon: 'bag', color: 5 },
  { key: 'fun', kind: 'expense', icon: 'film', color: 7 },
  { key: 'subscriptions', kind: 'expense', icon: 'repeat', color: 1 },
  { key: 'travel', kind: 'expense', icon: 'plane', color: 3 },
  { key: 'education', kind: 'expense', icon: 'book', color: 4 },
  { key: 'gifts', kind: 'expense', icon: 'gift', color: 5 },
  { key: 'care', kind: 'expense', icon: 'sparkles', color: 2 },
  { key: 'other', kind: 'expense', icon: 'dots', color: 6 },
  { key: 'salary', kind: 'income', icon: 'briefcase', color: 6 },
  { key: 'extra', kind: 'income', icon: 'laptop', color: 1 },
  { key: 'gift_in', kind: 'income', icon: 'gift', color: 5 },
  { key: 'other_in', kind: 'income', icon: 'dots', color: 3 },
]

export function seedCategories(now = Date.now()): Category[] {
  return CATEGORY_SEEDS.map((s, i) => ({
    id: `cat_${s.key}`,
    key: s.key,
    kind: s.kind,
    icon: s.icon,
    color: s.color,
    order: i,
    createdAt: now,
    updatedAt: now,
  }))
}

export function emptyDatabase(): Database {
  return {
    accounts: [],
    categories: seedCategories(),
    transactions: [],
    recurring: [],
    goals: [],
    contributions: [],
    wishes: [],
    vehicles: [],
    carLogs: [],
    carDues: [],
    trips: [],
    notes: [],
    tasks: [],
    events: [],
  }
}

export function defaultSettings(): Settings {
  const lang = typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ro') ? 'ro' : 'en'
  return {
    lang,
    theme: 'system',
    baseCurrency: 'RON',
    currencies: ['RON', 'EUR', 'USD'],
    rates: { ...FALLBACK_RON_RATES },
    monthStartDay: 1,
    monthlyBudget: 0,
    weekStartsMonday: true,
    lockEnabled: false,
    lockAfterMinutes: 1,
    hideAmounts: false,
    notifications: false,
    haptics: true,
    onboarded: false,
    learned: {},
  }
}

/** Re-expresses rates against a new base currency. */
export function rebaseRates(rates: Record<string, number>, newBase: string): Record<string, number> {
  const pivot = rates[newBase]
  if (!pivot) return rates
  const out: Record<string, number> = {}
  for (const [code, value] of Object.entries(rates)) out[code] = value / pivot
  out[newBase] = 1
  return out
}
