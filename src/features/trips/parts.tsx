import { useMemo, type ReactNode } from 'react'
import { Badge, Card, Icon, IconTile, Money, Progress, cx, useRelativeDays, useToday } from '@/ui'
import { useT } from '@/i18n'
import { nav } from '@/nav/nav'
import type { ColorSlot, Goal, Trip, TripItemKind } from '@/lib/types'
import { tripMoney, tripStatus } from '@/store/finance'
import { useStore } from '@/store/store'
import { formatRange, tripDay } from './calc'

export const ITEM_KINDS: TripItemKind[] = ['flight', 'lodging', 'transport', 'activity', 'food', 'other']

export const ITEM_ICON: Record<TripItemKind, string> = {
  flight: 'plane',
  lodging: 'bed',
  transport: 'bus',
  activity: 'ticket',
  food: 'utensils',
  other: 'dots',
}

export const ITEM_COLOR: Record<TripItemKind, ColorSlot> = {
  flight: 1,
  lodging: 7,
  transport: 3,
  activity: 4,
  food: 2,
  other: 5,
}

/** "in 23 days" before the trip, "Day 2 of 5" during it, "Ended" after. */
export function Countdown({ trip }: { trip: Trip }) {
  const t = useT()
  const ref = useToday()
  const relative = useRelativeDays()
  const status = tripStatus(trip, ref)
  if (status === 'upcoming') {
    const text = relative(trip.start)
    return (
      <Badge tone="primary" icon="calendar">
        {text.charAt(0).toUpperCase() + text.slice(1)}
      </Badge>
    )
  }
  if (status === 'ongoing') {
    return (
      <Badge tone="positive" icon="plane">
        {t('trips.dayOf', { n: tripDay(trip, ref), total: tripDay(trip, trip.end) })}
      </Badge>
    )
  }
  return (
    <Badge tone="neutral" icon="check">
      {t('trips.ended')}
    </Badge>
  )
}

/** What is left of the budget, or by how much it is exceeded. Colour is backed by an icon and words. */
export function LeftAmount({ left, currency, className }: { left: number; currency: string; className?: string }) {
  const t = useT()
  const over = left < 0
  return (
    <span className={cx('inline-flex items-baseline gap-1', over ? 'text-negative' : 'text-ink-3', className)}>
      {over && <Icon name="alert" size={14} className="self-center" />}
      {t(over ? 'trips.overBy' : 'trips.left')}
      <Money amount={Math.abs(left)} currency={currency} className={cx('tnum font-semibold', !over && 'text-ink')} />
    </span>
  )
}

/** A trip as a card: name, where and when, countdown, and the budget at a glance. */
export function TripCard({ trip }: { trip: Trip }) {
  const t = useT()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const money = useMemo(() => tripMoney(db, settings, trip), [db, settings, trip])
  const where = [trip.destination, formatRange(trip.start, trip.end, t.lang)].filter(Boolean).join(' · ')

  return (
    <Card onClick={() => nav.push('trip', { id: trip.id })}>
      <span className="flex items-center gap-3">
        <IconTile icon="plane" tone="primary" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-headline font-semibold text-ink">{trip.name}</span>
          <span className="tnum mt-0.5 block truncate text-footnote text-ink-3">{where}</span>
        </span>
      </span>
      {trip.budget > 0 && (
        <Progress
          value={money.committed / trip.budget}
          tone={money.left < 0 ? 'negative' : 'primary'}
          label={t('trips.committed')}
          className="mt-4"
        />
      )}
      <span className="mt-3 flex items-center justify-between gap-3 text-footnote">
        <Countdown trip={trip} />
        {trip.budget > 0 ? (
          <span className="min-w-0 truncate text-ink-3">
            <LeftAmount left={money.left} currency={trip.currency} />
            {money.left >= 0 && (
              <>
                {' '}
                {t('common.of')} <Money amount={trip.budget} currency={trip.currency} className="tnum" />
              </>
            )}
          </span>
        ) : (
          <span className="text-ink-3">{t('trips.noBudget')}</span>
        )}
      </span>
    </Card>
  )
}

/** Progress of the savings goal linked to a trip. Opens the goal. */
export function GoalRow({ goal, saved, className }: { goal: Goal; saved: number; className?: string }) {
  const t = useT()
  return (
    <button type="button" onClick={() => nav.push('goal', { id: goal.id })} className={cx('press flex min-h-[44px] w-full items-center gap-2 text-left', className)}>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2 text-footnote">
          <span className="text-ink-3">{t('trips.setAside')}</span>
          <span className="tnum text-ink-2">
            <Money amount={Math.max(0, saved)} currency={goal.currency} className="font-medium text-ink" /> {t('common.of')}{' '}
            <Money amount={goal.target} currency={goal.currency} />
          </span>
        </span>
        <Progress value={goal.target > 0 ? saved / goal.target : 0} color={goal.color} label={t('trips.setAside')} className="mt-1.5 !h-1.5" />
      </span>
      <Icon name="right" size={18} className="shrink-0 text-ink-3 opacity-70" />
    </button>
  )
}

/** A small heading inside a section. */
export function SubHead({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-4 mb-1.5 flex items-baseline justify-between gap-3 px-1 first:mt-0">
      <h3 className="text-footnote font-semibold text-ink-2">{children}</h3>
      {right && <span className="text-footnote text-ink-3">{right}</span>}
    </div>
  )
}
