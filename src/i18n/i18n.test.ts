import { describe, expect, it } from 'vitest'
import { NAMESPACES } from './index'

// Romanian has three plural forms (one, few, other) and English two, so a
// `_few` key may exist in Romanian alone, as long as English has its `_other`.
const fewOnly = (key: string, other: string[]) => key.endsWith('_few') && other.includes(key.replace(/_few$/, '_other'))

describe('translations', () => {
  it.each(Object.entries(NAMESPACES))('%s has the same keys in both languages', (_ns, dict) => {
    const en = Object.keys(dict.en).sort()
    const ro = Object.keys(dict.ro).sort()
    expect(ro.filter((k) => !en.includes(k) && !fewOnly(k, en))).toEqual([])
    expect(en.filter((k) => !ro.includes(k))).toEqual([])
  })
  it.each(Object.entries(NAMESPACES))('%s gives Romanian all three plural forms', (_ns, dict) => {
    const ro = Object.keys(dict.ro)
    const missing = ro.filter((k) => k.endsWith('_other')).filter((k) => !ro.includes(k.replace(/_other$/, '_few')) || !ro.includes(k.replace(/_other$/, '_one')))
    expect(missing).toEqual([])
  })
  it.each(Object.entries(NAMESPACES))('%s has no empty strings', (_ns, dict) => {
    for (const lang of ['en', 'ro'] as const) {
      expect(Object.entries(dict[lang]).filter(([, v]) => !v.trim())).toEqual([])
    }
  })
})
