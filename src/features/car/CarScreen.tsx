import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Badge,
  Button,
  Card,
  Empty,
  Group,
  Icon,
  IconButton,
  IconTile,
  Money,
  Progress,
  Screen,
  Section,
  toast,
  useRelativeDays,
  useToday,
} from '@/ui'
import { useT } from '@/i18n'
import { nav, useNav } from '@/nav/nav'
import { formatDate } from '@/lib/dates'
import type { CarDue, CarLog, Database, Vehicle } from '@/lib/types'
import { createGoal } from '@/store/actions'
import { goalSaved } from '@/store/finance'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { carCosts, dueState, formatNumber, fuelConsumption, sortDues, sortLogs } from './calc'
import { DUE_ICON, KindTile, LOG_ICON, TALL_HIT, useDueLabel } from './parts'

const PAGE = 30

export function CarScreen({ id }: { id: string }) {
  const t = useT()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const ref = useToday()
  const [limit, setLimit] = useState(PAGE)

  // Keep showing the last known car while the screen slides away after a delete.
  const found = db.vehicles.find((v) => v.id === id)
  const last = useRef<Vehicle | undefined>(found)
  if (found) last.current = found
  const vehicle = found ?? last.current
  const gone = !found
  const left = useRef(false)
  useEffect(() => {
    if (!gone || left.current) return
    left.current = true
    // Only when this screen is the one on top: pop() always takes the top one.
    const top = useNav.getState().stack.at(-1)
    if (top?.name === 'car' && top.params.id === id) nav.pop()
  }, [gone, id])

  const dues = useMemo(() => sortDues(db.carDues.filter((d) => d.vehicleId === id)), [db.carDues, id])
  const logs = useMemo(() => sortLogs(db.carLogs.filter((l) => l.vehicleId === id)), [db.carLogs, id])
  const costs = useMemo(() => carCosts(logs, settings, ref), [logs, settings, ref])
  const consumption = useMemo(() => fuelConsumption(logs), [logs])

  if (!vehicle) return null

  const year = ref.slice(0, 4)
  const makeModel = [vehicle.make, vehicle.model].filter(Boolean).join(' ')
  const facts = [vehicle.year ? String(vehicle.year) : undefined, vehicle.fuel ? t(`car.fuel.${vehicle.fuel}`) : undefined].filter(Boolean)

  return (
    <Screen
      pushed
      title={vehicle.name}
      right={
        <>
          <IconButton icon="pencil" label={t('car.edit')} onClick={() => nav.openSheet('vehicle', { id })} />
          <IconButton icon="plus" label={t('car.addCost')} tone="primary" size={24} onClick={() => nav.openSheet('carLog', { vehicleId: id })} />
        </>
      }
    >
      <Card>
        <div className="flex items-center gap-3">
          <IconTile icon="car" tone="primary" size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-headline font-semibold text-ink">{makeModel || vehicle.name}</p>
            {facts.length > 0 && <p className="mt-0.5 truncate text-footnote text-ink-3">{facts.join(' · ')}</p>}
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3.5">
          <Stat label={t('car.plate')} value={vehicle.plate || '–'} />
          <Stat label={t('car.odometer')} value={vehicle.odometer ? `${formatNumber(vehicle.odometer, t.lang)} km` : '–'} />
        </dl>
      </Card>

      <Section title={t('car.dues')} action={{ label: t('common.add'), onClick: () => nav.openSheet('carDue', { vehicleId: id }) }}>
        {dues.length === 0 ? (
          <Card padded={false}>
            <Empty
              className="!py-7"
              icon="calcheck"
              title={t('car.duesEmptyTitle')}
              text={t('car.duesEmptyText')}
              action={{ label: t('car.dueAdd'), onClick: () => nav.openSheet('carDue', { vehicleId: id }) }}
            />
          </Card>
        ) : (
          <Group>
            {dues.map((due) => (
              <DueItem key={due.id} due={due} vehicle={vehicle} db={db} />
            ))}
          </Group>
        )}
      </Section>

      <Section title={t('car.costs')}>
        {logs.length === 0 ? (
          <Card padded={false}>
            <Empty
              className="!py-7"
              icon="receipt"
              title={t('car.costsEmptyTitle')}
              text={t('car.costsEmptyText')}
              action={{ label: t('car.addCost'), onClick: () => nav.openSheet('carLog', { vehicleId: id }) }}
            />
          </Card>
        ) : (
          <Card>
            <p className="text-footnote text-ink-3">{t('car.totalYear', { year })}</p>
            <Money amount={costs.total} className="tnum mt-0.5 block text-title font-bold tracking-tight text-ink" />
            <dl className="mt-3.5 grid grid-cols-2 gap-3 border-t border-line pt-3.5">
              <Stat label={t('car.avgMonth')} value={<Money amount={costs.perMonth} decimals="never" />} />
              {consumption !== null && (
                <Stat label={t('car.consumption')} value={`${formatNumber(consumption, t.lang, 1)} ${t('car.per100')}`} />
              )}
            </dl>
            {costs.byKind.length === 0 ? (
              <p className="mt-3.5 border-t border-line pt-3.5 text-subhead text-ink-3">{t('car.noCostsYear')}</p>
            ) : (
              <ul className="mt-3.5 space-y-3.5 border-t border-line pt-4">
                {costs.byKind.map((row) => {
                  const label = t(`car.log.${row.kind}`)
                  const KindIcon = LOG_ICON[row.kind]
                  return (
                    <li key={row.kind}>
                      <div className="flex items-baseline gap-2">
                        <KindIcon size={16} strokeWidth={1.9} aria-hidden className="shrink-0 self-center text-ink-3" />
                        <span className="min-w-0 flex-1 truncate text-subhead text-ink">{label}</span>
                        <span className="tnum text-footnote text-ink-3">{Math.round(row.share * 100)}%</span>
                        <Money amount={row.amount} className="tnum min-w-[5.5rem] text-right text-subhead font-medium text-ink" />
                      </div>
                      <Progress value={row.bar} label={label} className="mt-2 !h-1.5" />
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        )}
      </Section>

      {logs.length > 0 && (
        <Section title={t('car.history')}>
          <Group>
            {logs.slice(0, limit).map((log) => (
              <LogRow key={log.id} log={log} />
            ))}
          </Group>
          {logs.length > limit && (
            <Button variant="ghost" full className="mt-2" onClick={() => setLimit(limit + PAGE)}>
              {t('car.showMore')}
            </Button>
          )}
        </Section>
      )}
    </Screen>
  )
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-footnote text-ink-3">{label}</dt>
      <dd className="tnum mt-0.5 truncate text-headline font-semibold text-ink">{value}</dd>
    </div>
  )
}

function DueItem({ due, vehicle, db }: { due: CarDue; vehicle: Vehicle; db: Database }) {
  const t = useT()
  const ref = useToday()
  const relative = useRelativeDays()
  const dueLabel = useDueLabel()
  const base = useStore((s) => s.settings.baseCurrency)

  const label = dueLabel(due)
  const state = dueState(due, vehicle.odometer, ref)
  const currency = due.currency ?? base
  const goal = due.goalId ? db.goals.find((g) => g.id === due.goalId) : undefined
  // Saving up only makes sense for a deadline that is still ahead.
  const canSave = !goal && !!due.estCost && !!due.dueDate && due.dueDate >= ref

  const when = [
    due.dueDate ? `${formatDate(due.dueDate, t.lang)} · ${relative(due.dueDate)}` : undefined,
    due.dueOdometer ? t('car.atKm', { km: formatNumber(due.dueOdometer, t.lang) }) : undefined,
  ].filter(Boolean)

  const saveFor = () => {
    const created = createGoal({
      name: label,
      target: due.estCost!,
      currency,
      deadline: due.dueDate,
      icon: 'car',
      link: { kind: 'car', id: due.id },
    })
    useStore.getState().update('carDues', due.id, { goalId: created.id })
    haptic('success')
    toast(t('car.goalCreated'), {
      tone: 'success',
      action: { label: t('car.goalOpen'), onClick: () => nav.push('goal', { id: created.id }) },
    })
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => nav.openSheet('carDue', { id: due.id })}
        className="press flex w-full items-start gap-3 px-4 pt-3.5 pb-2.5 text-left"
      >
        <KindTile icon={DUE_ICON[due.kind]} tone={state === 'overdue' ? 'negative' : state === 'soon' ? 'warning' : 'neutral'} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-body font-medium text-ink">{label}</span>
            {state !== 'ok' && (
              <Badge tone={state === 'overdue' ? 'negative' : 'warning'} icon={state === 'overdue' ? 'alert' : 'clock'}>
                {t(state === 'overdue' ? 'car.overdue' : 'car.soon')}
              </Badge>
            )}
          </span>
          <span className="tnum mt-0.5 block text-footnote text-ink-3">{when.length ? when.join(' · ') : t('common.noDate')}</span>
          {!!due.estCost && (
            <span className="mt-0.5 block text-footnote text-ink-3">
              {t('car.estimated')} <Money amount={due.estCost} currency={currency} className="tnum font-medium text-ink-2" />
            </span>
          )}
        </span>
      </button>

      {goal && (
        <button
          type="button"
          onClick={() => nav.push('goal', { id: goal.id })}
          className="press flex min-h-[44px] w-full items-center gap-2 pr-3 pb-2 pl-[68px] text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2 text-footnote">
              <span className="text-ink-3">{t('car.setAside')}</span>
              <span className="tnum text-ink-2">
                <Money amount={Math.max(0, goalSaved(db, goal.id))} currency={goal.currency} className="font-medium text-ink" /> {t('common.of')}{' '}
                <Money amount={goal.target} currency={goal.currency} />
              </span>
            </span>
            <Progress
              value={goal.target > 0 ? goalSaved(db, goal.id) / goal.target : 0}
              color={goal.color}
              label={t('car.setAside')}
              className="mt-1.5 !h-1.5"
            />
          </span>
          <Icon name="right" size={18} className="shrink-0 text-ink-3 opacity-70" />
        </button>
      )}

      <div className="flex flex-wrap gap-2 pr-4 pb-3.5 pl-[68px]">
        <Button size="sm" variant="soft" icon="check" className={TALL_HIT} onClick={() => nav.openSheet('car.dueDone', { id: due.id })}>
          {t('car.markDone')}
        </Button>
        {canSave && (
          <Button size="sm" variant="secondary" icon="piggy" className={TALL_HIT} onClick={saveFor}>
            {t('car.saveFor')}
          </Button>
        )}
      </div>
    </div>
  )
}

function LogRow({ log }: { log: CarLog }) {
  const t = useT()
  const details = [
    formatDate(log.date, t.lang),
    log.odometer ? `${formatNumber(log.odometer, t.lang)} km` : undefined,
    log.kind === 'fuel' && log.litres ? t('car.litresShort', { n: formatNumber(log.litres, t.lang, log.litres % 1 ? 1 : 0) }) : undefined,
  ].filter(Boolean)
  return (
    <button
      type="button"
      onClick={() => nav.openSheet('carLog', { id: log.id })}
      className="press flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left"
    >
      <KindTile icon={LOG_ICON[log.kind]} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body text-ink">{log.note?.trim() || t(`car.log.${log.kind}`)}</span>
        <span className="tnum mt-0.5 block truncate text-footnote text-ink-3">{details.join(' · ')}</span>
      </span>
      <Money amount={log.cost} currency={log.currency} className="tnum shrink-0 text-body font-medium text-ink" />
    </button>
  )
}
