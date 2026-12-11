import { useEffect, useState } from 'react'
import { AmountInput, CategoryPicker, DateInput, Field, Select, Sheet, toast, useAccountOptions, useToday } from '@/ui'
import { useT } from '@/i18n'
import type { ID, ISODate } from '@/lib/types'
import type { SheetProps } from '@/nav/nav'
import { buyWish, defaultAccountId } from '@/store/actions'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { Block } from './parts'

/** "I bought it": records the expense, marks the wish bought, closes its goal. */
export function BuyWishSheet({ id, onClose }: { id: string } & SheetProps) {
  const t = useT()
  const todayISO = useToday()
  const wish = useStore((s) => s.db.wishes.find((w) => w.id === id))

  const [price, setPrice] = useState(wish?.price ?? 0)
  const [accountId, setAccountId] = useState<ID | undefined>(() => defaultAccountId())
  const [categoryId, setCategoryId] = useState<ID>('cat_shopping')
  const [date, setDate] = useState<ISODate | undefined>(todayISO)
  const [errors, setErrors] = useState<{ price?: string; account?: string }>({})
  const accounts = useAccountOptions(accountId)

  useEffect(() => {
    if (!wish) onClose()
  }, [wish, onClose])

  if (!wish) return null

  const save = () => {
    const next = {
      price: price > 0 ? undefined : t('common.amountRequired'),
      account: accountId ? undefined : t('plans.noAccount'),
    }
    setErrors(next)
    if (next.price || next.account) {
      haptic('warning')
      return
    }
    buyWish(id, { price, accountId, date: date ?? todayISO, categoryId })
    haptic('success')
    toast(t('plans.buy.done'), { tone: 'success' })
    onClose()
  }

  return (
    <Sheet title={t('plans.wish.buy')} onClose={onClose} action={{ label: t('common.confirm'), onClick: save }}>
      <p className="truncate text-center text-subhead font-medium text-ink-2">{wish.name}</p>

      <Field error={errors.price} className="!mt-1 [&>[role=alert]]:justify-center">
        <span className="sr-only">{t('plans.buy.price')}</span>
        <AmountInput
          hero
          value={price}
          onChange={(v) => {
            setPrice(v)
            if (errors.price) setErrors((e) => ({ ...e, price: undefined }))
          }}
          currency={wish.currency}
        />
      </Field>

      <p className="mx-auto max-w-[34ch] text-center text-footnote text-balance text-ink-3">{t(wish.goalId ? 'plans.buy.info' : 'plans.buy.infoNoGoal')}</p>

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
