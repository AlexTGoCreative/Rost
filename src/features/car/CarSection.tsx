import { useMemo } from 'react'
import { Badge, Card, Empty, Icon, IconButton, IconTile, Money, Section, cx, useRelativeDays, useToday } from '@/ui'
import { useT } from '@/i18n'
import { nav } from '@/nav/nav'
import { useStore } from '@/store/store'
import type { CarDue, CarLog, Vehicle } from '@/lib/types'
import { carCosts, dueState, formatNumber, sortDues } from './calc'
import { useDueLabel } from './parts'

/** The car block on the Plans tab: one card per vehicle. */
export function CarSection() {
  const t = useT()
  const vehicles = useStore((s) => s.db.vehicles)
  const logs = useStore((s) => s.db.carLogs)
  const dues = useStore((s) => s.db.carDues)

  return (
    <Section
      title={t('car.title')}
      action={vehicles.length ? { label: t('common.add'), onClick: () => nav.openSheet('vehicle') } : undefined}
    >
      {vehicles.length === 0 ? (
        <Card padded={false}>
          <Empty
            className="!py-7"
            icon="car"
            title={t('car.emptyTitle')}
            text={t('car.emptyText')}
            action={{ label: t('car.addCar'), onClick: () => nav.openSheet('vehicle') }}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {vehicles.map((v) => (
            <VehicleCard
              key={v.id}
              vehicle={v}
              logs={logs.filter((l) => l.vehicleId === v.id)}
              dues={dues.filter((d) => d.vehicleId === v.id)}
            />
          ))}
        </div>
      )}
    </Section>
  )
}

function VehicleCard({ vehicle, logs, dues }: { vehicle: Vehicle; logs: CarLog[]; dues: CarDue[] }) {
  const t = useT()
  const settings = useStore((s) => s.settings)
  const ref = useToday()
  const relative = useRelativeDays()
  const dueLabel = useDueLabel()

  const total = useMemo(() => carCosts(logs, settings, ref).total, [logs, settings, ref])
  const next = useMemo(() => sortDues(dues).find((d) => d.dueDate), [dues])
  const state = next ? dueState({ ...next, dueOdometer: undefined }, undefined, ref) : 'ok'

  const details = [vehicle.plate, vehicle.odometer ? `${formatNumber(vehicle.odometer, t.lang)} km` : undefined].filter(Boolean)

  return (
    <div className="relative rounded-card bg-surface shadow-card">
      <button type="button" onClick={() => nav.push('car', { id: vehicle.id })} className="press block w-full rounded-card p-4 text-left">
        <span className="flex items-center gap-3 pr-12">
          <IconTile icon="car" tone="primary" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-headline font-semibold text-ink">{vehicle.name}</span>
            {details.length > 0 && <span className="tnum mt-0.5 block truncate text-footnote text-ink-3">{details.join(' · ')}</span>}
          </span>
        </span>

        <span className="mt-3.5 flex min-h-[44px] items-center gap-2.5 rounded-control bg-surface-2 px-3 py-2">
          {next ? (
            <>
              <Icon
                name={state === 'overdue' ? 'alert' : state === 'soon' ? 'clock' : 'calendar'}
                size={18}
                className={cx('shrink-0', state === 'overdue' ? 'text-negative' : state === 'soon' ? 'text-warning' : 'text-ink-3')}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-subhead font-medium text-ink">{dueLabel(next)}</span>
                <span className="block truncate text-footnote text-ink-3">{relative(next.dueDate!)}</span>
              </span>
              {state !== 'ok' && (
                <Badge tone={state === 'overdue' ? 'negative' : 'warning'} icon={state === 'overdue' ? 'alert' : 'clock'}>
                  {t(state === 'overdue' ? 'car.overdue' : 'car.soon')}
                </Badge>
              )}
            </>
          ) : (
            <>
              <Icon name="calendar" size={18} className="shrink-0 text-ink-3" />
              <span className="text-subhead text-ink-3">{t('car.noDues')}</span>
            </>
          )}
        </span>

        <span className="mt-3.5 flex items-baseline justify-between gap-3">
          <span className="text-footnote text-ink-3">{t('car.costYear', { year: ref.slice(0, 4) })}</span>
          <Money amount={total} className="tnum text-body font-semibold text-ink" />
        </span>
      </button>
      <IconButton
        icon="plus"
        label={t('car.addCost')}
        tone="filled"
        className="absolute top-3.5 right-3.5"
        onClick={() => nav.openSheet('carLog', { vehicleId: vehicle.id })}
      />
    </div>
  )
}
