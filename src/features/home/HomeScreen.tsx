import { useMemo } from 'react'
import { Badge, Button, Card, Empty, Group, IconButton, IconTile, Money, Progress, Ring, Row, Screen, Section, useCategoryName, useDayLabel, useMoney, useToday } from '@/ui'
import { useT } from '@/i18n'
import { addDays, daysBetween, formatLongDate, formatPeriod } from '@/lib/dates'
import { agenda } from '@/store/agenda'
import { cumulative, goalPlan, openGoals, periodTotals, safeToSpend, totalBalance, totalSetAside, tripStatus } from '@/store/finance'
import { useStore } from '@/store/store'
import { nav } from '@/nav/nav'
import { PaceChart } from '@/charts'
import { AgendaRow } from './AgendaRow'

export function HomeScreen() {
  const t = useT()
  const today = useToday()
  const money = useMoney()
  const dayLabel = useDayLabel()
  const categoryName = useCategoryName()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)

  const safe = useMemo(() => safeToSpend(db, settings, today), [db, settings, today])
  const totals = useMemo(() => periodTotals(db, settings, safe.period), [db, settings, safe.period])
  const line = useMemo(() => cumulative(totals, safe.period, today), [totals, safe.period, today])
  const balance = useMemo(() => totalBalance(db, settings), [db, settings])
  const aside = useMemo(() => totalSetAside(db, settings), [db, settings])
  const upcoming = useMemo(
    () => agenda(db, today, addDays(today, 7), true).filter((i) => !(i.kind === 'task' && i.done) && i.kind !== 'income'),
    [db, today],
  )
  const goals = useMemo(
    () =>
      openGoals(db)
        .map((g) => ({ goal: g, plan: goalPlan(db, g, safe.period, today) }))
        .sort((a, b) => (a.goal.deadline ?? '9999').localeCompare(b.goal.deadline ?? '9999'))
        .slice(0, 3),
    [db, safe.period, today],
  )
  const recent = useMemo(
    () => [...db.transactions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 4),
    [db.transactions],
  )
  const trip = useMemo(
    () =>
      db.trips
        .filter((x) => tripStatus(x, today) !== 'past' && daysBetween(today, x.start) <= 45)
        .sort((a, b) => a.start.localeCompare(b.start))[0],
    [db.trips, today],
  )

  const hasData = db.transactions.length + db.notes.length + db.tasks.length + db.goals.length > 5
  const backupAge = settings.lastBackupAt ? Math.floor((Date.now() - settings.lastBackupAt) / 86_400_000) : null
  const backupDue = hasData && (backupAge === null || backupAge >= 30)

  const elapsed = line.length
  const evenPace = safe.known && elapsed ? Math.round((safe.budget * elapsed) / safe.period.days) : 0
  const paceDiff = evenPace - totals.expense
  const over = safe.todayLeft < 0
  const base = settings.baseCurrency

  return (
    <Screen
      title={t('common.tab.home')}
      eyebrow={formatLongDate(today, t.lang)}
      right={
        <>
          <IconButton
            icon={settings.hideAmounts ? 'eyeoff' : 'eye'}
            label={settings.hideAmounts ? t('common.showAmounts') : t('common.hideAmounts')}
            onClick={() => setSettings({ hideAmounts: !settings.hideAmounts })}
          />
          <IconButton icon="settings" label={t('home.settings')} onClick={() => nav.push('settings')} />
        </>
      }
    >
      {/* The one number the screen leads with. */}
      <Card onClick={() => nav.push('budget')} className="!p-5">
        {safe.known ? (
          <>
            <p className="text-subhead font-medium text-ink-2">{over ? t('home.safeOver') : t('home.safeTitle')}</p>
            <p className="mt-1">
              <Money
                amount={Math.abs(safe.todayLeft)}
                currency={base}
                decimals="never"
                className={`text-hero font-bold tracking-tight ${over ? 'text-negative' : 'text-ink'}`}
              />
            </p>
            <p className="mt-2 text-footnote text-ink-3">
              {safe.left >= 0
                ? t('home.safeSub', {
                    perDay: money(safe.perDay, base, { decimals: 'never' }),
                    left: money(Math.max(0, safe.left), base, { decimals: 'never' }),
                    days: t.n('home.safeDays', safe.daysLeft),
                  })
                : t('home.safeSubOver', { amount: money(-safe.left, base, { decimals: 'never' }) })}
            </p>
            <Progress
              className="mt-4"
              value={safe.budget > 0 ? safe.spent / safe.budget : 0}
              tone={safe.spent > safe.budget ? 'negative' : safe.spent > safe.budget * 0.85 ? 'warning' : 'primary'}
              label={t('home.paceTitle')}
            />
            <div className="mt-2 flex justify-between text-caption text-ink-3">
              <span>
                {t('home.spentToday')}: <Money amount={safe.spentToday} currency={base} decimals="never" className="font-semibold text-ink-2" />
              </span>
              <span>{formatPeriod(safe.period, t.lang)}</span>
            </div>
          </>
        ) : (
          <>
            <p className="text-subhead font-medium text-ink-2">{t('home.safeTitle')}</p>
            <p className="mt-2 text-body text-ink">{t('home.safeSetup')}</p>
            <span className="mt-4 inline-flex min-h-[40px] items-center rounded-[14px] bg-primary-soft px-4 text-subhead font-semibold text-primary">
              {t('home.safeSetupAction')}
            </span>
          </>
        )}
      </Card>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          { label: t('home.balance'), value: balance, go: () => nav.push('accounts') },
          { label: t('home.setAside'), value: aside, go: () => nav.setTab('plans') },
          { label: t('home.free'), value: balance - aside, go: () => nav.setTab('money') },
        ].map((tile) => (
          <button key={tile.label} type="button" onClick={tile.go} className="press min-w-0 rounded-[18px] bg-surface px-3 py-3 text-left shadow-card">
            <span className="block truncate text-caption text-ink-3">{tile.label}</span>
            <Money amount={tile.value} currency={base} decimals="never" compact className="mt-0.5 block truncate text-headline font-semibold text-ink" />
          </button>
        ))}
      </div>

      {trip && (
        <Card onClick={() => nav.push('trip', { id: trip.id })} className="mt-3 flex items-center gap-3">
          <IconTile icon="plane" color={3} size="lg" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-headline font-semibold text-ink">{trip.name}</span>
            <span className="block text-footnote text-ink-3">
              {tripStatus(trip, today) === 'ongoing'
                ? t('home.tripNow', { day: daysBetween(trip.start, today) + 1, total: daysBetween(trip.start, trip.end) + 1 })
                : daysBetween(today, trip.start) === 0
                  ? t('home.tripToday')
                  : t.n('home.tripIn', daysBetween(today, trip.start))}
            </span>
          </span>
        </Card>
      )}

      <Section title={t('home.paceTitle')} action={{ label: t('common.more'), onClick: () => nav.push('stats') }}>
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="whitespace-nowrap">
              <Money amount={totals.expense} currency={base} decimals="never" className="text-title font-bold text-ink" />
              {safe.known && <span className="ml-1.5 text-footnote text-ink-3">{t('home.paceOf', { budget: money(safe.budget, base, { decimals: 'never' }) })}</span>}
            </p>
            {safe.known && elapsed > 0 && totals.expense > 0 && (
              <Badge tone={paceDiff >= 0 ? 'positive' : 'warning'} icon={paceDiff >= 0 ? 'ok' : 'alert'}>
                {t(paceDiff >= 0 ? 'home.paceAhead' : 'home.paceBehind', { amount: money(Math.abs(paceDiff), base, { decimals: 'never' }) })}
              </Badge>
            )}
          </div>
          {totals.expense > 0 ? (
            <PaceChart values={line} days={safe.period.days} budget={safe.known ? safe.budget : undefined} start={safe.period.start} currency={base} />
          ) : (
            <p className="py-6 text-center text-subhead text-ink-3">{t('home.paceEmpty')}</p>
          )}
        </Card>
      </Section>

      <Section title={t('home.upcoming')} action={{ label: t('common.seeAll'), onClick: () => nav.setTab('agenda') }}>
        {upcoming.length ? (
          <Group>
            {upcoming.slice(0, 5).map((item) => (
              <AgendaRow key={item.key} item={item} />
            ))}
          </Group>
        ) : (
          <Card>
            <p className="py-2 text-center text-subhead text-ink-3">{t('home.upcomingEmpty')}</p>
          </Card>
        )}
      </Section>

      <Section title={t('home.goals')} action={goals.length ? { label: t('common.seeAll'), onClick: () => nav.setTab('plans') } : undefined}>
        {goals.length ? (
          <Group>
            {goals.map(({ goal, plan }) => (
              <Row
                key={goal.id}
                onClick={() => nav.push('goal', { id: goal.id })}
                icon={
                  <Ring value={plan.progress} size={44} stroke={5} color={goal.color}>
                    {Math.round(plan.progress * 100)}
                  </Ring>
                }
                title={goal.name}
                subtitle={
                  plan.done
                    ? undefined
                    : plan.perMonth
                      ? t('common.perMonth', { amount: money(plan.perMonth, goal.currency, { decimals: 'never' }) })
                      : undefined
                }
                right={<Money amount={plan.saved} currency={goal.currency} decimals="never" />}
                rightSub={<Money amount={goal.target} currency={goal.currency} decimals="never" />}
              />
            ))}
          </Group>
        ) : (
          <Card padded={false}>
            <Empty icon="target" title={t('home.goalsEmptyTitle')} text={t('home.goalsEmptyText')} action={{ label: t('home.goalsAdd'), onClick: () => nav.openSheet('goal') }} className="!py-7" />
          </Card>
        )}
      </Section>

      <Section title={t('home.recent')} action={recent.length ? { label: t('common.seeAll'), onClick: () => nav.push('transactions') } : undefined}>
        {recent.length ? (
          <Group>
            {recent.map((tx) => {
              const cat = db.categories.find((c) => c.id === tx.categoryId)
              return (
                <Row
                  key={tx.id}
                  onClick={() => nav.openSheet('tx', { id: tx.id })}
                  icon={tx.type === 'transfer' ? <IconTile icon="transfer" tone="neutral" /> : <IconTile icon={cat?.icon ?? 'dots'} color={cat?.color ?? 6} />}
                  title={tx.note || (tx.type === 'transfer' ? t('common.transfer') : categoryName(tx.categoryId))}
                  subtitle={[tx.type === 'transfer' ? null : tx.note ? categoryName(tx.categoryId) : null, dayLabel(tx.date)].filter(Boolean).join(' · ')}
                  right={
                    <Money
                      amount={tx.type === 'expense' ? -tx.amount : tx.amount}
                      currency={tx.currency}
                      colored={tx.type === 'income'}
                      sign={tx.type === 'income'}
                    />
                  }
                />
              )
            })}
          </Group>
        ) : (
          <Card padded={false}>
            <Empty icon="sparkles" title={t('home.recentEmptyTitle')} text={t('home.recentEmptyText')} action={{ label: t('home.recentAdd'), onClick: () => nav.openSheet('quick') }} className="!py-7" />
          </Card>
        )}
      </Section>

      {backupDue && (
        <Section>
          <Card className="flex items-start gap-3">
            <IconTile icon="shield" tone="warning" />
            <div className="min-w-0 flex-1">
              <p className="text-headline font-semibold text-ink">{t('home.backupTitle')}</p>
              <p className="mt-0.5 text-footnote text-ink-3">
                {backupAge === null ? t('home.backupNever') : t.n('home.backupAgo', backupAge)}. {t('home.backupText')}
              </p>
              <Button variant="soft" size="sm" className="mt-3" icon="download" onClick={() => nav.push('settings')}>
                {t('home.backupAction')}
              </Button>
            </div>
          </Card>
        </Section>
      )}
    </Screen>
  )
}
