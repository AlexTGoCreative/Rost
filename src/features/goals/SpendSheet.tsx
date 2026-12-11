import { useEffect, useState } from 'react'
import { AmountInput, CategoryPicker, DateInput, Field, IconTile, Select, Sheet, toast, useAccountOptions, useToday } from '@/ui'
import { useT } from '@/i18n'
import type { GoalLink, ID, ISODate } from '@/lib/types'
import type { SheetProps } from '@/nav/nav'
import { defaultAccountId, spendGoal } from '@/store/actions'
import { goalSaved } from '@/store/finance'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { Block } from './parts'

const CATEGORY_FOR: Record<GoalLink['kind'], ID> = { trip: 'cat_travel', car: 'cat_car', wish: 'cat_shopping' }

/** "I spent the money": records the expense and closes the goal. */
export function SpendSheet({ goalId, onClose }: { goalId: string } & SheetProps) {
  const t = useT()
  const todayISO = useToday()
  const goal = useStore((s) => s.db.goals.find((g) => g.id === goalId))
  const categories = useStore((s) => s.db.categories)

  const [amount, setAmount] = useState(() => Math.max(0, goalSaved(useStore.getState().db, goalId)))
  const [accountId, setAccountId] = useState<ID | undefined>(() => defaultAccountId())
  const [categoryId, setCategoryId] = useState<ID | undefined>(() => {
    const wanted = goal?.link ? CATEGORY_FOR[goal.link.kind] : 'cat_shopping'
    return categories.some((c) => c.id === wanted && !c.archived) ? wanted : undefined
  })
  const [date, setDate] = useState<ISODate | undefined>(todayISO)
  const [errors, setErrors] = useState<{ amount?: string; account?: string }>({})
  const accounts = useAccountOptions(accountId)

  useEffect(() => {
    if (!goal) onClose()
  }, [goal, onClose])

  if (!goal) return null

  const save = () => {
    const next = {
      amount: amount > 0 ? undefined : t('common.amountRequired'),
      account: accountId ? undefined : t('plans.noAccount'),
    }
    setErrors(next)
    if (next.amount || next.account) {
      haptic('warning')
      return
    }
    spendGoal(goalId, { amount, accountId, categoryId, date: date ?? todayISO })
    haptic('success')
    toast(t('plans.spend.done'), { tone: 'success' })
    onClose()
  }

  return (
    <Sheet title={t('plans.goal.spend')} onClose={onClose} action={{ label: t('common.confirm'), onClick: save }}>
      <div className="flex items-center justify-center gap-2">
        <IconTile icon={goal.icon} color={goal.color} size="sm" />
        <span className="min-w-0 truncate text-subhead font-medium text-ink-2">{goal.name}</span>
      </div>

      <Field error={errors.amount} className="!mt-1 [&>[role=alert]]:justify-center">
        <AmountInput
          hero
          value={amount}
          onChange={(v) => {
            setAmount(v)
            if (errors.amount) setErrors((e) => ({ ...e, amount: undefined }))
          }}
          currency={goal.currency}
        />
      </Field>

      <p className="mx-auto max-w-[34ch] text-center text-footnote text-balance text-ink-3">{t('plans.spend.info')}</p>

      <Field label={t('common.account')} error={errors.account} className="!mt-5">
        <Select
          value={accountId}
          onChange={(v) => {
            setAccountId(v)
            setErrors((e) => ({ ...e, account: undefined }))
          }}
          options={accounts}
          placeholder={accounts.length ? undefined : '—'}
        />
      </Field>

      <Field label={t('common.date')}>
        <DateInput value={date} onChange={setDate} max={todayISO} />
      </Field>

      <Block label={t('common.category')}>
        <div className="rounded-card bg-surface px-2 py-3 shadow-card">
          <CategoryPicker kind="expense" value={categoryId} onChange={setCategoryId} />
        </div>
      </Block>
    </Sheet>
  )
}
