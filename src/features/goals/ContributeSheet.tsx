import { useEffect, useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { AmountInput, DateInput, Field, IconTile, Money, Progress, Sheet, TextInput, toast, useMoney, useToday } from '@/ui'
import { useT } from '@/i18n'
import type { ISODate } from '@/lib/types'
import type { SheetProps } from '@/nav/nav'
import { contribute } from '@/store/actions'
import { currentPeriod, goalPlan } from '@/store/finance'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { quickAmounts } from './logic'
import { QuickChip } from './parts'

/** Sets money aside for a goal, or takes some back out. */
export function ContributeSheet({ goalId, withdraw, onClose }: { goalId: string; withdraw?: boolean } & SheetProps) {
  const t = useT()
  const money = useMoney()
  const todayISO = useToday()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const goal = db.goals.find((g) => g.id === goalId)

  const [amount, setAmount] = useState(0)
  const [date, setDate] = useState<ISODate | undefined>(todayISO)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()

  const plan = useMemo(() => (goal ? goalPlan(db, goal, currentPeriod(settings, todayISO), todayISO) : null), [db, goal, settings, todayISO])

  // The goal went away while the sheet was open.
  useEffect(() => {
    if (!goal) onClose()
  }, [goal, onClose])

  if (!goal || !plan) return null

  const saved = Math.max(0, plan.saved)
  const after = withdraw ? plan.saved - amount : plan.saved + amount
  const afterProgress = goal.target > 0 ? Math.min(1, Math.max(0, after / goal.target)) : 0
  const tooMuch = !!withdraw && amount > saved

  const chips: { key: string; label?: string; amount: number }[] = []
  if (withdraw) {
    if (saved > 0) chips.push({ key: 'all', label: t('plans.contribute.allSaved'), amount: saved })
    for (const a of quickAmounts(goal.currency)) if (a < saved) chips.push({ key: `q${a}`, amount: a })
  } else {
    if (plan.dueThisPeriod > 0) chips.push({ key: 'month', label: t('plans.contribute.thisMonth'), amount: plan.dueThisPeriod })
    if (plan.remaining > 0 && plan.remaining !== plan.dueThisPeriod) {
      chips.push({ key: 'left', label: t('plans.contribute.allLeft'), amount: plan.remaining })
    }
    for (const a of quickAmounts(goal.currency)) chips.push({ key: `q${a}`, amount: a })
  }

  const pick = (value: number) => {
    setAmount(value)
    setError(undefined)
  }

  const save = () => {
    if (amount <= 0) {
      setError(t('common.amountRequired'))
      haptic('warning')
      return
    }
    if (tooMuch) {
      setError(t('plans.contribute.tooMuch', { amount: money(saved, goal.currency) }))
      haptic('warning')
      return
    }
    contribute(goalId, withdraw ? -amount : amount, date ?? todayISO, note.trim() || undefined)
    haptic('success')
    if (!withdraw && plan.remaining > 0 && amount >= plan.remaining) {
      toast(t('plans.contribute.reachedToast', { name: goal.name }), { tone: 'success' })
    }
    onClose()
  }

  const liveError = error ?? (tooMuch ? t('plans.contribute.tooMuch', { amount: money(saved, goal.currency) }) : undefined)

  return (
    <Sheet
      title={withdraw ? t('plans.goal.withdraw') : t('plans.goal.contribute')}
      onClose={onClose}
      action={{ label: t('common.save'), onClick: save }}
    >
      <div className="flex items-center justify-center gap-2">
        <IconTile icon={goal.icon} color={goal.color} size="sm" />
        <span className="min-w-0 truncate text-subhead font-medium text-ink-2">{goal.name}</span>
      </div>

      <Field error={liveError} className="!mt-1 [&>[role=alert]]:justify-center">
        <AmountInput
          hero
          autoFocus
          value={amount}
          onChange={(v) => {
            setAmount(v)
            if (error) setError(undefined)
          }}
          currency={goal.currency}
        />
      </Field>

      {chips.length > 0 && (
        <div className="scroll-x -mx-4 mt-1 flex gap-2 px-4">
          {chips.map((c) => (
            <QuickChip key={c.key} active={amount === c.amount} onClick={() => pick(c.amount)}>
              {c.label}
              <Money amount={c.amount} currency={goal.currency} className={c.label ? 'font-semibold' : undefined} />
            </QuickChip>
          ))}
        </div>
      )}

      <div className="mt-4 rounded-control bg-surface p-3.5 shadow-card">
        <div className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-subhead text-ink-3">
            <Money amount={plan.saved} currency={goal.currency} />
            <ArrowRight size={14} strokeWidth={2.2} aria-hidden className="shrink-0" />
            <Money amount={after} currency={goal.currency} className={tooMuch ? 'font-semibold text-negative' : 'font-semibold text-ink'} />
          </span>
          <span className="tnum shrink-0 text-subhead font-semibold text-ink">{Math.round(afterProgress * 100)}%</span>
        </div>
        <Progress value={afterProgress} color={goal.color} className="mt-2.5" />
        <p className="mt-2.5 text-footnote text-ink-3">
          {t('common.of')} <Money amount={goal.target} currency={goal.currency} />
        </p>
      </div>

      <Field label={t('common.date')}>
        <DateInput value={date} onChange={setDate} max={todayISO} />
      </Field>

      <Field label={t('common.note')} optional>
        <TextInput value={note} onChange={setNote} placeholder={t('plans.contribute.notePlaceholder')} maxLength={80} onEnter={save} />
      </Field>

      {!withdraw && <p className="mt-4 px-1 text-footnote text-ink-3">{t('plans.contribute.info')}</p>}
    </Sheet>
  )
}
