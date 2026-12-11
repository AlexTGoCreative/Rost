import { daysBetween, formatDate, today } from '@/lib/dates'
import type { ISODate, Lang, Trip, TripItem } from '@/lib/types'
import { tripStatus } from '@/store/finance'

export interface TripGroups {
  ongoing: Trip[]
  /** Soonest first. */
  upcoming: Trip[]
  /** Most recent first. */
  past: Trip[]
}

export function groupTrips(trips: Trip[], ref: ISODate = today()): TripGroups {
  const out: TripGroups = { ongoing: [], upcoming: [], past: [] }
  for (const trip of trips) out[tripStatus(trip, ref)].push(trip)
  out.ongoing.sort((a, b) => a.end.localeCompare(b.end))
  out.upcoming.sort((a, b) => a.start.localeCompare(b.start))
  out.past.sort((a, b) => b.end.localeCompare(a.end))
  return out
}

/** Which day of the trip `ref` is, counting from 1. */
export const tripDay = (trip: Trip, ref: ISODate = today()) => daysBetween(trip.start, ref) + 1

/** Days still to go, today included. */
export const tripDaysLeft = (trip: Trip, ref: ISODate = today()) => daysBetween(ref, trip.end) + 1

export interface ItemGroup {
  date?: ISODate
  items: TripItem[]
}

/** Plan items by date, earliest first, each day in time order. Items without a date come last. */
export function groupItems(items: TripItem[]): ItemGroup[] {
  const byDate = new Map<string, TripItem[]>()
  for (const item of items) {
    const key = item.date ?? ''
    byDate.set(key, [...(byDate.get(key) ?? []), item])
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => (a && b ? a.localeCompare(b) : a ? -1 : b ? 1 : 0))
    .map(([date, list]) => ({
      date: date || undefined,
      // No time sorts after any time; the sort is stable, so the rest keep their order.
      items: [...list].sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99')),
    }))
}

/** "3 – 7 ian. 2027", "28 dec. – 3 ian. 2027". */
export function formatRange(start: ISODate, end: ISODate, lang: Lang): string {
  if (start === end) return formatDate(start, lang)
  if (start.slice(0, 7) === end.slice(0, 7)) return `${Number(start.slice(8))} – ${formatDate(end, lang)}`
  const sameYear = start.slice(0, 4) === end.slice(0, 4)
  return `${formatDate(start, lang, sameYear ? { year: false } : {})} – ${formatDate(end, lang)}`
}
