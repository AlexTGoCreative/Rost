import { Fragment, useMemo, type ReactNode } from 'react'
import { cx, Group, Icon, IconTile, Money, Progress, Row, toast, useCategoryName, useDayLabel } from '@/ui'
import { currentT, useT } from '@/i18n'
import type { Account, AccountType, Category, ID, Recurring, Transaction } from '@/lib/types'
import { useStore } from '@/store/store'
import { deleteTransaction, payRecurring, skipRecurring } from '@/store/actions'
import { nav } from '@/nav/nav'
import { haptic } from '@/native/haptics'
import { budgetTone, groupByDay } from './calc'

export const ACCOUNT_ICON: Record<AccountType, string> = { cash: 'cash', card: 'card', savings: 'piggy' }

/** Stretches the hit area of a 36px control to 44px without changing its look. */
export const HIT = "relative before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']"

/**
 * Puts an element where a translated sentence has `{amount}`, so that the
 * amount still renders through <Money/> and word order follows the language.
 */
export function fillNode(template: string, node: ReactNode): ReactNode {
  const [before, after = ''] = template.split('{amount}')
  return (
    <>
      {before}
      {node}
      {after}
    </>
  )
}

/**
 * Like <Field/>, for controls made of several buttons (a category grid, a
 * segmented control, chips). Field is a <label>, and a tap on a label presses
 * the first button inside it; this one is a plain block.
 */
