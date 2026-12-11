import type { Currency } from './types'

export interface CurrencyInfo {
  code: Currency
  /** Shown after the amount in Romanian style: "250 lei", "20 €". */
  symbol: string
  name: { ro: string; en: string }
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'RON', symbol: 'lei', name: { ro: 'Leu românesc', en: 'Romanian leu' } },
  { code: 'EUR', symbol: '€', name: { ro: 'Euro', en: 'Euro' } },
  { code: 'USD', symbol: '$', name: { ro: 'Dolar american', en: 'US dollar' } },
  { code: 'GBP', symbol: '£', name: { ro: 'Liră sterlină', en: 'Pound sterling' } },
  { code: 'CHF', symbol: 'CHF', name: { ro: 'Franc elvețian', en: 'Swiss franc' } },
  { code: 'HUF', symbol: 'Ft', name: { ro: 'Forint maghiar', en: 'Hungarian forint' } },
  { code: 'PLN', symbol: 'zł', name: { ro: 'Zlot polonez', en: 'Polish złoty' } },
  { code: 'CZK', symbol: 'Kč', name: { ro: 'Coroană cehă', en: 'Czech koruna' } },
  { code: 'TRY', symbol: '₺', name: { ro: 'Liră turcească', en: 'Turkish lira' } },
  { code: 'MDL', symbol: 'MDL', name: { ro: 'Leu moldovenesc', en: 'Moldovan leu' } },
]

/**
 * Rough rates in RON per unit, used only until the user refreshes or edits
 * them in Settings. They are a starting point, not a quote.
 */
export const FALLBACK_RON_RATES: Record<Currency, number> = {
  RON: 1,
  EUR: 5.35,
  USD: 4.93,
  GBP: 6.41,
  CHF: 5.74,
  HUF: 0.0146,
  PLN: 1.2,
  CZK: 0.219,
  TRY: 0.096,
  MDL: 0.29,
}

export function currencyInfo(code: Currency): CurrencyInfo {
  return CURRENCIES.find((c) => c.code === code) ?? { code, symbol: code, name: { ro: code, en: code } }
}

export function symbolOf(code: Currency): string {
  return currencyInfo(code).symbol
}

/** Converts minor units between currencies. `rates` are base units per unit. */
export function convert(amount: number, from: Currency, to: Currency, rates: Record<Currency, number>): number {
  if (from === to) return amount
  const rf = rates[from]
  const rt = rates[to]
  if (!rf || !rt) return amount
  return Math.round((amount * rf) / rt)
}

const locales = { ro: 'ro-RO', en: 'en-GB' } as const
type L = keyof typeof locales

const nf = new Map<string, Intl.NumberFormat>()
function numberFormat(lang: L, decimals: number): Intl.NumberFormat {
  const key = `${lang}:${decimals}`
  let f = nf.get(key)
  if (!f) {
    f = new Intl.NumberFormat(locales[lang], {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: 'always',
    })
    nf.set(key, f)
  }
  return f
}

export interface MoneyFormat {
  /** 'auto' drops ",00" on whole amounts. Default 'auto'. */
  decimals?: 'auto' | 'always' | 'never'
  /** Prefix positive amounts with "+". */
  sign?: boolean
  /** 12,4K style for tight spaces. */
  compact?: boolean
}

/** Formats the number part only: "1.250,50". */
export function formatAmount(amount: number, lang: L, opts: MoneyFormat = {}): string {
  const abs = Math.abs(amount) / 100
  let body: string
  if (opts.compact && abs >= 10_000) {
    body =
      abs >= 1_000_000
        ? numberFormat(lang, 1).format(abs / 1_000_000) + 'M'
        : numberFormat(lang, abs >= 100_000 ? 0 : 1).format(abs / 1000) + 'K'
  } else {
    const whole = Math.abs(amount) % 100 === 0
    const mode = opts.decimals ?? 'auto'
    const decimals = mode === 'never' ? 0 : mode === 'always' ? 2 : whole ? 0 : 2
    body = numberFormat(lang, decimals).format(abs)
  }
  const sign = amount < 0 ? '−' : opts.sign && amount > 0 ? '+' : ''
  return sign + body
}

/** "1.250,50 lei", "−20 €". The symbol always follows the number. */
export function formatMoney(amount: number, currency: Currency, lang: L, opts: MoneyFormat = {}): string {
  return `${formatAmount(amount, lang, opts)} ${symbolOf(currency)}`
}

/**
 * Parses what a person types into an amount field: "250", "250,5",
 * "1.250,50", "1,250.50", "1 250". Returns minor units, or null.
 */
export function parseAmount(input: string): number | null {
  let s = input.replace(/[\s ']/g, '')
  if (!s) return null
  s = s.replace(/[^\d.,-]/g, '')
  if (!/\d/.test(s)) return null
  const neg = s.startsWith('-')
  s = s.replace(/-/g, '')
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  const sepIndex = Math.max(lastComma, lastDot)
  let intPart = s
  let frac = ''
  if (sepIndex >= 0) {
    const after = s.slice(sepIndex + 1)
    const sepChar = s[sepIndex]
    const count = s.split(sepChar).length - 1
    const other = sepChar === ',' ? lastDot : lastComma
    // A separator is a decimal point when it appears once and is followed by
    // one or two digits, or when the other separator is also present.
    const isDecimal = (count === 1 && after.length <= 2) || (other >= 0 && count === 1 && after.length !== 3)
    if (isDecimal) {
      intPart = s.slice(0, sepIndex)
      frac = after
    }
  }
  intPart = intPart.replace(/[.,]/g, '')
  if (intPart === '' && frac === '') return null
  const value = Number(`${intPart || '0'}.${(frac + '00').slice(0, 2)}`)
  if (!Number.isFinite(value)) return null
  const minor = Math.round(value * 100)
  return neg ? -minor : minor
}

/** Minor units to an editable string in the user's locale: 125050 -> "1250,50". */
export function toInputValue(amount: number, lang: L): string {
  if (!amount) return ''
  const v = Math.abs(amount) / 100
  const s = amount % 100 === 0 ? String(v) : v.toFixed(2)
  return lang === 'ro' ? s.replace('.', ',') : s
}
