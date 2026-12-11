import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Badge,
  Button,
  Card,
  Check,
  Empty,
  Group,
  Icon,
  IconButton,
  IconTile,
  Money,
  Progress,
  Row,
  Screen,
  Section,
  TextArea,
  cx,
  toast,
  useCategoryName,
  useDayLabel,
  useToday,
} from '@/ui'
import { useT } from '@/i18n'
import { nav, useNav } from '@/nav/nav'
import { daysBetween, formatLongDate } from '@/lib/dates'
import type { CheckItem, Database, Settings, Trip, TripItem } from '@/lib/types'
import { createGoal, normalize } from '@/store/actions'
import { goalSaved, tripMoney, tripStatus } from '@/store/finance'
import { newId, useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { formatRange, groupItems, tripDay, tripDaysLeft } from './calc'
import { Countdown, GoalRow, ITEM_COLOR, ITEM_ICON, SubHead } from './parts'

const BASICS = ['id', 'wallet', 'tickets', 'charger', 'powerbank', 'meds', 'toiletries', 'clothes', 'headphones', 'insurance']
const LATEST = 5

export function TripScreen({ id }: { id: string }) {
  const t = useT()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)

  // Keep showing the last known trip while the screen slides away after a delete.
  const found = db.trips.find((x) => x.id === id)
  const last = useRef<Trip | undefined>(found)
  if (found) last.current = found
  const trip = found ?? last.current
  const gone = !found
  const left = useRef(false)
  useEffect(() => {
    if (!gone || left.current) return
    left.current = true
    // Only when this screen is the one on top: pop() always takes the top one.
    const top = useNav.getState().stack.at(-1)
    if (top?.name === 'trip' && top.params.id === id) nav.pop()
  }, [gone, id])

  if (!trip) return null

  return (
    <Screen pushed title={trip.name} right={<IconButton icon="pencil" label={t('trips.edit')} onClick={() => nav.openSheet('trip', { id })} />}>
      <Card>
        <div className="flex items-center gap-3">
          <IconTile icon="plane" tone="primary" size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-headline font-semibold text-ink">{trip.destination || trip.name}</p>
            <p className="tnum mt-0.5 truncate text-footnote text-ink-3">
              {formatRange(trip.start, trip.end, t.lang)} · {t.n('common.days', daysBetween(trip.start, trip.end) + 1)}
            </p>
          </div>
        </div>
        <div className="mt-3.5 flex">
          <Countdown trip={trip} />
        </div>
      </Card>

      <BudgetCard trip={trip} db={db} settings={settings} />
      <Plan trip={trip} />
      <Expenses trip={trip} db={db} settings={settings} />
      <Packing trip={trip} />
      <Notes trip={trip} />
    </Screen>
  )
}

function patch(id: string, changes: Partial<Trip>) {
  useStore.getState().update('trips', id, changes)
}

// ---------------------------------------------------------------- budget

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-footnote text-ink-3">{label}</dt>
      <dd className="tnum mt-0.5 truncate text-subhead font-semibold text-ink">{children}</dd>
    </div>
  )
}

function BudgetCard({ trip, db, settings }: { trip: Trip; db: Database; settings: Settings }) {
  const t = useT()
  const ref = useToday()
  const money = useMemo(() => tripMoney(db, settings, trip), [db, settings, trip])
  const status = tripStatus(trip, ref)
  const goal = trip.goalId ? db.goals.find((g) => g.id === trip.goalId) : undefined
  const hasBudget = trip.budget > 0
  const over = money.left < 0
  const daysLeft = tripDaysLeft(trip, ref)
  const cur = trip.currency

  const saveFor = () => {
    const created = createGoal({
      name: trip.name,
      target: trip.budget,
      currency: cur,
      deadline: trip.start,
      icon: 'plane',
      link: { kind: 'trip', id: trip.id },
    })
    patch(trip.id, { goalId: created.id })
    haptic('success')
    toast(t('trips.goalCreated'), {
      tone: 'success',
      action: { label: t('trips.goalOpen'), onClick: () => nav.push('goal', { id: created.id }) },
    })
  }

  return (
    <Section title={t('trips.budget')}>
      <Card>
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className={cx('flex items-center gap-1 text-footnote', over ? 'text-negative' : 'text-ink-3')}>
              {over && <Icon name="alert" size={14} />}
              {t(!hasBudget ? 'trips.committed' : over ? 'trips.overBy' : 'trips.left')}
            </p>
            <Money
              amount={hasBudget ? Math.abs(money.left) : money.committed}
              currency={cur}
              className={cx('tnum mt-0.5 block text-title font-bold tracking-tight', over ? 'text-negative' : 'text-ink')}
            />
          </div>
          <div className="shrink-0 text-right">
            <p className="text-footnote text-ink-3">{t('trips.budget')}</p>
            {hasBudget ? (
              <Money amount={trip.budget} currency={cur} className="tnum mt-0.5 block text-headline font-semibold text-ink" />
            ) : (
              <p className="mt-0.5 text-headline font-semibold text-ink-3">–</p>
            )}
          </div>
        </div>
        {hasBudget && (
          <Progress value={money.committed / trip.budget} tone={over ? 'negative' : 'primary'} label={t('trips.committed')} className="mt-3.5" />
        )}
        <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-3.5">
          <Figure label={t('trips.planned')}>
            <Money amount={money.planned} currency={cur} />
          </Figure>
          <Figure label={t('trips.paid')}>
            <Money amount={money.paid} currency={cur} />
          </Figure>
          <Figure label={t('trips.spent')}>
            <Money amount={money.spent} currency={cur} />
          </Figure>
        </dl>

        {status === 'ongoing' && hasBudget && money.left > 0 && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-control bg-surface-2 px-3.5 py-3">
            <span className="min-w-0 text-footnote text-ink-2">{t.n('trips.forDaysLeft', daysLeft)}</span>
            <span className="shrink-0 text-subhead text-ink-2">
              <Money amount={Math.floor(money.left / daysLeft)} currency={cur} decimals="never" className="tnum font-semibold text-ink" />
              {daysLeft > 1 && ` ${t('trips.aDay')}`}
            </span>
          </div>
        )}

        {goal ? (
          <GoalRow goal={goal} saved={goalSaved(db, goal.id)} className="mt-3 border-t border-line pt-3" />
        ) : (
          status === 'upcoming' &&
          hasBudget && (
            <Button variant="soft" full icon="piggy" className="mt-4" onClick={saveFor}>
              {t('trips.saveFor')}
            </Button>
          )
        )}
      </Card>
    </Section>
  )
}

