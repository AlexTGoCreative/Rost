import { Fragment, type ReactNode } from 'react'
import { Badge, cx, Icon, IconTile, Money, Ring, slotColor, useRelativeDays } from '@/ui'
import { useT } from '@/i18n'
import { daysBetween, formatDate, toISO, today } from '@/lib/dates'
import type { Goal, ISODate, Priority, Wish } from '@/lib/types'
import type { WishOutlook } from '@/store/finance'
import { haptic } from '@/native/haptics'
import type { GoalState, GoalView } from './logic'

/** A translated sentence with components (an amount, usually) in place of its {placeholders}. */
export function Fill({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return (
    <>
      {text.split(/(\{\w+\})/g).map((bit, i) => {
        const key = /^\{(\w+)\}$/.exec(bit)?.[1]
        return <Fragment key={i}>{key && key in parts ? parts[key] : bit}</Fragment>
      })}
    </>
  )
}

/** "in 12 days" for near deadlines, "in 6 months" for far ones. */
export function useDeadlineLabel() {
  const t = useT()
  const relative = useRelativeDays()
  return (date: ISODate | undefined): string => {
    if (!date) return t('plans.goal.noDeadline')
    const diff = daysBetween(today(), date)
    if (Math.abs(diff) <= 60) return relative(date)
    const months = Math.round(Math.abs(diff) / 30.44)
    return diff > 0 ? t.n('plans.goal.inMonths', months) : t.n('plans.goal.monthsAgo', months)
  }
}

/** Secondary buttons are made for cards; on the page background they need a surface of their own. */
export const ON_PAGE = '!bg-surface shadow-card'

export const dateOfStamp = (ms: number): ISODate => toISO(new Date(ms))

export function StateBadge({ state, closed }: { state: GoalState; closed?: boolean }) {
  const t = useT()
  if (closed) return <Badge>{t('plans.goal.closedBadge')}</Badge>
  if (state === 'reached') {
    return (
      <Badge tone="positive" icon="check">
        {t('plans.goal.reached')}
      </Badge>
    )
  }
  if (state === 'behind') return <Badge tone="warning">{t('plans.goal.behind')}</Badge>
  if (state === 'onTrack') return <Badge tone="primary">{t('plans.goal.onTrack')}</Badge>
  return null
}

/** The line under a goal that says what to do next. */
export function GoalHint({ view }: { view: GoalView }) {
  const t = useT()
  const { goal, plan } = view
  if (goal.closedAt) return <>{t('plans.goal.closedOn', { date: formatDate(dateOfStamp(goal.closedAt), t.lang) })}</>
  if (plan.done) return <>{t('plans.goal.reachedHint')}</>
  if (plan.late) {
    return <Fill text={t('plans.goal.lateHint')} parts={{ amount: <Money amount={plan.remaining} currency={goal.currency} /> }} />
  }
  if (plan.perMonth) {
    return (
      <Fill
        text={t('plans.goal.perMonthHint')}
        parts={{ amount: <Money amount={plan.perMonth} currency={goal.currency} className="font-medium text-ink-2" /> }}
      />
    )
  }
  return null
}

export function GoalRow({ view, onClick }: { view: GoalView; onClick: () => void }) {
  const t = useT()
  const deadline = useDeadlineLabel()
  const { goal, plan, state } = view
  const closed = !!goal.closedAt
  const hint = <GoalHint view={view} />
  const hasHint = closed || plan.done || plan.late || !!plan.perMonth
  return (
    <button type="button" onClick={onClick} className="press flex w-full items-center gap-3.5 px-4 py-3.5 text-left">
      <Ring value={plan.progress} size={52} stroke={5} color={goal.color}>
        <span className="tnum">{Math.round(plan.progress * 100)}%</span>
      </Ring>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span className="line-clamp-2 min-w-0 flex-1 text-body leading-snug font-medium text-ink">{goal.name}</span>
          <span className="mt-0.5 shrink-0 empty:hidden">
            <StateBadge state={state} closed={closed} />
          </span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-subhead text-ink-3">
            <Money amount={plan.saved} currency={goal.currency} className="font-medium text-ink" /> {t('common.of')}{' '}
            <Money amount={goal.target} currency={goal.currency} />
          </span>
          {!closed && <span className="text-footnote text-ink-3">{deadline(goal.deadline)}</span>}
        </span>
        {hasHint && <span className="mt-1 block text-footnote text-ink-3">{hint}</span>}
      </span>
    </button>
  )
}

/** Total set aside and what is still due this period, side by side. */
export function GoalsSummary({ setAside, due, planned }: { setAside: number; due: number; planned: boolean }) {
  const t = useT()
  return (
    <div className="grid grid-cols-2 gap-3 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-footnote text-ink-3">{t('plans.goals.setAside')}</p>
        <p className="mt-0.5 text-title font-bold tracking-tight text-ink">
          <Money amount={setAside} decimals="never" />
        </p>
      </div>
      {planned && (
        <div className="min-w-0">
          <p className="text-footnote text-ink-3">{t('plans.goals.dueThisPeriod')}</p>
          {due > 0 ? (
            <p className="mt-0.5 text-title font-bold tracking-tight text-ink">
              <Money amount={due} decimals="never" />
            </p>
          ) : (
            <p className="mt-1.5 flex items-center gap-1 text-subhead font-medium text-positive">
              <Icon name="ok" size={16} />
              {t('plans.goals.upToDate')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/** The "see all" row that closes a grouped list. */
export function MoreRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press flex min-h-[48px] w-full items-center justify-between px-4 text-left text-subhead font-medium text-primary">
      {label}
      <Icon name="right" size={18} className="opacity-70" />
    </button>
  )
}

/** A field heading over a group of buttons. (A <label> would forward taps on the heading to the first button.) */
export function Block({ label, error, children, className }: { label: string; error?: string | false; children: ReactNode; className?: string }) {
  return (
    <div className={cx('mt-4 first:mt-0', className)}>
      <p className="mb-1.5 px-1 text-footnote font-medium text-ink-2">{label}</p>
      {children}
      {error && (
        <p role="alert" className="mt-1.5 flex items-center gap-1 px-1 text-footnote text-negative">
          <Icon name="alert" size={14} />
          {error}
        </p>
      )}
    </div>
  )
}

/** A pill that fills in an amount. The button is 44px tall; the pill inside is smaller. */
export function QuickChip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={!!active}
      onClick={() => {
        haptic('select')
        onClick()
      }}
      className="press flex h-11 shrink-0 items-center"
    >
      <span
        className={cx(
          'inline-flex h-[38px] items-center gap-1.5 rounded-full px-3.5 text-subhead font-medium',
          active ? 'bg-primary-fill text-on-primary' : 'bg-surface text-ink-2 shadow-card',
        )}
      >
        {children}
      </span>
    </button>
  )
}

// ---------------------------------------------------------------- wishes

const PRIORITY_TONE: Record<Priority, 'warning' | 'primary' | 'neutral'> = { 1: 'warning', 2: 'primary', 3: 'neutral' }

export function PriorityBadge({ priority }: { priority: Priority }) {
  const t = useT()
  return <Badge tone={PRIORITY_TONE[priority]}>{t(`common.priority.${priority}`)}</Badge>
}

/** When the wish becomes affordable, or that its goal already covers it. */
export function WishOutlookLine({ wish, outlook }: { wish: Wish; outlook: WishOutlook }) {
  const t = useT()
  if (wish.boughtAt) return <>{t('plans.wish.boughtOn', { date: formatDate(dateOfStamp(wish.boughtAt), t.lang) })}</>
  if (outlook.covered && wish.goalId) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-positive">
        <Icon name="ok" size={14} />
        {t('plans.wish.covered')}
      </span>
    )
  }
  if (outlook.days === null || !outlook.affordableOn || outlook.covered) return null
  const tooLate = !!wish.targetDate && outlook.affordableOn > wish.targetDate
  return (
    <>
      {t.n('plans.wish.outlook', outlook.days)},{' '}
      <span className={cx('whitespace-nowrap', tooLate && 'text-warning')}>
        {t('plans.wish.affordable', { date: formatDate(outlook.affordableOn, t.lang) })}
      </span>
    </>
  )
}

export const hasOutlook = (wish: Wish, outlook: WishOutlook) =>
  !!wish.boughtAt || (outlook.covered && !!wish.goalId) || (outlook.days !== null && !outlook.covered)

export function WishRow({
  wish,
  outlook,
  goal,
  onClick,
}: {
  wish: Wish
  outlook: WishOutlook
  /** The linked savings goal, when there is one. */
  goal?: { goal: Goal; progress: number }
  onClick: () => void
}) {
  const t = useT()
  return (
    <button type="button" onClick={onClick} className="press flex w-full items-center gap-3.5 px-4 py-3.5 text-left">
      {goal ? (
        <Ring value={goal.progress} size={40} stroke={4.5} color={goal.goal.color} label={`${goal.goal.name} ${Math.round(goal.progress * 100)}%`}>
          <span style={{ color: slotColor(goal.goal.color) }}>
            <Icon name="piggy" size={16} />
          </span>
        </Ring>
      ) : (
        <IconTile icon={wish.boughtAt ? 'check' : 'bag'} tone={wish.boughtAt ? 'positive' : 'neutral'} />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-3">
          <span className="line-clamp-2 min-w-0 flex-1 text-body leading-snug font-medium text-ink">{wish.name}</span>
          <Money amount={wish.price} currency={wish.currency} className="text-body font-semibold text-ink" />
        </span>
        {!wish.boughtAt && (
          <span className="mt-1 flex items-center gap-2">
            <PriorityBadge priority={wish.priority} />
            {wish.targetDate && (
              <span className="truncate text-footnote text-ink-3">{t('plans.wish.by', { date: formatDate(wish.targetDate, t.lang) })}</span>
            )}
          </span>
        )}
        {hasOutlook(wish, outlook) && (
          <span className="mt-1 block text-footnote text-ink-3">
            <WishOutlookLine wish={wish} outlook={outlook} />
          </span>
        )}
      </span>
    </button>
  )
}
