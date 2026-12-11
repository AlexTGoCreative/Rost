import type { Currency } from './types'

/**
 * Fetches the European Central Bank reference rates (through the free
 * Frankfurter API) and expresses them against the base currency: how many
 * units of the base one unit of each currency is worth.
 *
 * This is the only network request the app makes, and only when the user
 * taps "Update rates". It sends nothing but the request itself.
 */
export async function fetchRates(base: Currency, wanted: Currency[]): Promise<Record<Currency, number>> {
  const res = await fetch('https://api.frankfurter.dev/v1/latest?base=EUR', { cache: 'no-store' })
  if (!res.ok) throw new Error(`rates: ${res.status}`)
  const json = (await res.json()) as { rates: Record<string, number> }
  const perEur: Record<string, number> = { ...json.rates, EUR: 1 }
  const baseRate = perEur[base]
  if (!baseRate) throw new Error('rates: base currency not published')
  const out: Record<Currency, number> = {}
  for (const code of wanted) {
    const r = perEur[code]
    // 1 EUR = baseRate BASE and 1 EUR = r CODE, so 1 CODE = baseRate / r BASE.
    if (r) out[code] = baseRate / r
  }
  out[base] = 1
  return out
}
