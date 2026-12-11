import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  Button,
  Card,
  confirmDelete,
  cx,
  Empty,
  Group,
  Icon,
  IconButton,
  IconTile,
  Money,
  Ring,
  Row,
  Screen,
  Section,
  slotColor,
  toast,
  useDayLabel,
  useToday,
} from '@/ui'
import { useT, type T } from '@/i18n'
import { formatDate } from '@/lib/dates'
import type { Database, Goal } from '@/lib/types'
import { nav } from '@/nav/nav'
import { reopenGoal } from '@/store/actions'
import { currentPeriod } from '@/store/finance'
import { useStore } from '@/store/store'
import { viewGoal, type GoalView } from './logic'
import { dateOfStamp, Fill, ON_PAGE, StateBadge } from './parts'

interface Linked {
  icon: string
  kind: string
  name: string
  open: () => void
}

/** The trip, wish or car deadline this goal saves for, if it still exists. */
function findLinked(db: Database, goal: Goal, t: T): Linked | null {
  const link = goal.link
  if (!link) return null
  if (link.kind === 'trip') {
    const trip = db.trips.find((x) => x.id === link.id)
    if (!trip) return null
    return { icon: 'plane', kind: t('plans.goal.link.trip'), name: trip.name, open: () => nav.push('trip', { id: trip.id }) }
  }
  if (link.kind === 'wish') {
    const wish = db.wishes.find((x) => x.id === link.id)
    if (!wish) return null
    return { icon: 'bag', kind: t('plans.goal.link.wish'), name: wish.name, open: () => nav.openSheet('wish', { id: wish.id }) }
  }
  const due = db.carDues.find((x) => x.id === link.id)
  if (!due) return null
  const vehicle = db.vehicles.find((v) => v.id === due.vehicleId)
  // The car area names its deadline kinds; fall back to the car's name if it has none for this one.
  const kindKey = `car.due.${due.kind}`
  const kindName = t(kindKey)
  const title = due.title || (kindName === kindKey ? '' : kindName)
  return {
    icon: 'car',
    kind: t('plans.goal.link.car'),
    name: [title, vehicle?.name].filter(Boolean).join(' · ') || t('plans.goal.link.car'),
    open: () => nav.push('car', { id: due.vehicleId }),
  }
}

/** What to set aside, in one short box. */
function PlanBox({ view }: { view: GoalView }) {
  const t = useT()
  const { goal, plan, state } = view
  const money = (amount: number) => <Money amount={amount} currency={goal.currency} className="font-semibold text-ink" />

  let tone: 'primary' | 'positive' | 'warning' | 'neutral' = 'primary'
  let icon = 'calendar'
  let title: ReactNode
  let text: ReactNode = null

  if (plan.done) {
    tone = 'positive'
    icon = 'ok'
    title = t('plans.goal.planReached')
    text = t('plans.goal.planReachedText')
  } else if (plan.late) {
    tone = 'warning'
    icon = 'alert'
    title = t('plans.goal.planLate')
    text = <Fill text={t('plans.goal.planLateText')} parts={{ amount: money(plan.remaining) }} />
  } else if (plan.perMonth) {
    tone = state === 'behind' ? 'warning' : 'primary'
    title = <Fill text={t('plans.goal.planPerMonth')} parts={{ amount: money(plan.perMonth) }} />
    text =
      plan.dueThisPeriod > 0 ? (
        <Fill text={t('plans.goal.planDue')} parts={{ amount: money(plan.dueThisPeriod) }} />
      ) : (
        <span className="inline-flex items-center gap-1 font-medium text-positive">
          <Icon name="check" size={14} strokeWidth={2.6} />
          {t('plans.goal.planCovered')}
        </span>
      )
  } else {
    tone = 'neutral'
    title = null
    text = t('plans.goal.planNoDeadline')
  }

  return (
    <div className="mt-4 flex items-center gap-3 rounded-control bg-surface-2 p-3.5 text-left">
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0 flex-1">
        {title && <p className="text-subhead font-medium text-ink">{title}</p>}
        {text && <p className={title ? 'mt-0.5 text-footnote text-ink-2' : 'text-subhead text-ink-2'}>{text}</p>}
      </div>
    </div>
  )
}

