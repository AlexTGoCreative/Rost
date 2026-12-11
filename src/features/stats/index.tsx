import { useMemo, useState, type ComponentType } from 'react'
import { Card, Empty, Group, IconButton, IconTile, Money, Progress, Row, Screen, Section, useCategoryName, useDayLabel, useMoney, useToday } from '@/ui'
import { useT } from '@/i18n'
import { formatMonthShort, formatPeriod, shiftPeriod } from '@/lib/dates'
import { categorySpend, cumulative, currentPeriod, forecast, lastPeriods, periodTotals, safeToSpend, toBase } from '@/store/finance'
import { useStore } from '@/store/store'
import { nav } from '@/nav/nav'
import { Columns, PaceChart, SegBar } from '@/charts'

const MAX_SLICES = 6

function StatsScreen() {
  const t = useT()
  const today = useToday()
  const money = useMoney()
  const dayLabel = useDayLabel()
  const categoryName = useCategoryName()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const [offset, setOffset] = useState(0)
  const [table, setTable] = useState(false)
  const base = settings.baseCurrency

  const now = useMemo(() => currentPeriod(settings, today), [settings, today])
  const period = useMemo(() => (offset ? shiftPeriod(now, offset, settings.monthStartDay) : now), [now, offset, settings.monthStartDay])
  const totals = useMemo(() => periodTotals(db, settings, period), [db, settings, period])
  const line = useMemo(() => cumulative(totals, period, today), [totals, period, today])
  const cats = useMemo(() => categorySpend(db, totals).filter((c) => c.spent > 0), [db, totals])
  const months = useMemo(() => lastPeriods(db, settings, 6, today), [db, settings, today])
  const budget = useMemo(() => {
    const s = safeToSpend(db, settings, today)
    return s.known && s.basis !== 'income' ? s.budget : undefined
  }, [db, settings, today])
  const biggest = useMemo(
    () =>
      db.transactions
        .filter((x) => x.type === 'expense' && x.date >= period.start && x.date <= period.end)
        .map((x) => ({ tx: x, base: toBase(x.amount, x.currency, settings) }))
        .sort((a, b) => b.base - a.base)
        .slice(0, 5),
    [db.transactions, period, settings],
  )
  const fc = useMemo(() => forecast(db, settings, 30, today), [db, settings, today])
  const hasRecurring = db.recurring.some((r) => !r.paused)
  const low = fc.reduce((m, p) => (p.balance < m.balance ? p : m), fc[0])

  // Top categories keep their own colour; the tail folds into one neutral "other".
  const top = cats.slice(0, MAX_SLICES)
  const rest = cats.slice(MAX_SLICES).reduce((s, c) => s + c.spent, 0)
  const segments = [
    ...top.map((c) => ({ key: c.id, value: c.spent, color: c.category?.color as number | undefined, label: categoryName(c.id) })),
    ...(rest > 0 ? [{ key: 'other', value: rest, color: undefined, label: t('stats.other') }] : []),
  ]
  const elapsed = Math.max(1, line.length)
  const pct = totals.income > 0 ? Math.round((Math.abs(totals.net) / totals.income) * 100) : null

  return (
    <Screen title={t('stats.title')} pushed>
      <div className="flex items-center justify-between">
        <IconButton icon="left" label={t('stats.prev')} tone="filled" onClick={() => setOffset(offset - 1)} />
        <p className="text-headline font-semibold text-ink">{formatPeriod(period, t.lang)}</p>
        <IconButton icon="right" label={t('stats.next')} tone="filled" onClick={() => setOffset(Math.min(0, offset + 1))} className={offset === 0 ? 'opacity-30' : ''} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          { label: t('stats.spent'), value: totals.expense },
          { label: t('stats.income'), value: totals.income },
          { label: t('stats.net'), value: totals.net, colored: true },
        ].map((tile) => (
          <div key={tile.label} className="min-w-0 rounded-[18px] bg-surface px-3 py-3 shadow-card">
            <span className="block truncate text-caption text-ink-3">{tile.label}</span>
            <Money amount={tile.value} currency={base} decimals="never" compact colored={tile.colored} className="mt-0.5 block truncate text-headline font-semibold text-ink" />
          </div>
        ))}
      </div>
      {pct !== null && totals.count > 0 && (
        <p className="mt-2 px-1 text-footnote text-ink-3">{t(totals.net >= 0 ? 'stats.saved' : 'stats.overspent', { pct })}</p>
      )}

      {totals.count === 0 ? (
        <Card padded={false} className="mt-6">
          <Empty icon="chart" title={t('stats.empty')} text={t('stats.emptyText')} />
        </Card>
      ) : (
        <>
          <Section title={t('stats.paceTitle')}>
            <Card>
              <div className="mb-3 flex justify-between text-footnote text-ink-3">
                <span>
                  {t('stats.perDay')}: <Money amount={Math.round(totals.expense / elapsed)} currency={base} decimals="never" className="font-semibold text-ink-2" />
                </span>
                <span>
                  {t('stats.entries')}: <span className="font-semibold text-ink-2">{totals.count}</span>
                </span>
              </div>
              <PaceChart values={line} days={period.days} budget={offset === 0 ? budget : undefined} start={period.start} currency={base} />
            </Card>
          </Section>

          {cats.length > 0 && (
            <Section title={t('stats.byCategory')}>
              <Card padded={false}>
                <div className="px-4 pt-4">
                  <SegBar segments={segments} />
                </div>
                <div className="[&>*+*]:border-t [&>*+*]:border-line">
                  {cats.map((c) => (
                    <Row
                      key={c.id}
                      onClick={() => nav.push('transactions', { categoryId: c.id })}
                      icon={<IconTile icon={c.category?.icon ?? 'dots'} color={c.category?.color ?? 6} />}
                      title={categoryName(c.id)}
                      below={<Progress value={cats[0].spent ? c.spent / cats[0].spent : 0} color={c.category?.color ?? 6} className="mt-1.5 !h-1.5" label={categoryName(c.id)} />}
                      right={<Money amount={c.spent} currency={base} decimals="never" className="inline-block min-w-[5.5rem]" />}
                      rightSub={`${Math.round(c.share * 100)}%`}
                    />
                  ))}
                </div>
              </Card>
            </Section>
          )}

          {biggest.length > 0 && (
            <Section title={t('stats.biggest')}>
              <Group>
                {biggest.map(({ tx }) => {
                  const cat = db.categories.find((c) => c.id === tx.categoryId)
                  return (
                    <Row
                      key={tx.id}
                      onClick={() => nav.openSheet('tx', { id: tx.id })}
                      icon={<IconTile icon={cat?.icon ?? 'dots'} color={cat?.color ?? 6} />}
                      title={tx.note || categoryName(tx.categoryId)}
                      subtitle={[tx.note ? categoryName(tx.categoryId) : null, dayLabel(tx.date)].filter(Boolean).join(' · ')}
                      right={<Money amount={-tx.amount} currency={tx.currency} />}
                    />
                  )
                })}
              </Group>
            </Section>
          )}
        </>
      )}

      <Section title={t('stats.months')} action={{ label: t(table ? 'stats.hideTable' : 'stats.showTable'), onClick: () => setTable(!table) }}>
        <Card>
          <Columns
            series={[t('stats.spent'), t('stats.income')]}
            currency={base}
            groups={months.map((m) => ({
              label: formatMonthShort(m.period.start, t.lang),
              title: formatPeriod(m.period, t.lang),
              values: [m.expense, m.income],
            }))}
          />
          {table && (
            <table className="mt-4 w-full border-t border-line text-footnote">
              <thead>
                <tr className="text-ink-3">
                  <th scope="col" className="py-2 text-left font-medium">{t('stats.period')}</th>
                  <th scope="col" className="py-2 text-right font-medium">{t('stats.spent')}</th>
                  <th scope="col" className="py-2 text-right font-medium">{t('stats.income')}</th>
                  <th scope="col" className="py-2 text-right font-medium">{t('stats.net')}</th>
                </tr>
              </thead>
              <tbody className="tnum">
                {[...months].reverse().map((m) => (
                  <tr key={m.period.start} className="border-t border-line text-ink-2">
                    <th scope="row" className="py-2 text-left font-normal">{formatPeriod(m.period, t.lang)}</th>
                    <td className="amount py-2 text-right">{money(m.expense, base, { decimals: 'never' })}</td>
                    <td className="amount py-2 text-right">{money(m.income, base, { decimals: 'never' })}</td>
                    <td className="amount py-2 text-right font-semibold text-ink">{money(m.income - m.expense, base, { decimals: 'never', sign: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </Section>

      <Section title={t('stats.forecast')}>
        <Card>
          {hasRecurring ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: t('stats.forecastNow'), value: fc[0].balance, sub: '' },
                  { label: t('stats.forecastLow'), value: low.balance, sub: dayLabel(low.date) },
                  { label: t('stats.forecastThen'), value: fc[fc.length - 1].balance, sub: '' },
                ].map((x) => (
                  <div key={x.label} className="min-w-0">
                    <span className="block truncate text-caption text-ink-3">{x.label}</span>
                    <Money amount={x.value} currency={base} decimals="never" compact className={`block truncate text-headline font-semibold ${x.value < 0 ? 'text-negative' : 'text-ink'}`} />
                    {x.sub && <span className="block truncate text-caption text-ink-3">{x.sub}</span>}
                  </div>
                ))}
              </div>
              <p className="mt-3 text-footnote text-ink-3">{t('stats.forecastText')}</p>
            </>
          ) : (
            <p className="py-2 text-subhead text-ink-3">{t('stats.forecastNone')}</p>
          )}
        </Card>
      </Section>
    </Screen>
  )
}

export const routes: Record<string, ComponentType<any>> = { stats: StatsScreen }
export const sheets: Record<string, ComponentType<any>> = {}
