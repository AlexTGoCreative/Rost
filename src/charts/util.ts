import { useEffect, useRef, useState } from 'react'

/** Width of an element, tracked with a ResizeObserver. */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth)
    const ro = new ResizeObserver((entries) => {
      const next = Math.round(entries[0].contentRect.width)
      setW((prev) => (prev === next ? prev : next))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/** A round axis maximum and step for values in minor units, giving 2 to 4 ticks. */
export function niceScale(maxMinor: number): { max: number; step: number } {
  const max = Math.max(maxMinor, 100) / 100
  const rough = max / 3
  const pow = Math.pow(10, Math.floor(Math.log10(rough)))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow
  const top = Math.ceil(max / step) * step
  return { max: Math.round(top * 100), step: Math.round(step * 100) }
}

/** Axis tick label: full under 10,000, compact above (10K, 1,5M). */
export function tickLabel(minor: number, lang: 'ro' | 'en', compact: boolean): string {
  const v = minor / 100
  const nf = (n: number, d: number) =>
    new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', { maximumFractionDigits: d }).format(n)
  if (!compact) return nf(v, 0)
  if (v >= 1_000_000) return nf(v / 1_000_000, 1) + 'M'
  if (v >= 1000) return nf(v / 1000, 1) + 'K'
  return nf(v, 0)
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
