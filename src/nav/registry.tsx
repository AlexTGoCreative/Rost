import type { ComponentType } from 'react'
import { known, type Tab } from './nav'
import * as home from '@/features/home'
import * as money from '@/features/money'
import * as stats from '@/features/stats'
import * as plans from '@/features/plans'
import * as goals from '@/features/goals'
import * as car from '@/features/car'
import * as trips from '@/features/trips'
import * as notes from '@/features/notes'
import * as agenda from '@/features/agenda'
import * as quick from '@/features/quick'
import * as settings from '@/features/settings'

/**
 * Each feature folder exports `routes` (pushed screens) and `sheets` (bottom
 * sheets) by name. They are merged here; names must be unique across features.
 */
const features = [home, money, stats, plans, goals, car, trips, notes, agenda, quick, settings]

export const TABS: Record<Tab, ComponentType> = {
  home: home.HomeScreen,
  money: money.MoneyScreen,
  plans: plans.PlansScreen,
  agenda: agenda.AgendaScreen,
  notes: notes.NotesScreen,
}

export const ROUTES: Record<string, ComponentType<any>> = Object.assign({}, ...features.map((f) => f.routes))
export const SHEETS: Record<string, ComponentType<any>> = Object.assign({}, ...features.map((f) => f.sheets))

if (import.meta.env.DEV) {
  for (const kind of ['routes', 'sheets'] as const) {
    const seen = new Set<string>()
    for (const f of features) {
      for (const name of Object.keys(f[kind])) {
        if (seen.has(name)) console.error(`[nav] duplicate ${kind} name: ${name}`)
        seen.add(name)
      }
    }
  }
}

known.routes = (name) => name in ROUTES
known.sheets = (name) => name in SHEETS
