import { useStore } from '@/store/store'
import type { Lang } from '@/lib/types'
import { common } from './dict/common'
import { money } from './dict/money'
import { plans } from './dict/plans'
import { car } from './dict/car'
import { trips } from './dict/trips'
import { notes } from './dict/notes'
import { agenda } from './dict/agenda'
import { home } from './dict/home'
import { quick } from './dict/quick'
import { settings } from './dict/settings'
import { setup } from './dict/setup'
import { notify } from './dict/notify'
import { stats } from './dict/stats'

/**
 * Translations live in one file per area (src/i18n/dict/<area>.ts), each
 * exporting { en: {...}, ro: {...} } with the same keys. Use them as
 * t('<area>.<key>'). Counted strings have _one / _few / _other variants and
 * are read with tn('<area>.<key>', n).
 */
export type Dict = { en: Record<string, string>; ro: Record<string, string> }

export const NAMESPACES: Record<string, Dict> = {
  common,
  money,
  plans,
  car,
  trips,
  notes,
  agenda,
  home,
  quick,
  settings,
  setup,
  notify,
  stats,
}

const flat: Record<Lang, Record<string, string>> = { en: {}, ro: {} }
for (const [ns, dict] of Object.entries(NAMESPACES)) {
  for (const lang of ['en', 'ro'] as const) {
    for (const [k, v] of Object.entries(dict[lang])) flat[lang][`${ns}.${k}`] = v
  }
}

const plural: Record<Lang, Intl.PluralRules> = {
  en: new Intl.PluralRules('en'),
  ro: new Intl.PluralRules('ro'),
}

export type Vars = Record<string, string | number>

function fill(s: string, vars?: Vars): string {
  if (!vars) return s
  return s.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`))
}

export function translate(lang: Lang, key: string, vars?: Vars): string {
  const s = flat[lang][key] ?? flat.en[key]
  if (s === undefined) {
    if (import.meta.env?.DEV) console.warn(`[i18n] missing key: ${key}`)
    return key
  }
  return fill(s, vars)
}

export function translateCount(lang: Lang, key: string, n: number, vars?: Vars): string {
  const form = plural[lang].select(n)
  const table = flat[lang]
  const s = table[`${key}_${form}`] ?? table[`${key}_other`] ?? flat.en[`${key}_other`]
  if (s === undefined) return translate(lang, key, { n, ...vars })
  return fill(s, { n, ...vars })
}

export interface T {
  (key: string, vars?: Vars): string
  /** Counted string: picks the _one / _few / _other form for n. */
  n: (key: string, n: number, vars?: Vars) => string
  lang: Lang
}

const cache = new Map<Lang, T>()
export function getT(lang: Lang): T {
  let t = cache.get(lang)
  if (!t) {
    const fn = ((key: string, vars?: Vars) => translate(lang, key, vars)) as T
    fn.n = (key, n, vars) => translateCount(lang, key, n, vars)
    fn.lang = lang
    cache.set(lang, (t = fn))
  }
  return t
}

/** Translation function for the current language. Re-renders when it changes. */
export function useT(): T {
  const lang = useStore((s) => s.settings.lang)
  return getT(lang)
}

/** For code outside React. */
export function currentT(): T {
  return getT(useStore.getState().settings.lang)
}