// ---------------------------------------------------------------- plan

function Plan({ trip }: { trip: Trip }) {
  const t = useT()
  const groups = useMemo(() => groupItems(trip.items), [trip.items])
  const add = () => nav.openSheet('tripItem', { tripId: trip.id })

  return (
    <Section title={t('trips.plan')} action={{ label: t('common.add'), onClick: add }}>
      {groups.length === 0 ? (
        <Card padded={false}>
          <Empty
            className="!py-7"
            icon="calcheck"
            title={t('trips.planEmptyTitle')}
            text={t('trips.planEmptyText')}
            action={{ label: t('trips.itemAdd'), onClick: add }}
          />
        </Card>
      ) : (
        groups.map((group) => {
          const inTrip = group.date && group.date >= trip.start && group.date <= trip.end
          return (
            <div key={group.date ?? 'none'} className="mt-4 first:mt-0">
              <SubHead right={inTrip ? t('trips.dayN', { n: tripDay(trip, group.date) }) : undefined}>
                {group.date ? formatLongDate(group.date, t.lang) : t('common.noDate')}
              </SubHead>
              <Group>
                {group.items.map((item) => (
                  <ItemRow key={item.id} item={item} tripId={trip.id} />
                ))}
              </Group>
            </div>
          )
        })
      )}
    </Section>
  )
}

function ItemRow({ item, tripId }: { item: TripItem; tripId: string }) {
  const t = useT()
  const details = [item.time, item.ref ? t('trips.refShort', { ref: item.ref }) : undefined].filter(Boolean)
  return (
    <button
      type="button"
      onClick={() => nav.openSheet('tripItem', { tripId, itemId: item.id })}
      className="press flex w-full items-start gap-3 px-4 py-3 text-left"
    >
      <IconTile icon={ITEM_ICON[item.kind]} color={ITEM_COLOR[item.kind]} />
      <span className="flex min-h-10 min-w-0 flex-1 flex-col justify-center">
        <span className="flex items-baseline gap-3">
          <span className="line-clamp-2 min-w-0 flex-1 text-body text-ink">{item.title}</span>
          {item.cost > 0 && <Money amount={item.cost} currency={item.currency} className="tnum shrink-0 text-body font-medium text-ink" />}
        </span>
        {details.length > 0 && <span className="tnum mt-0.5 block truncate text-footnote text-ink-3">{details.join(' · ')}</span>}
        {(item.booked || item.paid) && (
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {item.booked && (
              <Badge tone="primary" icon="check">
                {t('trips.booked')}
              </Badge>
            )}
            {item.paid && (
              <Badge tone="positive" icon="ok">
                {t('trips.paid')}
              </Badge>
            )}
          </span>
        )}
      </span>
    </button>
  )
}

// ---------------------------------------------------------------- expenses

