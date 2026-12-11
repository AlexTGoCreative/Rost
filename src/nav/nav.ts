import { create } from 'zustand'

export type Tab = 'home' | 'money' | 'plans' | 'agenda' | 'notes'

export interface Route {
  key: string
  name: string
  params: Record<string, unknown>
}

export interface SheetEntry {
  key: string
  name: string
  props: Record<string, unknown>
}

interface NavState {
  tab: Tab
  /** Screens pushed on top of the current tab. */
  stack: Route[]
  sheets: SheetEntry[]
  setTab: (tab: Tab) => void
  push: (name: string, params?: Record<string, unknown>) => void
  pop: () => void
  popToRoot: () => void
  openSheet: (name: string, props?: Record<string, unknown>) => void
  closeSheet: (key?: string) => void
}

let seq = 0
const nextKey = (name: string) => `${name}:${++seq}`

export const useNav = create<NavState>((set) => ({
  tab: 'home',
  stack: [],
  sheets: [],
  setTab: (tab) => set((s) => (s.tab === tab && s.stack.length === 0 ? s : { tab, stack: [] })),
  push: (name, params = {}) => set((s) => ({ stack: [...s.stack, { key: nextKey(name), name, params }] })),
  pop: () => set((s) => ({ stack: s.stack.slice(0, -1) })),
  popToRoot: () => set({ stack: [] }),
  openSheet: (name, props = {}) => set((s) => ({ sheets: [...s.sheets, { key: nextKey(name), name, props }] })),
  closeSheet: (key) =>
    set((s) => ({ sheets: key ? s.sheets.filter((x) => x.key !== key) : s.sheets.slice(0, -1) })),
}))

/**
 * Set by the registry once the features are loaded, so a name nobody
 * registered is ignored instead of leaving an empty layer over the app.
 * (The registry imports the features, which import this file: hence the hook.)
 */
export const known: { routes?: (name: string) => boolean; sheets?: (name: string) => boolean } = {}

/** Imperative helpers, usable anywhere. */
export const nav = {
  setTab: (tab: Tab) => useNav.getState().setTab(tab),
  push: (name: string, params?: Record<string, unknown>) => {
    if (known.routes && !known.routes(name)) return console.warn(`[rost] no screen named "${name}"`)
    useNav.getState().push(name, params)
  },
  pop: () => useNav.getState().pop(),
  popToRoot: () => useNav.getState().popToRoot(),
  openSheet: (name: string, props?: Record<string, unknown>) => {
    if (known.sheets && !known.sheets(name)) return console.warn(`[rost] no sheet named "${name}"`)
    useNav.getState().openSheet(name, props)
  },
  closeSheet: (key?: string) => useNav.getState().closeSheet(key),
  /** Closes every sheet and pushed screen. */
  reset: () => useNav.setState({ sheets: [], stack: [] }),
}

/** Props every sheet component receives in addition to its own. */
export interface SheetProps {
  onClose: () => void
}