export function Block({
  label,
  error,
  hint,
  center,
  children,
  className,
}: {
  label?: string
  error?: string | false
  hint?: string
  center?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cx('mt-4 first:mt-0', className)}>
      {label && <p className="mb-1.5 px-1 text-footnote font-medium text-ink-2">{label}</p>}
      {children}
      {error ? (
        <p role="alert" className={cx('mt-1.5 flex items-center gap-1 px-1 text-footnote text-negative', center && 'justify-center')}>
          <Icon name="alert" size={14} />
          {error}
        </p>
      ) : (
        hint && <p className={cx('mt-1.5 px-1 text-footnote text-ink-3', center && 'text-center')}>{hint}</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- lookups

export interface Lookup {
  cat: (id: ID | undefined) => Category | undefined
  acc: (id: ID | undefined) => Account | undefined
  catName: (id: ID | undefined) => string
}

export function useLookup(): Lookup {
  const categories = useStore((s) => s.db.categories)
  const accounts = useStore((s) => s.db.accounts)
  const catName = useCategoryName()
  const maps = useMemo(
    () => ({
      cats: new Map(categories.map((c) => [c.id, c])),
      accs: new Map(accounts.map((a) => [a.id, a])),
    }),
    [categories, accounts],
  )
  return {
    cat: (id) => (id ? maps.cats.get(id) : undefined),
    acc: (id) => (id ? maps.accs.get(id) : undefined),
    catName,
  }
}

// ---------------------------------------------------------------- transactions

export function TxRow({ tx, look }: { tx: Transaction; look: Lookup }) {
  const t = useT()
  const open = () => nav.openSheet('tx', { id: tx.id })
  const account = look.acc(tx.accountId)?.name ?? ''

  if (tx.type === 'transfer') {
    const to = look.acc(tx.toAccountId)?.name ?? ''
    return (
      <Row
        icon={<IconTile icon="transfer" tone="neutral" />}
        title={tx.note || t('common.transfer')}
        subtitle={`${account} → ${to}`}
        right={<Money amount={tx.amount} currency={tx.currency} className="text-ink-2" />}
        onClick={open}
      />
    )
  }

  const cat = look.cat(tx.categoryId)
  const name = look.catName(tx.categoryId)
  return (
    <Row
      icon={cat ? <IconTile icon={cat.icon} color={cat.color} /> : <IconTile icon="tag" tone="neutral" />}
      title={tx.note || name}
      subtitle={tx.note ? `${name} · ${account}` : account}
      right={
        tx.type === 'income' ? (
          <Money amount={tx.amount} currency={tx.currency} colored sign />
        ) : (
          <Money amount={-tx.amount} currency={tx.currency} />
        )
      }
      onClick={open}
    />
  )
}

/** Transactions grouped by day. Expects the list sorted newest first. */
export function TxDays({ txs, totals }: { txs: Transaction[]; totals?: boolean }) {
  const settings = useStore((s) => s.settings)
  const look = useLookup()
  const dayLabel = useDayLabel()
  const groups = useMemo(() => groupByDay(txs, settings), [txs, settings])
  return (
    <>
      {groups.map((g, i) => (
        <Fragment key={g.date}>
          <div className={cx('mb-2 flex items-baseline justify-between gap-3 px-1', i > 0 && 'mt-5')}>
            <h3 className="text-footnote font-semibold text-ink-3 first-letter:uppercase">{dayLabel(g.date, { weekday: true })}</h3>
            {totals && <Money amount={g.net} sign className="text-footnote font-medium text-ink-3" />}
          </div>
          <Group>
            {g.items.map((tx) => (
              <TxRow key={tx.id} tx={tx} look={look} />
            ))}
          </Group>
        </Fragment>
      ))}
    </>
  )
}

// ---------------------------------------------------------------- budgets

/** A category with what was spent, and a bar against its budget when it has one. */
export function BudgetRow({
  category,
  name,
  spent,
  budget,
  onClick,
}: {
  category: Category | undefined
  name: string
  spent: number
  budget: number
  onClick?: () => void
}) {
  const t = useT()
  const ratio = budget > 0 ? spent / budget : 0
  const tone = budgetTone(ratio)
  const left = budget - spent
  const body = (
    <>
      {category ? <IconTile icon={category.icon} color={category.color} /> : <IconTile icon="tag" tone="neutral" />}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-body text-ink">{name}</span>
          <Money amount={spent} decimals="never" className="text-body font-medium text-ink" />
        </span>
        {budget > 0 ? (
          <>
            <Progress
              className="mt-2"
              value={ratio}
              color={tone ? undefined : category?.color}
              tone={tone}
              label={name}
            />
            <span className="mt-1.5 flex items-baseline justify-between gap-3 text-footnote text-ink-3">
              <span>{fillNode(t('money.ofAmount'), <Money amount={budget} decimals="never" />)}</span>
              <span className={cx(left < 0 && 'text-negative')}>
                {fillNode(t(left < 0 ? 'money.over' : 'money.left'), <Money amount={Math.abs(left)} decimals="never" />)}
              </span>
            </span>
          </>
        ) : (
          <span className="mt-0.5 block text-footnote text-ink-3">{t('money.noBudget')}</span>
        )}
      </span>
    </>
  )
  const cls = 'flex w-full items-start gap-3 px-4 py-3 text-left'
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(cls, 'press')}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}

// ---------------------------------------------------------------- recurring

/** Marks a bill paid (or an income received) and offers to undo it. */
export function markPaid(rec: Recurring) {
  const t = currentT()
  const before = new Set(useStore.getState().db.transactions.map((x) => x.id))
  payRecurring(rec.id)
  haptic('success')
  const created = useStore
    .getState()
    .db.transactions.filter((x) => x.recurringId === rec.id && !before.has(x.id))
    .map((x) => x.id)
  toast(t(rec.type === 'income' ? 'money.receivedToast' : 'money.paidToast', { title: rec.title }), {
    tone: 'success',
    action: {
      label: t('common.undo'),
      onClick: () => {
        created.forEach(deleteTransaction)
        useStore.getState().update('recurring', rec.id, { nextDate: rec.nextDate })
      },
    },
  })
}

export function markSkipped(rec: Recurring) {
  const t = currentT()
  skipRecurring(rec.id)
  toast(t('money.skippedToast', { title: rec.title }), {
    action: {
      label: t('common.undo'),
      onClick: () => useStore.getState().update('recurring', rec.id, { nextDate: rec.nextDate }),
    },
  })
}

// ---------------------------------------------------------------- small pieces

/** A single tappable line that invites a first step ("Add your first bill"). */
export function PromptRow({ icon = 'plus', label, onClick }: { icon?: string; label: string; onClick: () => void }) {
  return (
    <Group>
      <Row icon={<IconTile icon={icon} tone="primary" />} title={label} chevron onClick={onClick} />
    </Group>
  )
}