function Expenses({ trip, db, settings }: { trip: Trip; db: Database; settings: Settings }) {
  const t = useT()
  const dayLabel = useDayLabel()
  const categoryName = useCategoryName()
  const list = useMemo(
    () =>
      db.transactions
        .filter((x) => x.tripId === trip.id && x.type === 'expense')
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [db.transactions, trip.id],
  )
  const spent = useMemo(() => tripMoney(db, settings, trip).spent, [db, settings, trip])
  const add = () =>
    nav.openSheet('tx', { preset: { type: 'expense', tripId: trip.id, currency: trip.currency, categoryId: 'cat_travel' } })

  return (
    <Section
      title={t('trips.expenses')}
      action={list.length ? { label: t('common.seeAll'), onClick: () => nav.push('transactions', { tripId: trip.id }) } : undefined}
    >
      {list.length === 0 ? (
        <Card padded={false}>
          <Empty
            className="!py-7"
            icon="receipt"
            title={t('trips.expensesEmptyTitle')}
            text={t('trips.expensesEmptyText')}
            action={{ label: t('trips.expenseAdd'), onClick: add }}
          />
        </Card>
      ) : (
        <>
          <Group>
            {list.slice(0, LATEST).map((tx) => {
              const category = db.categories.find((c) => c.id === tx.categoryId)
              return (
                <Row
                  key={tx.id}
                  icon={<IconTile icon={category?.icon ?? 'dots'} color={category?.color} tone={category ? undefined : 'neutral'} />}
                  title={tx.note?.trim() || categoryName(tx.categoryId)}
                  subtitle={dayLabel(tx.date)}
                  right={<Money amount={tx.amount} currency={tx.currency} className="tnum" />}
                  onClick={() => nav.openSheet('tx', { id: tx.id })}
                />
              )
            })}
            <div className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5">
              <span className="text-subhead text-ink-2">{t('common.total')}</span>
              <Money amount={spent} currency={trip.currency} className="tnum text-headline font-semibold text-ink" />
            </div>
          </Group>
          <Button variant="soft" full icon="plus" className="mt-3" onClick={add}>
            {t('trips.expenseAdd')}
          </Button>
        </>
      )}
    </Section>
  )
}

// ---------------------------------------------------------------- packing

function Packing({ trip }: { trip: Trip }) {
  const t = useT()
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const list = trip.packing
  const done = list.filter((x) => x.done).length

  const save = (packing: CheckItem[]) => patch(trip.id, { packing })

  const add = () => {
    const value = text.trim()
    if (!value) return
    save([...list, { id: newId(), text: value, done: false }])
    setText('')
    input.current?.focus()
  }

  const addBasics = () => {
    const have = new Set(list.map((x) => normalize(x.text)))
    const fresh = BASICS.map((key) => t(`trips.basic.${key}`)).filter((name) => !have.has(normalize(name)))
    if (fresh.length === 0) {
      toast(t('trips.packBasicsThere'))
      return
    }
    haptic('light')
    save([...list, ...fresh.map((name) => ({ id: newId(), text: name, done: false }))])
  }

  return (
    <Section title={t('trips.packing')} action={{ label: t('trips.packBasics'), onClick: addBasics }}>
      <Card>
        {list.length === 0 ? (
          <p className="text-subhead text-ink-3">{t('trips.packEmpty')}</p>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <Progress value={done / list.length} tone={done === list.length ? 'positive' : 'primary'} label={t('trips.packing')} className="flex-1 !h-1.5" />
              <span className="tnum shrink-0 text-footnote text-ink-3">{t('trips.packed', { done, total: list.length })}</span>
            </div>
            <ul className="mt-2">
              {list.map((item) => (
                <li key={item.id} className="flex min-h-[44px] items-center gap-3 pl-0.5">
                  <Check
                    checked={item.done}
                    label={item.text}
                    onChange={(next) => save(list.map((x) => (x.id === item.id ? { ...x, done: next } : x)))}
                  />
                  <span className={cx('min-w-0 flex-1 py-2 text-body break-words', item.done ? 'text-ink-3 line-through' : 'text-ink')}>{item.text}</span>
                  <IconButton
                    icon="x"
                    size={16}
                    label={t('trips.packRemove', { name: item.text })}
                    className="-mr-3 text-ink-3"
                    onClick={() => save(list.filter((x) => x.id !== item.id))}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="mt-3 flex items-center gap-2">
          <input
            ref={input}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
            placeholder={t('trips.packPh')}
            aria-label={t('trips.packPh')}
            enterKeyHint="done"
            autoComplete="off"
            maxLength={60}
            className="min-h-[44px] min-w-0 flex-1 rounded-control bg-surface-2 px-3.5 text-body text-ink outline-none placeholder:text-ink-3 focus:ring-2 focus:ring-primary/60"
          />
          <IconButton icon="plus" label={t('trips.packAdd')} tone="filled" onClick={add} className={cx(!text.trim() && 'opacity-40')} />
        </div>
      </Card>
    </Section>
  )
}

// ---------------------------------------------------------------- notes

function Notes({ trip }: { trip: Trip }) {
  const t = useT()
  const [text, setText] = useState(trip.note ?? '')
  const latest = useRef({ text, saved: trip.note ?? '', id: trip.id })
  latest.current = { text, saved: trip.note ?? '', id: trip.id }

  const save = () => {
    const { text: value, saved, id } = latest.current
    if (value.trim() === saved) return
    // The trip may already be gone when this runs on the way out.
    if (useStore.getState().db.trips.some((x) => x.id === id)) patch(id, { note: value.trim() || undefined })
  }
  // Also save when leaving the screen with the field still focused.
  useEffect(() => save, [])

  return (
    <Section title={t('trips.notes')}>
      <div onBlur={save}>
        <TextArea value={text} onChange={setText} placeholder={t('trips.notesPh')} rows={4} />
      </div>
    </Section>
  )
}
