import { useState } from 'react'
import {
  AmountInput,
  Button,
  CategoryPicker,
  Chips,
  confirmDelete,
  DateInput,
  Field,
  Group,
  Segmented,
  Select,
  Sheet,
  TextInput,
  Toggle,
  useAccountOptions,
} from '@/ui'
import { useT } from '@/i18n'
import { today } from '@/lib/dates'
import type { Currency, Frequency, ID, Recurring } from '@/lib/types'
import { useStore } from '@/store/store'
import { nav, type SheetProps } from '@/nav/nav'
import { haptic } from '@/native/haptics'
import { Block } from './shared'

const NONE = ''
const NO_REMINDER = -1
const FREQUENCIES: Frequency[] = ['weekly', 'monthly', 'quarterly', 'yearly']
const REMIND_DAYS = [0, 1, 3, 7]

/** Common bills. The title comes from the translations, so it follows the language. */
const PRESETS: { key: string; categoryId: ID }[] = [
  { key: 'rent', categoryId: 'cat_home' },
  { key: 'fees', categoryId: 'cat_home' },
  { key: 'power', categoryId: 'cat_utilities' },
  { key: 'gas', categoryId: 'cat_utilities' },
  { key: 'internet', categoryId: 'cat_utilities' },
  { key: 'phone', categoryId: 'cat_utilities' },
  { key: 'netflix', categoryId: 'cat_subscriptions' },
  { key: 'spotify', categoryId: 'cat_subscriptions' },
  { key: 'gym', categoryId: 'cat_health' },
  { key: 'loan', categoryId: 'cat_other' },
]

export function RecurringSheet({ id, preset, onClose }: { id?: string; preset?: Partial<Recurring> } & SheetProps) {
  const t = useT()
  const settings = useStore((s) => s.settings)
  const categories = useStore((s) => s.db.categories)
  const [existing] = useState(() => (id ? useStore.getState().db.recurring.find((x) => x.id === id) : undefined))
  const init: Partial<Recurring> = existing ?? preset ?? {}

  const [title, setTitle] = useState(init.title ?? '')
  const [type, setType] = useState<Recurring['type']>(init.type ?? 'expense')
  const [amount, setAmount] = useState(init.amount ?? 0)
  const [currency, setCurrency] = useState<Currency>(init.currency ?? settings.baseCurrency)
  const [categoryId, setCategoryId] = useState<ID | undefined>(init.categoryId)
  const [accountId, setAccountId] = useState<string>(init.accountId ?? NONE)
  const [frequency, setFrequency] = useState<Frequency>(init.frequency ?? 'monthly')
  const [nextDate, setNextDate] = useState<string | undefined>(init.nextDate ?? today())
  const [remind, setRemind] = useState<number>(init.remindDays ?? NO_REMINDER)
  const [paused, setPaused] = useState(!!init.paused)
  const [errors, setErrors] = useState<{ title?: string; amount?: string; date?: string }>({})

  const accountOptions = useAccountOptions(accountId || undefined)

  const changeType = (next: Recurring['type']) => {
    setType(next)
    const cat = categories.find((c) => c.id === categoryId)
    if (cat && cat.kind !== next) setCategoryId(undefined)
  }

  const applyPreset = (key: string) => {
    const p = PRESETS.find((x) => x.key === key)
    if (!p) return
    setTitle(t(`money.preset.${p.key}`))
    setType('expense')
    if (categories.some((c) => c.id === p.categoryId && !c.archived)) setCategoryId(p.categoryId)
    setErrors({ ...errors, title: undefined })
  }

  const save = () => {
    const e: typeof errors = {}
    if (!title.trim()) e.title = t('common.required')
    if (amount <= 0) e.amount = t('common.amountRequired')
    if (!nextDate) e.date = t('common.required')
    setErrors(e)
    if (!nextDate || Object.keys(e).length > 0) {
      haptic('error')
      return
    }
    const row = {
      title: title.trim(),
      type,
      amount,
      currency,
      categoryId,
      accountId: accountId || undefined,
      frequency,
      nextDate,
      remindDays: remind === NO_REMINDER ? undefined : remind,
      paused: paused || undefined,
    }
    const { add, update } = useStore.getState()
    if (existing) update('recurring', existing.id, row)
    else add('recurring', row)
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!existing || !(await confirmDelete())) return
    useStore.getState().remove('recurring', existing.id)
    onClose()
  }

  const sheetTitle = existing
    ? t(type === 'income' ? 'money.editRegularIncome' : 'money.editBill')
    : t(type === 'income' ? 'money.newRegularIncome' : 'money.newBill')

  return (
    <Sheet title={sheetTitle} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      <Segmented<Recurring['type']>
        value={type}
        onChange={changeType}
        options={[
          { value: 'expense', label: t('common.expense') },
          { value: 'income', label: t('common.income') },
        ]}
      />

      <Block error={errors.amount} center className="!mt-2">
        <AmountInput
          hero
          autoFocus={!existing}
          value={amount}
          onChange={(v) => {
            setAmount(v)
            if (errors.amount && v > 0) setErrors({ ...errors, amount: undefined })
          }}
          currency={currency}
          onCurrency={setCurrency}
        />
      </Block>

      <Field label={t('common.title')} error={errors.title} className="!mt-3">
        <TextInput
          value={title}
          onChange={(v) => {
            setTitle(v)
            if (errors.title && v.trim()) setErrors({ ...errors, title: undefined })
          }}
          placeholder={t('money.titlePlaceholder')}
          maxLength={60}
        />
      </Field>
      {!existing && type === 'expense' && (
        <Chips
          className="mt-2"
          value={PRESETS.find((p) => t(`money.preset.${p.key}`) === title)?.key}
          onChange={applyPreset}
          options={PRESETS.map((p) => ({ value: p.key, label: t(`money.preset.${p.key}`) }))}
        />
      )}

      <Block label={t('common.category')}>
        <CategoryPicker
          kind={type}
          value={categoryId}
          onChange={setCategoryId}
          onManage={() => {
            onClose()
            nav.push('categories')
          }}
        />
      </Block>

      <Field label={t('money.frequency')}>
        <Select<Frequency>
          value={frequency}
          onChange={setFrequency}
          options={FREQUENCIES.map((f) => ({ value: f, label: t(`common.freq.${f}`) }))}
        />
      </Field>

      <Field label={t('money.nextDate')} error={errors.date}>
        <DateInput value={nextDate} onChange={setNextDate} />
      </Field>

      <Field label={t('common.reminder')}>
        <Select<number>
          value={remind}
          onChange={setRemind}
          options={[
            { value: NO_REMINDER, label: t('money.remind.none') },
            ...REMIND_DAYS.map((d) => ({ value: d, label: t(`money.remind.${d}`) })),
            // A value set elsewhere that is not one of ours still has to show.
            ...(remind > 0 && !REMIND_DAYS.includes(remind) ? [{ value: remind, label: t.n('common.days', remind) }] : []),
          ]}
        />
      </Field>

      <Field label={t('common.account')} optional>
        <Select
          value={accountId}
          onChange={setAccountId}
          options={[{ value: NONE, label: t('money.defaultAccountOption') }, ...accountOptions]}
        />
      </Field>

      {existing && (
        <>
          <Group className="mt-5">
            <Toggle checked={paused} onChange={setPaused} label={t('money.paused')} hint={t('money.pausedHint')} />
          </Group>
          <Button variant="danger" full icon="trash" className="mt-4" onClick={remove}>
            {t('common.delete')}
          </Button>
        </>
      )}
    </Sheet>
  )
}
