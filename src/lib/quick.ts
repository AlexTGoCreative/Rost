/**
 * Quick entry: turns one line of Romanian or English into a structured
 * entry. It runs on the device, with rules, so it works offline and never
 * sends what you type anywhere.
 *
 *   "Am cheltuit 250 lei pe mâncare azi"        expense, 250 RON, Groceries, today
 *   "Set aside 500 RON for an oil change on January 15"   goal, 500 RON, 15 Jan
 *   "Dentist mâine la 15:00"                    event, tomorrow 15:00
 *   "Remind me to pay rent on Friday"           task, Friday, with reminder
 */
import { addDays, addMonths, fromISO, toISO } from './dates'
import type { Currency, ID, ISODate } from './types'

export type Intent = 'expense' | 'income' | 'goal' | 'wish' | 'task' | 'event' | 'note' | 'list'

export interface QuickContext {
  today: ISODate
  baseCurrency: Currency
  categories: { id: ID; key?: string; name?: string; kind: 'expense' | 'income' }[]
  goals: { id: ID; name: string }[]
  learned: Record<string, ID>
}

export interface Parsed {
  intent: Intent
  /** The text left after dates, amounts and keywords are taken out. */
  title: string
  /** The original text, for notes. */
  raw: string
  amount?: number
  currency?: Currency
  date?: ISODate
  time?: string
  categoryId?: ID
  /** An existing goal whose name matches. */
  goalId?: ID
  /** List intent: the individual items. */
  items?: string[]
  /** The text mentions the car (fuel, service, RCA and so on). */
  car?: boolean
  odometer?: number
  remind?: boolean
}

// ---------------------------------------------------------------- text helpers

const FILL = '\u0001'

/** Lower-case and strip diacritics, keeping the string the same length. */
export function fold(s: string): string {
  let out = ''
  for (const ch of s) {
    const base = ch.normalize('NFD')[0] ?? ch
    const lower = base.toLowerCase()
    // Keep one output unit per input unit so indexes line up.
    out += lower.length === ch.length ? lower : ch.length === 1 ? (lower[0] ?? ch) : ch
  }
  return out
}

class Scanner {
  readonly src: string
  work: string
  constructor(src: string) {
    this.src = src
    this.work = fold(src)
  }
  /**
   * Finds the first match and blanks it out. If the pattern starts with a
   * capture group used as a left boundary, pass `lead` = its group number so
   * that part is not consumed. (Lookbehind is avoided: older iOS lacks it.)
   */
  take(re: RegExp, lead = 0): RegExpExecArray | null {
    const m = re.exec(this.work)
    if (!m) return null
    const skip = lead ? (m[lead]?.length ?? 0) : 0
    const start = m.index + skip
    const end = m.index + m[0].length
    this.work = this.work.slice(0, start) + FILL.repeat(end - start) + this.work.slice(end)
    return m
  }
  has(re: RegExp): boolean {
    return re.test(this.work)
  }
  /** What is left of the original text. */
  rest(): string {
    let out = ''
    for (let i = 0; i < this.src.length; i++) out += this.work[i] === FILL ? ' ' : this.src[i]
    return out
  }
}

const EDGE_WORDS = new Set([
  // ro
  'pe', 'pentru', 'la', 'in', 'din', 'de', 'cu', 'sa', 'ca', 'un', 'o', 'si', 'pana', 'data',
  // en
  'on', 'for', 'at', 'to', 'of', 'a', 'an', 'the', 'with', 'that', 'and', 'by', 'from', 'my', 'some',
])
const TRAIL_KEEP = new Set(['o', 'a', 'my', 'some', 'un'])

