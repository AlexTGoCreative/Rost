import { Badge, Check, IconTile, Money, Row, useDayLabel } from '@/ui'
import { useT } from '@/i18n'
import { payRecurring, toggleTask } from '@/store/actions'
import type { AgendaItem, AgendaKind } from '@/store/agenda'
import { useStore } from '@/store/store'
import { nav } from '@/nav/nav'
import { haptic } from '@/native/haptics'

export const KIND_ICON: Record<AgendaKind, string> = {
  event: 'calendar',
  task: 'todo',
  bill: 'receipt',
  income: 'in',
  car: 'car',
  goal: 'target',
  wish: 'gift',
  trip: 'plane',
}
export const KIND_COLOR: Record<AgendaKind, number> = { event: 1, task: 7, bill: 8, income: 6, car: 2, trip: 3, goal: 4, wish: 5 }

/** Opens whatever an agenda item points at. */
export function openAgendaItem(item: AgendaItem) {
  const { id } = item.ref
  switch (item.kind) {
    case 'event':
      return nav.openSheet('event', { id })
    case 'task':
      return nav.openSheet('task', { id })
    case 'bill':
    case 'income':
      return nav.openSheet('recurring', { id })
    case 'car': {
      const due = useStore.getState().db.carDues.find((d) => d.id === id)
      return due ? nav.push('car', { id: due.vehicleId }) : undefined
    }
    case 'goal':
      return nav.push('goal', { id })
    case 'wish':
      return nav.openSheet('wish', { id })
    case 'trip':
      return nav.push('trip', { id })
  }
}

/** One dated thing on the dashboard: a bill, a task, an appointment, a car deadline. */
export function AgendaRow({ item }: { item: AgendaItem }) {
  const t = useT()
  const dayLabel = useDayLabel()
  const title = item.kind === 'car' ? item.title || t(`car.due.${item.carKind}`) : item.title
  const when = [dayLabel(item.date, { weekday: true }), item.time].filter(Boolean).join(', ')
  return (
    <Row
      onClick={() => openAgendaItem(item)}
      icon={
        item.kind === 'task' ? (
          <span className="grid h-10 w-10 shrink-0 place-items-center">
            <Check checked={Boolean(item.done)} onChange={() => toggleTask(item.ref.id)} label={title} />
          </span>
        ) : (
          <IconTile icon={KIND_ICON[item.kind]} color={KIND_COLOR[item.kind]} />
        )
      }
      title={title}
      subtitle={
        <span className="flex items-center gap-1.5">
          {item.overdue && (
            <Badge tone="negative" icon="alert">
              {t('home.overdue')}
            </Badge>
          )}
          <span className="truncate">
            {t(`home.kind.${item.kind}`)} · {when}
          </span>
        </span>
      }
      right={item.amount ? <Money amount={item.amount} currency={item.currency} /> : undefined}
      rightSub={
        item.kind === 'bill' ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              haptic('success')
              payRecurring(item.ref.id)
            }}
            className="press relative mt-1 inline-flex min-h-[30px] items-center rounded-full bg-primary-soft px-3 text-caption font-semibold text-primary after:absolute after:-inset-x-2 after:-inset-y-[7px]"
          >
            {t('home.paid')}
          </button>
        ) : undefined
      }
    />
  )
}
