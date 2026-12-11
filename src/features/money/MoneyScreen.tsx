import { useMemo, useState } from 'react'
import {
  Badge,
  Button,
  Card,
  cx,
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
  useCategoryName,
  useRelativeDays,
  useToday,
} from '@/ui'
import { useT } from '@/i18n'
import { formatPeriod, shiftPeriod } from '@/lib/dates'
import type { TxType } from '@/lib/types'
import { useStore } from '@/store/store'
import { accountBalance, categorySpend, currentPeriod, periodTotals, safeToSpend, totalBalance } from '@/store/finance'
import { nav } from '@/nav/nav'
import { budgetTone, sortTx, upcomingRecurring } from './calc'
import { ACCOUNT_ICON, BudgetRow, fillNode, HIT, markPaid, PromptRow, TxDays, useLookup } from './shared'

const QUICK: { type: TxType; icon: string }[] = [
  { type: 'expense', icon: 'out' },
  { type: 'income', icon: 'in' },
  { type: 'transfer', icon: 'transfer' },
]

export function MoneyScreen() {
  const t = useT()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const today = useToday()
  const rel = useRelativeDays()
  const catName = useCategoryName()
  const look = useLookup()
  const [offset, setOffset] = useState(0)

  const current = useMemo(() => currentPeriod(settings, today), [settings, today])
  const period = useMemo(
    () => (offset === 0 ? current : shiftPeriod(current, offset, settings.monthStartDay)),
    [current, offset, settings.monthStartDay],
  )
  const totals = useMemo(() => periodTotals(db, settings, period), [db, settings, period])
  const currentTotals = useMemo(() => periodTotals(db, settings, current), [db, settings, current])
  const safe = useMemo(() => safeToSpend(db, settings, today), [db, settings, today])

  const accounts = useMemo(
    () => db.accounts.filter((a) => !a.archived).map((a) => ({ account: a, balance: accountBalance(db, a, settings) })),
    [db, settings],
  )
  const total = useMemo(() => totalBalance(db, settings), [db, settings])
  const upcoming = useMemo(() => upcomingRecurring(db, settings, today).slice(0, 4), [db, settings, today])
  const budgets = useMemo(
    () =>
      categorySpend(db, currentTotals)
        .filter((c) => c.budget > 0 && c.category)
        .slice(0, 4),
    [db, currentTotals],
  )
  const recent = useMemo(() => sortTx(db.transactions).slice(0, 8), [db.transactions])

  const showMeter = offset === 0 && safe.known
  const ratio = showMeter && safe.budget > 0 ? safe.spent / safe.budget : 0
  const tone = budgetTone(ratio)
  const leftOfBudget = safe.budget - safe.spent

  return (
    <Screen
      title={t('common.tab.money')}
      right={<IconButton icon="chart" label={t('money.stats')} onClick={() => nav.push('stats')} />}
    >
      {/* period */}
      <Card className="!pt-2">
        <div className="-mx-2 flex items-center justify-between">
          <button
            type="button"
            aria-label={t('money.prevPeriod')}
            onClick={() => setOffset(offset - 1)}
            className="press grid h-11 w-11 place-items-center rounded-full text-ink-2"
          >
            <Icon name="left" size={20} />
          </button>
          <p className="min-w-0 truncate text-subhead font-semibold text-ink">{formatPeriod(period, t.lang)}</p>
          <button
            type="button"
            aria-label={t('money.nextPeriod')}
            disabled={offset >= 0}
            onClick={() => setOffset(Math.min(0, offset + 1))}
            className="press grid h-11 w-11 place-items-center rounded-full text-ink-2 disabled:opacity-25"
          >
            <Icon name="right" size={20} />
          </button>
        </div>

        <p className="mt-1 text-footnote text-ink-3">{t('money.spent')}</p>
        <Money amount={totals.expense} className="block text-large font-bold tracking-tight text-ink" />

        {showMeter && (
          <div className="mt-3">
            <Progress value={ratio} tone={tone ?? 'primary'} className="!h-1.5" label={t('money.budget')} />
            <div className="mt-2 flex items-baseline justify-between gap-3 text-footnote text-ink-3">
              <span>{fillNode(t('money.usedOf', { percent: Math.round(ratio * 100) }), <Money amount={safe.budget} decimals="never" />)}</span>
              <span className={cx(tone === 'negative' && 'text-negative', tone === 'warning' && 'text-warning')}>
                {fillNode(
                  t(leftOfBudget < 0 ? 'money.over' : 'money.left'),
                  <Money amount={Math.abs(leftOfBudget)} decimals="never" />,
                )}
              </span>
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3.5">
          <div className="min-w-0">
            <p className="text-footnote text-ink-3">{t('money.incomes')}</p>
            <Money amount={totals.income} className="mt-0.5 block text-headline font-semibold text-ink" />
          </div>
          <div className="min-w-0">
            <p className="text-footnote text-ink-3">{t('money.net')}</p>
            <Money amount={totals.net} colored sign className="mt-0.5 block text-headline font-semibold text-ink" />
          </div>
        </div>
      </Card>

      {/* quick add */}
      <div className="mt-3 grid grid-cols-3 gap-3">
        {QUICK.map((q) => (
          <button
            key={q.type}
            type="button"
            onClick={() => nav.openSheet('tx', { preset: { type: q.type } })}
            className="press press-scale flex min-w-0 flex-col items-center gap-2 rounded-card bg-surface px-2 py-3.5 shadow-card"
          >
            <IconTile icon={q.icon} tone="primary" />
            <span className="max-w-full truncate text-subhead font-medium text-ink">{t(`common.${q.type}`)}</span>
          </button>
        ))}
      </div>

      {/* accounts */}
      <Section title={t('money.accounts')} action={{ label: t('common.seeAll'), onClick: () => nav.push('accounts') }}>
        {accounts.length === 0 ? (
          <PromptRow label={t('money.addAccount')} onClick={() => nav.openSheet('account')} />
        ) : (
          <>
            <div className="scroll-x -mx-4 flex gap-3 px-4 pb-1">
              {accounts.map(({ account, balance }) => (
                <button
                  key={account.id}
                  type="button"
                  onClick={() => nav.openSheet('account', { id: account.id })}
                  className="press flex w-[156px] shrink-0 flex-col rounded-card bg-surface p-3.5 text-left shadow-card"
                >
                  <IconTile icon={ACCOUNT_ICON[account.type]} tone="neutral" size="sm" />
                  <span className="mt-3 block w-full truncate text-footnote text-ink-3">{account.name}</span>
                  <Money
                    amount={balance}
                    currency={account.currency}
                    className={cx('mt-0.5 block text-headline font-semibold', balance < 0 ? 'text-negative' : 'text-ink')}
                  />
                </button>
              ))}
            </div>
            <p className="mt-2 flex items-baseline justify-between px-1 text-subhead text-ink-3">
              <span>{t('common.total')}</span>
              <Money amount={total} className="font-semibold text-ink" />
            </p>
          </>
        )}
      </Section>

      {/* bills: without any recurring item the section shrinks to a one-line prompt */}
      <Section
        title={db.recurring.length > 0 ? t('money.upcoming') : undefined}
        action={db.recurring.length > 0 ? { label: t('common.seeAll'), onClick: () => nav.push('bills') } : undefined}
      >
        {db.recurring.length === 0 ? (
          <PromptRow icon="receipt" label={t('money.addFirstBill')} onClick={() => nav.openSheet('recurring')} />
        ) : upcoming.length === 0 ? (
          <Card>
            <p className="text-subhead text-ink-3">{t('money.nothingDue')}</p>
          </Card>
        ) : (
          <Group>
            {upcoming.map(({ rec, date, overdue }) => {
              const cat = look.cat(rec.categoryId)
              return (
                <div key={rec.id} className="flex items-center gap-2 pr-3">
                  <button
                    type="button"
                    onClick={() => nav.openSheet('recurring', { id: rec.id })}
                    className="press flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left"
                  >
                    {cat ? (
                      <IconTile icon={cat.icon} color={cat.color} />
                    ) : (
                      <IconTile icon={rec.type === 'income' ? 'in' : 'receipt'} tone="neutral" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body text-ink">{rec.title}</span>
                      <span className="mt-0.5 flex items-center text-footnote text-ink-3">
                        {overdue ? <Badge tone={rec.type === 'income' ? 'warning' : 'negative'}>{t('common.overdue')}</Badge> : rel(date)}
                      </span>
                    </span>
                    <Money
                      amount={rec.type === 'income' ? rec.amount : -rec.amount}
                      currency={rec.currency}
                      colored={rec.type === 'income'}
                      sign={rec.type === 'income'}
                      className="shrink-0 text-body font-medium text-ink"
                    />
                  </button>
                  <Button size="sm" variant="soft" className={HIT} onClick={() => markPaid(rec)}>
                    {t(rec.type === 'income' ? 'money.received' : 'money.paid')}
                  </Button>
                </div>
              )
            })}
          </Group>
        )}
      </Section>

      {/* budgets */}
      <Section title={t('money.budgets')} action={{ label: t('common.seeAll'), onClick: () => nav.push('budget') }}>
        {budgets.length === 0 ? (
          <PromptRow icon="gauge" label={t('money.setBudgets')} onClick={() => nav.push('budget')} />
        ) : (
          <Group>
            {budgets.map((b) => (
              <BudgetRow
                key={b.id}
                category={b.category}
                name={catName(b.id)}
                spent={b.spent}
                budget={b.budget}
                onClick={() => nav.push('transactions', { categoryId: b.id })}
              />
            ))}
          </Group>
        )}
      </Section>

      {/* recent */}
      <Section
        title={t('money.recent')}
        action={recent.length > 0 ? { label: t('common.seeAll'), onClick: () => nav.push('transactions') } : undefined}
      >
        {recent.length === 0 ? (
          <Card padded={false}>
            <Empty
              icon="receipt"
              title={t('money.noTx')}
              text={t('money.noTxText')}
              action={{ label: t('money.addExpense'), onClick: () => nav.openSheet('tx', { preset: { type: 'expense' } }) }}
            />
          </Card>
        ) : (
          <TxDays txs={recent} />
        )}
      </Section>

      {/* manage */}
      <Section title={t('money.manage')}>
        <Group>
          <Row icon={<IconTile icon="tag" tone="neutral" />} title={t('money.categories')} chevron onClick={() => nav.push('categories')} />
          <Row icon={<IconTile icon="receipt" tone="neutral" />} title={t('money.bills')} chevron onClick={() => nav.push('bills')} />
        </Group>
      </Section>
    </Screen>
  )
}