function tidy(s: string): string {
  let words = s
    .replace(/[\s ]+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
    .split(' ')
    .filter(Boolean)
  const bare = (w: string) => fold(w).replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
  while (words.length > 1 && (EDGE_WORDS.has(bare(words[0])) || bare(words[0]) === '')) words = words.slice(1)
  while (words.length > 1) {
    const last = bare(words[words.length - 1])
    if (last === '' || (EDGE_WORDS.has(last) && !TRAIL_KEEP.has(last))) words = words.slice(0, -1)
    else break
  }
  let out = words.join(' ').replace(/^[\s,.;:!?-]+|[\s,;:-]+$/g, '')
  if (out) out = out.charAt(0).toUpperCase() + out.slice(1)
  return out
}

// ---------------------------------------------------------------- currencies

const CURRENCY_WORDS: Record<string, Currency> = {
  ron: 'RON', lei: 'RON', leu: 'RON',
  eur: 'EUR', euro: 'EUR', euros: 'EUR', '€': 'EUR',
  usd: 'USD', dolari: 'USD', dolar: 'USD', dollars: 'USD', dollar: 'USD', '$': 'USD',
  gbp: 'GBP', lire: 'GBP', pounds: 'GBP', pound: 'GBP', '£': 'GBP',
  chf: 'CHF', franci: 'CHF',
  huf: 'HUF', forinti: 'HUF', forint: 'HUF',
  pln: 'PLN', zloti: 'PLN',
  czk: 'CZK',
  mdl: 'MDL',
}
const CUR = Object.keys(CURRENCY_WORDS)
  .sort((a, b) => b.length - a.length)
  .map((w) => w.replace(/[$]/g, '\\$'))
  .join('|')
const NUM = '\\d{1,3}(?:[ .,]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?'

function toMinor(num: string, thousands?: string): number | undefined {
  let s = num.replace(/\s/g, '')
  const lastSep = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
  if (lastSep >= 0) {
    const after = s.slice(lastSep + 1)
    const seps = (s.match(/[.,]/g) ?? []).length
    if (after.length === 3 && (seps > 1 || s.slice(0, lastSep).length <= 3)) {
      s = s.replace(/[.,]/g, '') // 1.250 or 1,250,000: thousands
    } else {
      s = s.slice(0, lastSep).replace(/[.,]/g, '') + '.' + after
    }
  }
  const v = Number(s)
  if (!Number.isFinite(v)) return undefined
  return Math.round(v * (thousands ? 1000 : 1) * 100)
}

// ---------------------------------------------------------------- dates

const MONTHS: Record<string, number> = {}
;[
  ['ianuarie', 'ian', 'january', 'jan'],
  ['februarie', 'feb', 'february'],
  ['martie', 'mar', 'march'],
  ['aprilie', 'apr', 'april'],
  ['mai', 'may'],
  ['iunie', 'iun', 'june', 'jun'],
  ['iulie', 'iul', 'july', 'jul'],
  ['august', 'aug'],
  ['septembrie', 'sept', 'sep', 'september'],
  ['octombrie', 'oct', 'october'],
  ['noiembrie', 'noi', 'november', 'nov'],
  ['decembrie', 'dec', 'december'],
].forEach((names, i) => names.forEach((n) => (MONTHS[n] = i)))
const MONTH_RE = Object.keys(MONTHS)
  .sort((a, b) => b.length - a.length)
  .join('|')

const WEEKDAYS: Record<string, number> = {
  duminica: 0, luni: 1, marti: 2, miercuri: 3, joi: 4, vineri: 5, sambata: 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
}
const WEEKDAY_RE = Object.keys(WEEKDAYS).join('|')

const PREP = '(?:pana\\s+(?:pe|la|in)|pe\\s+data\\s+de|pe|in|la|din|de|on|until|by|due|before)'
const B = '(^|[^a-z0-9])' // left boundary, group 1
const E = '(?![a-z0-9])' // right boundary

interface DateHit {
  kind: 'exact' | 'dm' | 'weekday' | 'day'
  iso?: ISODate
  day?: number
  month?: number
  year?: number
  weekday?: number
  next?: boolean
}

function findDate(sc: Scanner, todayISO: ISODate): DateHit | null {
  let m: RegExpExecArray | null

  // Relative words.
  const rel: [RegExp, number][] = [
    [new RegExp(`${B}(?:day after tomorrow|poimaine)${E}`), 2],
    [new RegExp(`${B}(?:alaltaieri|day before yesterday)${E}`), -2],
    [new RegExp(`${B}(?:azi|astazi|today|tonight|diseara|asta seara|acum|now)${E}`), 0],
    [new RegExp(`${B}(?:ieri|yesterday|aseara|last night)${E}`), -1],
    [new RegExp(`${B}(?:maine|tomorrow)${E}`), 1],
  ]
  for (const [re, n] of rel) {
    if (sc.take(re, 1)) return { kind: 'exact', iso: addDays(todayISO, n) }
  }

  // "in 3 zile", "peste 2 saptamani", "in 3 days".
  m = sc.take(
    new RegExp(`${B}(?:in|peste)\\s+(\\d{1,3}|o|un|a|an)\\s+(zile|zi|saptamani|saptamana|luni|luna|days?|weeks?|months?)${E}`),
    1,
  )
  if (m) {
    const n = /^\d+$/.test(m[2]) ? Number(m[2]) : 1
    const unit = m[3]
    if (/^(zi|zile|day)/.test(unit)) return { kind: 'exact', iso: addDays(todayISO, n) }
    if (/^(sapt|week)/.test(unit)) return { kind: 'exact', iso: addDays(todayISO, n * 7) }
    return { kind: 'exact', iso: addMonths(todayISO, n) }
  }
  if (sc.take(new RegExp(`${B}(?:saptamana viitoare|next week)${E}`), 1)) return { kind: 'exact', iso: addDays(todayISO, 7) }
  if (sc.take(new RegExp(`${B}(?:luna viitoare|next month)${E}`), 1)) return { kind: 'exact', iso: addMonths(todayISO, 1) }
  if (sc.take(new RegExp(`${B}(?:anul viitor|next year)${E}`), 1)) return { kind: 'exact', iso: addMonths(todayISO, 12) }

  // 2027-01-15
  m = sc.take(new RegExp(`${B}(?:${PREP}\\s+)?(\\d{4})-(\\d{1,2})-(\\d{1,2})${E}`), 1)
  if (m) return { kind: 'dm', year: +m[2], month: +m[3] - 1, day: +m[4] }

  // "15 ianuarie 2027", "15 jan", "pe 1 mai"
  m = sc.take(
    new RegExp(`${B}(?:${PREP}\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_RE})\\.?${E}(?:,?\\s+(\\d{4})${E})?`),
    1,
  )
  if (m) return { kind: 'dm', day: +m[2], month: MONTHS[m[3]], year: m[4] ? +m[4] : undefined }

  // "January 15", "jan 15th, 2027"
  m = sc.take(
    new RegExp(`${B}(?:${PREP}\\s+)?(${MONTH_RE})\\.?\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?${E}(?!\\s*(?:${CUR}))(?:,?\\s+(\\d{4})${E})?`),
    1,
  )
  if (m) return { kind: 'dm', day: +m[3], month: MONTHS[m[2]], year: m[4] ? +m[4] : undefined }

  // 15/01, 15/01/2027, 15.01.2027; and "pe 15.01" (a bare 15.01 could be an amount).
  m =
    sc.take(new RegExp(`${B}(?:${PREP}\\s+)?(\\d{1,2})[./](\\d{1,2})[./](\\d{4}|\\d{2})${E}`), 1) ??
    sc.take(new RegExp(`${B}(?:${PREP}\\s+)?(\\d{1,2})/(\\d{1,2})${E}`), 1) ??
    sc.take(new RegExp(`${B}${PREP}\\s+(\\d{1,2})\\.(\\d{1,2})${E}(?!\\s*(?:${CUR}))`), 1)
  if (m && +m[3] >= 1 && +m[3] <= 12 && +m[2] >= 1 && +m[2] <= 31) {
    const y = m[4] ? (m[4].length === 2 ? 2000 + +m[4] : +m[4]) : undefined
    return { kind: 'dm', day: +m[2], month: +m[3] - 1, year: y }
  }

  // Weekdays: "vineri", "next friday", "vinerea viitoare".
  m = sc.take(new RegExp(`${B}(?:${PREP}\\s+)?(next\\s+)?(${WEEKDAY_RE})(\\s+viitoare)?${E}`), 1)
  if (m) return { kind: 'weekday', weekday: WEEKDAYS[m[3]], next: Boolean(m[2] || m[4]) }

  // "pe 15", "on the 15th"
  m = sc.take(new RegExp(`${B}(?:pe\\s+data\\s+de|pe|on\\s+the|on|until\\s+the|by\\s+the|pana\\s+pe)\\s+(\\d{1,2})(?:st|nd|rd|th)?${E}(?![.,:/]\\d)(?!\\s*(?:k${E}|mii|de\\s|${CUR}))`), 1)
  if (m && +m[2] >= 1 && +m[2] <= 31) return { kind: 'day', day: +m[2] }

  return null
}

function resolveDate(hit: DateHit, todayISO: ISODate, past: boolean): ISODate {
  if (hit.kind === 'exact') return hit.iso!
  const ref = fromISO(todayISO)
  if (hit.kind === 'weekday') {
    const cur = ref.getDay()
    if (past && !hit.next) {
      const back = (cur - hit.weekday! + 7) % 7
      return addDays(todayISO, -back)
    }
    let fwd = (hit.weekday! - cur + 7) % 7
    if (hit.next && fwd === 0) fwd = 7
    return addDays(todayISO, fwd)
  }
  const clamp = (y: number, m: number, d: number) => {
    const last = new Date(y, m + 1, 0).getDate()
    return toISO(new Date(y, m, Math.min(d, last)))
  }
  if (hit.kind === 'day') {
    const here = clamp(ref.getFullYear(), ref.getMonth(), hit.day!)
    if (past) return here <= todayISO ? here : clamp(ref.getFullYear(), ref.getMonth() - 1, hit.day!)
    return here >= todayISO ? here : clamp(ref.getFullYear(), ref.getMonth() + 1, hit.day!)
  }
  if (hit.year) return clamp(hit.year, hit.month!, hit.day!)
  const thisYear = clamp(ref.getFullYear(), hit.month!, hit.day!)
  if (past) {
    // A date without a year, for something already spent: the latest one that
    // is not in the future (a week of tolerance for entries made ahead).
    return thisYear <= addDays(todayISO, 7) ? thisYear : clamp(ref.getFullYear() - 1, hit.month!, hit.day!)
  }
  return thisYear >= todayISO ? thisYear : clamp(ref.getFullYear() + 1, hit.month!, hit.day!)
}

// ---------------------------------------------------------------- time

function hhmm(h: number, m: number, ampm?: string): string | undefined {
  if (ampm === 'pm' && h < 12) h += 12
  if (ampm === 'am' && h === 12) h = 0
  if (h > 23 || m > 59) return undefined
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function findClockTime(sc: Scanner): string | undefined {
  let m = sc.take(new RegExp(`${B}(?:(?:la\\s+ora|la|at|ora|@)\\s*)?(\\d{1,2}):(\\d{2})(?:\\s?(am|pm))?${E}`), 1)
  if (m) return hhmm(+m[2], +m[3], m[4])
  m = sc.take(new RegExp(`${B}(?:la\\s+ora|la|at|ora)\\s+(\\d{1,2})\\.(\\d{2})${E}(?!\\s*(?:${CUR}))`), 1)
  if (m) return hhmm(+m[2], +m[3])
  m = sc.take(new RegExp(`${B}(?:(?:at|la)\\s+)?(\\d{1,2})\\s?(am|pm)${E}`), 1)
  if (m) return hhmm(+m[2], 0, m[3])
  return undefined
}

function findBareHour(sc: Scanner): string | undefined {
  const m = sc.take(new RegExp(`${B}(?:la\\s+ora|la|at|ora)\\s+(\\d{1,2})${E}(?![.,:/]\\d)(?!\\s*(?:km|${CUR}))`), 1)
  if (m) return hhmm(+m[2], 0)
  return undefined
}

// ---------------------------------------------------------------- intents

interface Keyword {
  intent: Intent
  re: RegExp
  /** Keep the words in the title ("salariu" is both the signal and the name). */
  keep?: boolean
  remind?: boolean
}

const kw = (intent: Intent, words: string, extra: Partial<Keyword> = {}): Keyword => ({
  intent,
  re: new RegExp(`${B}(?:${words})${E}`),
  ...extra,
})

/** Checked in order; the first hit decides. */
const KEYWORDS: Keyword[] = [
  { intent: 'note', re: /^(\s*)(?:nota|notita|note|idee|idea|memo)\s*[:\-–]\s*/ },
  { intent: 'note', re: /^(\s*)(?:noteaza(?:\s+ca)?|notez(?:\s+ca)?|write down(?:\s+that)?|jot down)\s+/ },
  { intent: 'list', re: /^(\s*)(?:lista de cumparaturi|shopping list|de cumparat|cumparaturi|to buy)\s*[:\-–]?\s*/ },
  { intent: 'list', re: /^(\s*)(?:cumpara|ia|buy|get)\s+(?=\D*$)/ },
  kw('goal', 'pune(?:-| )?mi deoparte|pune deoparte|pun deoparte|am pus deoparte|puse deoparte|economiseste|economisesc|strange|strang|set aside|put aside|put away|save up|saving up|save|saving'),
  kw('wish', 'lista de dorinte|wishlist|wish list|imi doresc|mi-as dori|as vrea|vreau sa(?: -?mi)? cumpar|vreau sa(?: -?mi)? iau|vreau|i want to buy|i want|i wish for|want to buy'),
  kw('income', 'am primit|am incasat|incasat|primit|i received|received|got paid|i got|i earned|earned|venit'),
  kw('income', 'salariul|salariu|leafa|salary|paycheck|bonus|dividende|dividends', { keep: true }),
  kw('expense', 'am cheltuit|cheltuit|am platit|platit|am dat|am cumparat|cumparat|mi-am luat|am luat|i spent|spent|i paid|paid|i bought|bought'),
  kw('task', 'aminteste(?:-| )mi(?:\\s+(?:sa|ca|de))?|adu(?:-| )mi aminte(?:\\s+(?:sa|ca|de))?|remind me(?:\\s+(?:to|that|about))?|reminder(?:\\s+to)?|memento', { remind: true }),
  kw('task', 'todo|to-do|to do|de facut|task|trebuie sa|sa nu uit(?:\\s+(?:sa|de))?|nu uita(?:\\s+(?:sa|de))?|don\'?t forget(?:\\s+to)?|i need to|i have to|need to|have to'),
  kw('event', 'intalnire|programare|sedinta|meeting|appointment|eveniment|event', { keep: true }),
]

// ---------------------------------------------------------------- categories

const CATEGORY_WORDS: Record<string, string[]> = {
  groceries: ['mancare', 'cumparaturi', 'alimente', 'supermarket', 'lidl', 'kaufland', 'carrefour', 'mega image', 'mega', 'profi', 'auchan', 'penny', 'piata', 'groceries', 'grocery', 'food', 'la piata', 'selgros', 'metro cash'],
  restaurants: ['restaurant', 'cafea', 'cafenea', 'coffee', 'pranz', 'cina', 'lunch', 'dinner', 'pizza', 'bere', 'beer', 'glovo', 'tazz', 'bolt food', 'wolt', 'fast food', 'mcdonalds', 'kfc', 'starbucks', 'takeaway', 'shaorma', 'burger', 'brunch', 'mic dejun', 'breakfast', 'bar', 'terasa', 'mancat in oras', 'eating out', 'drinks'],
  transport: ['taxi', 'uber', 'bolt', 'autobuz', 'metrou', 'tren', 'tramvai', 'bus', 'train', 'metro', 'subway', 'cfr', 'transport', 'bilet tren', 'bilet autobuz', 'stb', 'stpt', 'trotineta', 'scooter'],
  car: ['benzina', 'motorina', 'carburant', 'combustibil', 'fuel', 'gas station', 'petrol', 'diesel', 'parcare', 'parking', 'ulei', 'oil change', 'schimb ulei', 'schimbul de ulei', 'service auto', 'service', 'rca', 'casco', 'itp', 'rovinieta', 'anvelope', 'cauciucuri', 'tires', 'tyres', 'spalatorie', 'car wash', 'masina', 'car', 'vulcanizare', 'revizie', 'omv', 'petrom', 'mol', 'rompetrol', 'lukoil', 'placute de frana', 'brake pads', 'baterie auto', 'car repair', 'reparatie masina', 'plin'],
  home: ['chirie', 'chiria', 'rent', 'mortgage', 'ipoteca', 'rata la casa', 'mobila', 'furniture', 'ikea', 'dedeman', 'leroy merlin', 'hornbach', 'intretinere', 'renovare'],
  utilities: ['curent', 'electricitate', 'gaz', 'gaze', 'apa', 'internet', 'telefon', 'factura', 'facturi', 'digi', 'orange', 'vodafone', 'enel', 'eon', 'electricity', 'water bill', 'phone bill', 'bill', 'bills', 'utilities', 'utilitati', 'hidroelectrica', 'engie', 'cablu', 'gunoi'],
  health: ['farmacie', 'medicamente', 'doctor', 'medic', 'dentist', 'stomatolog', 'analize', 'pharmacy', 'medicine', 'hospital', 'spital', 'clinica', 'sala', 'gym', 'fitness', 'catena', 'sensiblu', 'vitamine', 'vitamins', 'ochelari', 'glasses', 'consultatie'],
  shopping: ['haine', 'pantofi', 'incaltaminte', 'clothes', 'shoes', 'emag', 'amazon', 'zara', 'electronice', 'electronics', 'telefon nou', 'new phone', 'laptop', 'shopping', 'altex', 'decathlon', 'temu', 'aliexpress', 'casti', 'headphones', 'geaca', 'jacket'],
  fun: ['cinema', 'film', 'concert', 'jocuri', 'joc', 'game', 'games', 'steam', 'playstation', 'teatru', 'theatre', 'theater', 'club', 'iesire', 'party', 'petrecere', 'festival', 'muzeu', 'museum', 'movie', 'movies', 'bilete concert', 'bowling'],
  subscriptions: ['netflix', 'spotify', 'hbo', 'disney', 'youtube premium', 'icloud', 'abonament', 'subscription', 'apple music', 'chatgpt', 'claude', 'prime video', 'skyshowtime'],
  travel: ['hotel', 'cazare', 'zbor', 'avion', 'bilet avion', 'bilete avion', 'flight', 'flights', 'airbnb', 'booking', 'vacanta', 'holiday', 'vacation', 'excursie', 'wizz', 'ryanair', 'tarom', 'bagaj', 'city break'],
  education: ['curs', 'cursuri', 'carte', 'carti', 'book', 'books', 'course', 'scoala', 'school', 'facultate', 'university', 'udemy', 'training', 'examen', 'exam'],
  gifts: ['cadou', 'cadouri', 'gift', 'gifts', 'present', 'donatie', 'donation', 'flori', 'flowers'],
  care: ['tuns', 'frizer', 'frizerie', 'coafor', 'haircut', 'barber', 'cosmetice', 'cosmetics', 'salon', 'manichiura', 'parfum', 'perfume', 'sephora'],
  salary: ['salariu', 'salariul', 'salary', 'leafa', 'paycheck'],
  extra: ['freelance', 'proiect', 'bonus', 'dividende', 'dividends', 'side job', 'comision'],
  gift_in: ['cadou', 'gift', 'cadou primit'],
}

const CAR_HINT = new RegExp(`${B}(?:${CATEGORY_WORDS.car.join('|')})${E}`)

interface CatWord {
  word: string
  key: string
  re: RegExp
}
const CAT_INDEX: CatWord[] = Object.entries(CATEGORY_WORDS)
  .flatMap(([key, words]) =>
    words.map((word) => ({ word, key, re: new RegExp(`${B}${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${E}`) })),
  )
  .sort((a, b) => b.word.length - a.word.length)

const INCOME_KEYS = new Set(['salary', 'extra', 'gift_in', 'other_in'])

function matchCategory(text: string, kind: 'expense' | 'income', ctx: QuickContext): ID | undefined {
  const folded = fold(text)
  const key = folded.replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  const cats = ctx.categories.filter((c) => c.kind === kind)

  const learned = ctx.learned[key]
  if (learned && cats.some((c) => c.id === learned)) return learned

  // A custom category mentioned by name wins over the built-in dictionary.
  for (const c of cats) {
    if (!c.name) continue
    const n = fold(c.name).trim()
    if (n.length >= 3 && new RegExp(`${B}${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${E}`).test(folded)) return c.id
  }

  for (const entry of CAT_INDEX) {
    if (INCOME_KEYS.has(entry.key) !== (kind === 'income')) continue
    if (entry.re.test(folded)) {
      const cat = cats.find((c) => c.key === entry.key)
      if (cat) return cat.id
    }
  }
  return undefined
}

function matchGoal(title: string, ctx: QuickContext): ID | undefined {
  const t = fold(title).replace(/[^a-z0-9 ]+/g, ' ').trim()
  if (t.length < 3) return undefined
  for (const g of ctx.goals) {
    const n = fold(g.name).replace(/[^a-z0-9 ]+/g, ' ').trim()
    if (n.length >= 3 && (n === t || n.includes(t) || t.includes(n))) return g.id
  }
  return undefined
}

// ---------------------------------------------------------------- parse

const MONEY_INTENTS: Intent[] = ['expense', 'income', 'goal', 'wish']

export function parseQuick(input: string, ctx: QuickContext): Parsed | null {
  const raw = input.trim()
  if (!raw) return null
  const sc = new Scanner(raw)

  // 1. Intent keyword.
  let hint: Intent | undefined
  let remind = false
  for (const k of KEYWORDS) {
    if (!sc.has(k.re)) continue
    hint = k.intent
    remind = Boolean(k.remind)
    if (!k.keep) sc.take(k.re, 1)
    break
  }

  if (hint === 'note') {
    const body = tidy(sc.rest())
    return { intent: 'note', title: body, raw: body }
  }

  if (hint === 'list') {
    const items = sc
      .rest()
      .split(/[,;\n]|\s+(?:si|și|şi|and)\s+/i)
      .map((s) => tidy(s))
      .filter(Boolean)
    return { intent: 'list', title: items.join(', '), raw, items }
  }

  const out: Parsed = { intent: hint ?? 'note', title: '', raw }
  const car = sc.has(CAR_HINT)

  // 2. Odometer.
  const km = sc.take(new RegExp(`${B}(?:la\\s+|at\\s+)?(\\d{1,3}(?:[ .,]\\d{3})+|\\d{3,7})\\s?(?:de\\s+)?km${E}`), 1)
  if (km) out.odometer = Number(km[2].replace(/[ .,]/g, ''))

  // 3. Date and time.
  const dateHit = findDate(sc, ctx.today)
  out.time = findClockTime(sc)

  // 4. Amount.
  const wantsMoney = !hint || MONEY_INTENTS.includes(hint)
  if (wantsMoney) {
    let m = sc.take(new RegExp(`${B}(${NUM})\\s?(k|mii)?\\s?(?:de\\s+)?(${CUR})(?![a-z])`), 1)
    if (m) {
      out.amount = toMinor(m[2], m[3])
      out.currency = CURRENCY_WORDS[m[4]]
    } else {
      m = sc.take(new RegExp(`${B}([€$£])\\s?(${NUM})(k)?${E}`), 1)
      if (m) {
        out.amount = toMinor(m[3], m[4])
        out.currency = CURRENCY_WORDS[m[2]]
      }
    }
    if (out.amount === undefined && !out.time && !hint) {
      // No currency given. A bare number counts as an amount unless the line
      // reads like an appointment ("dentist at 15").
      const looksTimed = sc.has(new RegExp(`${B}(?:la\\s+ora|la|at|ora)\\s+\\d{1,2}${E}(?![.,]\\d)`))
      if (!looksTimed) {
        m = sc.take(new RegExp(`${B}(${NUM})(k)?${E}(?![:/])`), 1)
        if (m) out.amount = toMinor(m[2], m[3])
      }
    } else if (out.amount === undefined && hint) {
      m = sc.take(new RegExp(`${B}(${NUM})(k)?${E}(?![:/])`), 1)
      if (m) out.amount = toMinor(m[2], m[3])
    }
    if (out.amount !== undefined && !out.currency) out.currency = ctx.baseCurrency
    if (out.amount !== undefined && out.amount <= 0) {
      out.amount = undefined
      out.currency = undefined
    }
  }

  // 5. "at 15" style hours, only when the line is not about money.
  if (!out.time && out.amount === undefined) out.time = findBareHour(sc)

  // 6. Decide what this is.
  let intent: Intent
  if (hint) intent = hint
  else if (out.amount !== undefined) intent = 'expense'
  else if (out.time) intent = 'event'
  else if (dateHit) intent = 'task'
  else intent = raw.split(/\s+/).length <= 6 ? 'task' : 'note'
  if (hint === 'event' && out.amount !== undefined) intent = 'expense'
  out.intent = intent

  if (dateHit) out.date = resolveDate(dateHit, ctx.today, intent === 'expense' || intent === 'income')
  if ((intent === 'expense' || intent === 'income') && !out.date) out.date = ctx.today
  if (intent === 'event' && !out.date) out.date = ctx.today
  if (intent === 'task' && out.time && !out.date) out.date = ctx.today

  out.title = tidy(sc.rest())
  if (intent === 'note') {
    out.title = raw
    return out
  }

  if (intent === 'expense' || intent === 'income') {
    out.categoryId = matchCategory(out.title || raw, intent, ctx)
    if (intent === 'expense' && car) out.car = true
  }
  if (intent === 'goal') {
    out.goalId = matchGoal(out.title, ctx)
    if (car) out.car = true
  }
  if (intent === 'task') out.remind = remind || Boolean(out.time)
  if (intent === 'event') out.remind = true
  return out
}
