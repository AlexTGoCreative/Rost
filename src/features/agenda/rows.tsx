import { Button, Check, IconTile, Money, cx, toast, useDayLabel } from '@/ui'
import { useT } from '@/i18n'
import { addDays, formatDate } from '@/lib/dates'
import type { ColorSlot, Database, ISODate } from '@/lib/types'
import { payRecurring, toggleTask } from '@/store/actions'
import type { AgendaItem, AgendaKind } from '@/store/agenda'
import { useStore } from '@/store/store'
import { nav } from '@/nav/nav'
import { haptic } from '@/native/haptics'

/** One icon and one colour per kind of entry, shared by the rows and the calendar dots. */
export const KIND: Record<AgendaKind, { icon: string; color: ColorSlot }> = {
  event: { icon: 'calendar', color: 1 },
  task: { icon: 'todo', color: 7 },
  bill: { icon: 'receipt', color: 8 },
  income: { icon: 'in', color: 6 },
  car: { icon: 'car', color: 2 },
  trip: { icon: 'plane', color: 3 },
  goal: { icon: 'target', color: 4 },
  wish: { icon: 'gift', color: 5 },
}

/** The order dots are drawn in when a day has more kinds than there is room for. */
export const KIND_ORDER: AgendaKind[] = ['event', 'task', 'bill', 'income', 'car', 'trip', 'goal', 'wish']

/** How many entries each day has, with entries that span several days counted on each. */
export function dayCounts(items: AgendaItem[], from: ISODate, to: ISODate): Map<ISODate, number> {
  const map = new Map<ISODate, number>()
  const bump = (d: ISODate) => {
    if (d >= from && d <= to) map.set(d, (map.get(d) ?? 0) + 1)
  }
  for (const item of items) {
    if ((item.kind === 'trip' || item.kind === 'event') && item.endDate && item.endDate > item.date) {
      let d = item.date
      let guard = 0
      while (d <= item.endDate && d <= to && guard++ < 370) {
        bump(d)
        d = addDays(d, 1)
      }
    } else bump(item.date)
  }
  return map
}

/** Opens whatever an agenda entry stands for. The targets belong to other parts of the app. */
function openItem(item: AgendaItem, db: Database) {
  const id = item.ref.id
  switch (item.kind) {
    case 'event':
      return nav.openSheet('event', { id })
    case 'task':
      return nav.openSheet('task', { id })
    case 'bill':
    case 'income':
      return nav.openSheet('recurring', { id })
    case 'car': {
      const due = db.carDues.find((d) => d.id === id)
      if (due) nav.push('car', { id: due.vehicleId })
      return
    }
    case 'goal':
      return nav.push('goal', { id })
    case 'wish':
      return nav.openSheet('wish', { id })
    case 'trip':
      return nav.push('trip', { id })
  }
}

export function AgendaRow({ item, showDate }: { item: AgendaItem; showDate?: boolean }) {
  const t = useT()
  const lang = t.lang
  const dayLabel = useDayLabel()
  const db = useStore((s) => s.db)
  const kind = KIND[item.kind]
  const title = item.kind === 'car' ? item.title || t(`car.due.${item.carKind}`) : item.title

  // The real first and last day (the entry's own date is clipped to the range asked for).
  let start = item.date
  let end: ISODate | undefined
  if (item.kind === 'trip') {
    const trip = db.trips.find((x) => x.id === item.ref.id)
    if (trip) [start, end] = [trip.start, trip.end]
  } else if (item.kind === 'event') {
    const ev = db.events.find((x) => x.id === item.ref.id)
    if (ev) [start, end] = [ev.date, ev.endDate && ev.endDate > ev.date ? ev.endDate : undefined]
  }

  const parts: string[] = [t(`agenda.kind.${item.kind}`)]
  // "17–18 Dec" within a month, "30 Dec – 2 Jan" across two.
  if (end) parts.push(start.slice(0, 7) === end.slice(0, 7) ? `${Number(start.slice(8))}–${formatDate(end, lang)}` : `${formatDate(start, lang)} – ${formatDate(end, lang)}`)
  else if (showDate) parts.push(dayLabel(item.date))
  if (item.time) parts.push(item.time)
  else if (item.kind === 'event' && !end) parts.push(t('agenda.allDay'))
  const late = item.overdue && !showDate

  // Only the next unpaid occurrence of a bill can be marked as paid.
  const payable = item.kind === 'bill' && db.recurring.some((r) => r.id === item.ref.id && r.nextDate === item.date)

  return (
    <div className="flex min-h-[64px] items-center gap-3 pr-4">
      <button type="button" onClick={() => openItem(item, db)} className="press flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left">
        <IconTile icon={kind.icon} color={kind.color} />
        <span className="min-w-0 flex-1">
          <span className={cx('block truncate text-body', item.done ? 'text-ink-3 line-through' : 'text-ink')}>{title}</span>
          <span className="tnum mt-0.5 block truncate text-footnote text-ink-3">
            {parts.join(' · ')}
            {late && <span className="text-negative"> · {t('agenda.late')}</span>}
          </span>
        </span>
        {item.amount ? <Money amount={item.amount} currency={item.currency} className="shrink-0 text-subhead font-medium text-ink" /> : null}
      </button>
      {item.kind === 'task' && <Check checked={Boolean(item.done)} onChange={() => toggleTask(item.ref.id)} label={item.title} />}
      {payable && (
        <Button
          variant="soft"
          size="sm"
          aria-label={t('agenda.paidLabel', { title })}
          // The visible button is 36px tall; this stretches where it can be tapped to 44px.
          className="relative after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']"
          onClick={() => {
            payRecurring(item.ref.id)
            haptic('success')
            toast(t('agenda.paidToast'), { tone: 'success' })
          }}
        >
          {t('agenda.paid')}
        </Button>
      )}
    </div>
  )
}
