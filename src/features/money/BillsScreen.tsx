import { useMemo } from 'react'
import {
  Badge,
  Button,
  Card,
  cx,
  Empty,
  Group,
  IconButton,
  IconTile,
  Money,
  Screen,
  Section,
  useRelativeDays,
  useToday,
} from '@/ui'
import { useT } from '@/i18n'
import { formatDate } from '@/lib/dates'
import type { Recurring } from '@/lib/types'
import { useStore } from '@/store/store'
import { nav } from '@/nav/nav'
import { monthlyRecurring } from './calc'
import { HIT, markPaid, markSkipped, useLookup } from './shared'

const byDate = (a: Recurring, b: Recurring) =>
  Number(!!a.paused) - Number(!!b.paused) || a.nextDate.localeCompare(b.nextDate) || a.title.localeCompare(b.title)

export function BillsScreen() {
  const t = useT()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const today = useToday()
  const rel = useRelativeDays()
  const look = useLookup()

  const bills = useMemo(() => db.recurring.filter((r) => r.type === 'expense').sort(byDate), [db.recurring])
  const incomes = useMemo(() => db.recurring.filter((r) => r.type === 'income').sort(byDate), [db.recurring])
  const cost = useMemo(() => monthlyRecurring(db, settings, 'expense'), [db, settings])
  const income = useMemo(() => monthlyRecurring(db, settings, 'income'), [db, settings])
  const add = (type: Recurring['type']) => nav.openSheet('recurring', { preset: { type } })

  const item = (rec: Recurring) => {
    const cat = look.cat(rec.categoryId)
    const late = !rec.paused && rec.nextDate < today
    const isIncome = rec.type === 'income'
    return (
      <div key={rec.id} className={cx('px-4 pt-1.5', rec.paused ? 'pb-1.5' : 'pb-3.5')}>
        <button
          type="button"
          onClick={() => nav.openSheet('recurring', { id: rec.id })}
          className="press flex min-h-[52px] w-full items-center gap-3 text-left"
        >
          {cat ? (
            <IconTile icon={cat.icon} color={rec.paused ? undefined : cat.color} tone={rec.paused ? 'neutral' : undefined} />
          ) : (
            <IconTile icon={isIncome ? 'in' : 'receipt'} tone="neutral" />
          )}
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className={cx('min-w-0 truncate text-body', rec.paused ? 'text-ink-2' : 'text-ink')}>{rec.title}</span>
              {late && (
                <Badge tone={isIncome ? 'warning' : 'negative'} className="shrink-0">
                  {t('common.overdue')}
                </Badge>
              )}
              {rec.paused && <Badge className="shrink-0">{t('money.paused')}</Badge>}
            </span>
            <span className="mt-0.5 block truncate text-footnote text-ink-3">
              {t(`common.freq.${rec.frequency}`)}
              {!rec.paused && ` · ${formatDate(rec.nextDate, t.lang)}`}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <Money
              amount={isIncome ? rec.amount : -rec.amount}
              currency={rec.currency}
              colored={isIncome && !rec.paused}
              sign={isIncome}
              className={cx('block text-body font-medium', rec.paused ? 'text-ink-2' : 'text-ink')}
            />
            {!rec.paused && (
              <span className={cx('mt-0.5 block text-footnote', late && !isIncome ? 'text-negative' : 'text-ink-3')}>{rel(rec.nextDate)}</span>
            )}
          </span>
        </button>
        {!rec.paused && (
          <div className="mt-1.5 flex gap-2 pl-[52px]">
            <Button size="sm" variant="soft" icon="check" className={HIT} onClick={() => markPaid(rec)}>
              {t(isIncome ? 'money.received' : 'money.paid')}
            </Button>
            <Button size="sm" variant="secondary" className={HIT} onClick={() => markSkipped(rec)}>
              {t('common.skip')}
            </Button>
          </div>
        )}
      </div>
    )
  }

  return (
    <Screen
      pushed
      title={t('money.bills')}
      right={<IconButton icon="plus" tone="primary" size={24} label={t('money.addBill')} onClick={() => add('expense')} />}
    >
      {db.recurring.length === 0 ? (
        <Card padded={false}>
          <Empty
            icon="receipt"
            title={t('money.noBills')}
            text={t('money.noBillsText')}
            action={{ label: t('money.addBill'), onClick: () => add('expense') }}
          />
        </Card>
      ) : (
        <>
          <Card>
            <p className="text-footnote text-ink-3">{t('money.monthlyCost')}</p>
            <Money amount={cost} decimals="never" className="mt-0.5 block text-large font-bold tracking-tight text-ink" />
            {income > 0 && (
              <p className="mt-3 flex items-baseline justify-between gap-3 border-t border-line pt-3 text-subhead text-ink-3">
                <span>{t('money.monthlyIncome')}</span>
                <Money amount={income} decimals="never" className="font-semibold text-ink" />
              </p>
            )}
          </Card>

          {bills.length > 0 && (
            <Section title={t('money.billsGroup')}>
              <Group>{bills.map(item)}</Group>
            </Section>
          )}

          {incomes.length > 0 && (
            <Section title={t('money.incomeGroup')}>
              <Group>{incomes.map(item)}</Group>
            </Section>
          )}

          <Button variant="soft" full icon="plus" className="mt-5" onClick={() => add('expense')}>
            {t('money.addBill')}
          </Button>
        </>
      )}
    </Screen>
  )
}