export function GoalScreen({ id }: { id: string }) {
  const t = useT()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const ref = useToday()
  const dayLabel = useDayLabel()

  const goal = db.goals.find((g) => g.id === id)

  // The goal was deleted (from its edit sheet, or by a restore): leave the screen.
  const left = useRef(false)
  useEffect(() => {
    if (!goal && !left.current) {
      left.current = true
      nav.pop()
    }
  }, [goal])

  const view = useMemo(() => (goal ? viewGoal(db, goal, currentPeriod(settings, ref), ref) : null), [db, goal, settings, ref])
  const history = useMemo(
    () => db.contributions.filter((c) => c.goalId === id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [db.contributions, id],
  )
  const linked = useMemo(() => (goal ? findLinked(db, goal, t) : null), [db, goal, t])

  if (!goal || !view) return null

  const { plan, state } = view
  const closed = !!goal.closedAt
  const hasMoney = plan.saved > 0
  const percent = Math.round(plan.progress * 100)

  const setAside = () => nav.openSheet('contribute', { goalId: id })
  const withdraw = () => nav.openSheet('contribute', { goalId: id, withdraw: true })
  const spend = () => nav.openSheet('goals.spend', { goalId: id })

  const deleteEntry = async (entryId: string) => {
    if (!(await confirmDelete(t('plans.goal.deleteEntryTitle'), t('plans.goal.deleteEntryText')))) return
    useStore.getState().remove('contributions', entryId)
    toast(t('common.deleted'))
  }

  let deadlineSub: ReactNode = null
  if (goal.deadline && plan.daysLeft !== undefined && !closed) {
    if (plan.daysLeft < 0) {
      deadlineSub = <span className={plan.done ? undefined : 'text-warning'}>{t.n('plans.goal.lateBy', -plan.daysLeft)}</span>
    } else if (plan.daysLeft === 0) {
      deadlineSub = t('common.today')
    } else {
      deadlineSub = t.n('common.daysLeft', plan.daysLeft)
    }
  }

  return (
    <Screen
      pushed
      title={goal.name}
      right={<IconButton icon="pencil" tone="primary" label={t('plans.goal.edit')} onClick={() => nav.openSheet('goal', { id })} />}
    >
      <Card className="!px-4 !pt-6">
        <div className="flex flex-col items-center text-center">
          <Ring value={plan.progress} size={132} stroke={11} color={goal.color}>
            <span className="flex flex-col items-center gap-0.5">
              <span style={{ color: slotColor(goal.color) }}>
                <Icon name={goal.icon} size={22} />
              </span>
              <span className="tnum text-title font-bold tracking-tight text-ink">{percent}%</span>
            </span>
          </Ring>
          <p className="mt-5 text-large font-bold tracking-tight text-ink">
            <Money amount={plan.saved} currency={goal.currency} />
          </p>
          <p className="mt-1 text-subhead text-ink-3">
            {t('common.of')} <Money amount={goal.target} currency={goal.currency} />
          </p>
          {(closed || state !== 'noDeadline') && (
            <div className="mt-3">
              <StateBadge state={state} closed={closed} />
            </div>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
          <div className="min-w-0">
            <p className="text-footnote text-ink-3">{t('plans.goal.remaining')}</p>
            <p className="mt-0.5 text-headline font-semibold text-ink">
              <Money amount={plan.remaining} currency={goal.currency} />
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-footnote text-ink-3">{t('plans.goal.deadline')}</p>
            {goal.deadline ? (
              <>
                <p className="mt-0.5 text-headline font-semibold text-ink">{formatDate(goal.deadline, t.lang)}</p>
                {deadlineSub && <p className="mt-0.5 text-footnote text-ink-3">{deadlineSub}</p>}
              </>
            ) : (
              <p className="mt-0.5 text-headline font-semibold text-ink-3">{t('plans.goal.noDeadline')}</p>
            )}
          </div>
        </div>

        {closed ? (
          <div className="mt-4 flex items-center gap-3 rounded-control bg-surface-2 p-3.5">
            <IconTile icon="lock" tone="neutral" />
            <p className="min-w-0 flex-1 text-subhead text-ink-2">
              {t('plans.goal.closedOn', { date: formatDate(dateOfStamp(goal.closedAt!), t.lang) })}
            </p>
          </div>
        ) : (
          <PlanBox view={view} />
        )}
      </Card>

      <div className="mt-4 space-y-3">
        {closed ? (
          <Button variant="secondary" size="lg" full icon="repeat" className={ON_PAGE} onClick={() => reopenGoal(id)}>
            {t('plans.goal.reopen')}
          </Button>
        ) : (
          <>
            {plan.done ? (
              <Button size="lg" full icon="receipt" onClick={spend}>
                {t('plans.goal.spend')}
              </Button>
            ) : (
              <Button size="lg" full icon="plus" onClick={setAside}>
                {t('plans.goal.contribute')}
              </Button>
            )}
            {hasMoney && (
              <div className="flex gap-3">
                <Button variant="secondary" className={cx(ON_PAGE, 'min-w-0 flex-1 !px-3')} onClick={withdraw}>
                  {t('plans.goal.withdraw')}
                </Button>
                {plan.done ? (
                  <Button variant="secondary" className={cx(ON_PAGE, 'min-w-0 flex-[1.5] !px-3')} onClick={setAside}>
                    {t('plans.goal.contribute')}
                  </Button>
                ) : (
                  <Button variant="secondary" className={cx(ON_PAGE, 'min-w-0 flex-[1.5] !px-3')} onClick={spend}>
                    {t('plans.goal.spend')}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {linked && (
        <Section title={t('plans.goal.linked')}>
          <Group>
            <Row icon={<IconTile icon={linked.icon} tone="neutral" />} title={linked.name} subtitle={linked.kind} chevron onClick={linked.open} />
          </Group>
        </Section>
      )}

      {goal.note && (
        <Section title={t('common.note')}>
          <Card>
            <p className="selectable text-subhead whitespace-pre-wrap text-ink-2">{goal.note}</p>
          </Card>
        </Section>
      )}

      <Section title={t('plans.goal.history')}>
        {history.length === 0 ? (
          <Group>
            <Empty icon="piggy" title={t('plans.goal.historyEmpty')} className="!py-7" />
          </Group>
        ) : (
          <>
            <Group>
              {history.map((c) => (
                <Row
                  key={c.id}
                  icon={<IconTile size="sm" icon={c.amount >= 0 ? 'in' : 'out'} tone={c.amount >= 0 ? 'positive' : 'neutral'} />}
                  title={c.note || t(c.amount >= 0 ? 'plans.goal.added' : 'plans.goal.withdrawn')}
                  subtitle={dayLabel(c.date)}
                  right={<Money amount={c.amount} currency={goal.currency} sign colored={c.amount > 0} />}
                  onClick={() => deleteEntry(c.id)}
                />
              ))}
            </Group>
            <p className="mt-2 px-1 text-footnote text-ink-3">{t('plans.goal.historyHint')}</p>
          </>
        )}
      </Section>
    </Screen>
  )
}
