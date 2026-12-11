import { useMemo, useRef, useState, type ComponentType } from 'react'
import { Button, Empty, Group, IconButton, Screen, Segmented, useDayLabel, useToday } from '@/ui'
import { useT } from '@/i18n'
import { addDays, addMonths, formatLongDate } from '@/lib/dates'
import type { ISODate } from '@/lib/types'
import { agenda, type AgendaItem } from '@/store/agenda'
import { useStore } from '@/store/store'
import { nav } from '@/nav/nav'
import { AddSheet } from './AddSheet'
import { EventSheet } from './EventSheet'
import { MonthCard } from './MonthCard'
import { AgendaRow } from './rows'

type View = 'calendar' | 'upcoming'

/** The last segment shown, so it is still there after a visit to another tab. */
let lastView: View = 'calendar'

const UPCOMING_DAYS = 60
const monthStart = (d: ISODate) => `${d.slice(0, 7)}-01`

export function AgendaScreen() {
  const t = useT()
  const today = useToday()
  const [view, setView] = useState<View>(lastView)
  const [selected, setSelected] = useState<ISODate>(today)
  const [month, setMonth] = useState<ISODate>(() => monthStart(today))
  const body = useRef<HTMLDivElement>(null)

  // New entries land on the day being looked at; the timeline has no such day, so there it is today.
  const addDate = view === 'calendar' ? selected : today

  return (
    <Screen
      title={t('common.tab.agenda')}
      right={<IconButton icon="plus" label={t('agenda.add')} tone="primary" size={24} onClick={() => nav.openSheet('agenda.add', { date: addDate })} />}
      sticky={
        <Segmented<View>
          value={view}
          onChange={(v) => {
            lastView = v
            setView(v)
            // Each view starts from its top, not from where the other one was scrolled to.
            body.current?.closest('.scroll-y')?.scrollTo(0, 0)
          }}
          options={[
            { value: 'calendar', label: t('agenda.seg.calendar') },
            { value: 'upcoming', label: t('agenda.seg.upcoming') },
          ]}
        />
      }
    >
      <div ref={body}>
        {view === 'calendar' ? (
          <>
            <MonthCard
              month={month}
              selected={selected}
              today={today}
              onSelect={(day) => {
                setSelected(day)
                setMonth(monthStart(day))
              }}
              onShift={(n) => {
                const next = addMonths(month, n)
                setMonth(next)
                // Keep a day of the visible month selected: today when it is there, else the first.
                setSelected(next === monthStart(today) ? today : next)
              }}
              onToday={() => {
                setSelected(today)
                setMonth(monthStart(today))
              }}
            />
            <DayList day={selected} />
          </>
        ) : (
          <Upcoming today={today} />
        )}
      </div>
    </Screen>
  )
}

function Heading({ title, note, alert }: { title: string; note?: string; alert?: boolean }) {
  return (
    <div className="mb-2 flex min-h-[28px] items-end justify-between gap-3 px-1">
      <h2 className={alert ? 'text-headline font-semibold text-negative' : 'text-headline font-semibold text-ink'}>{title}</h2>
      {note && <span className="truncate pb-px text-footnote text-ink-3">{note}</span>}
    </div>
  )
}

function Rows({ items, showDate }: { items: AgendaItem[]; showDate?: boolean }) {
  return (
    <Group>
      {items.map((item) => (
        <AgendaRow key={item.key} item={item} showDate={showDate} />
      ))}
    </Group>
  )
}

/** Everything on one day, under the calendar. */
function DayList({ day }: { day: ISODate }) {
  const t = useT()
  const db = useStore((s) => s.db)
  const items = useMemo(() => agenda(db, day, day), [db, day])

  return (
    <section className="mt-7">
      <Heading title={formatLongDate(day, t.lang)} />
      {items.length > 0 ? (
        <Rows items={items} />
      ) : (
        <div className="rounded-card bg-surface px-4 py-5 text-center shadow-card">
          <p className="text-subhead text-ink-3">{t('agenda.freeDay')}</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="soft" size="sm" icon="plus" onClick={() => nav.openSheet('event', { preset: { date: day } })}>
              {t('agenda.event')}
            </Button>
            <Button variant="soft" size="sm" icon="plus" onClick={() => nav.openSheet('task', { preset: { due: day } })}>
              {t('agenda.task')}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}

/** One timeline: what is late first, then the next sixty days. */
function Upcoming({ today }: { today: ISODate }) {
  const t = useT()
  const dayLabel = useDayLabel()
  const db = useStore((s) => s.db)

  const { late, days } = useMemo(() => {
    const all = agenda(db, today, addDays(today, UPCOMING_DAYS), true)
    const late = all.filter((i) => i.overdue && i.date < today)
    const days: { date: ISODate; items: AgendaItem[] }[] = []
    for (const item of all) {
      if (item.date < today) continue
      const group = days[days.length - 1]
      if (group?.date === item.date) group.items.push(item)
      else days.push({ date: item.date, items: [item] })
    }
    return { late, days }
  }, [db, today])

  if (late.length === 0 && days.length === 0) {
    return (
      <Empty
        icon="calendar"
        title={t('agenda.upcomingEmptyTitle')}
        text={t('agenda.upcomingEmptyText')}
        action={{ label: t('agenda.newEvent'), onClick: () => nav.openSheet('event', { preset: { date: today } }) }}
      />
    )
  }

  return (
    <div>
      {late.length > 0 && (
        <section>
          <Heading title={t('agenda.overdue')} alert />
          <Rows items={late} showDate />
        </section>
      )}
      {days.map(({ date, items }) => {
        // "Today" and "Tomorrow" get the date beside them; later days are the date itself.
        const near = date <= addDays(today, 1)
        const long = formatLongDate(date, t.lang)
        return (
          <section key={date} className="mt-7 first:mt-0">
            <Heading title={near ? dayLabel(date) : long} note={near ? long : undefined} />
            <Rows items={items} />
          </section>
        )
      })}
    </div>
  )
}

export const routes: Record<string, ComponentType<any>> = {}
export const sheets: Record<string, ComponentType<any>> = { event: EventSheet, 'agenda.add': AddSheet }
