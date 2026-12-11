import { useEffect, useState } from 'react'
import {
  AmountInput,
  Button,
  CategoryPicker,
  Chips,
  confirmDelete,
  DateInput,
  Empty,
  Field,
  Segmented,
  Select,
  Sheet,
  TextInput,
  useAccountOptions,
  useCategoryName,
} from '@/ui'
import { useT } from '@/i18n'
import { addDays, today } from '@/lib/dates'
import type { Currency, ID, TxType } from '@/lib/types'
import { useStore } from '@/store/store'
import { tripStatus } from '@/store/finance'
import {
  addTransaction,
  defaultAccountId,
  deleteTransaction,
  normalize,
  updateTransaction,
  type TxInput,
} from '@/store/actions'
import { nav, type SheetProps } from '@/nav/nav'
import { haptic } from '@/native/haptics'
import { Block } from './shared'

const NONE = ''

export function TxSheet({ id, preset, onClose }: { id?: string; preset?: Partial<TxInput> } & SheetProps) {
  const t = useT()
  const settings = useStore((s) => s.settings)
  const accounts = useStore((s) => s.db.accounts)
  const categories = useStore((s) => s.db.categories)
  const trips = useStore((s) => s.db.trips)
  const vehicles = useStore((s) => s.db.vehicles)
  // A snapshot: the form keeps its shape while the sheet slides away after a delete.
  const [existing] = useState(() => (id ? useStore.getState().db.transactions.find((x) => x.id === id) : undefined))
  const catName = useCategoryName()
  const init: Partial<TxInput> = existing ?? preset ?? {}
  const isNew = !id

  const [type, setType] = useState<TxType>(init.type ?? 'expense')
  const [amount, setAmount] = useState(init.amount ?? 0)
  const [accountId, setAccountId] = useState<ID | undefined>(() => init.accountId ?? defaultAccountId())
  const [toAccountId, setToAccountId] = useState<ID | undefined>(init.toAccountId)
  const [currency, setCurrency] = useState<Currency>(
    () => init.currency ?? accounts.find((a) => a.id === accountId)?.currency ?? settings.baseCurrency,
  )
  // Until the user picks a currency, it follows the chosen account.
  const [currencyPicked, setCurrencyPicked] = useState(!!init.currency)
  const [categoryId, setCategoryId] = useState<ID | undefined>(init.categoryId)
  const [categoryPicked, setCategoryPicked] = useState(!!init.categoryId)
  const [suggestedId, setSuggestedId] = useState<ID>()
  const [date, setDate] = useState<string | undefined>(init.date ?? today())
  const [note, setNote] = useState(init.note ?? '')
  // undefined = not touched yet (a new expense takes the ongoing trip), '' = none.
  const [tripChoice, setTripChoice] = useState<string | undefined>(isNew ? init.tripId : (init.tripId ?? NONE))
  const [vehicleId, setVehicleId] = useState<string>(init.vehicleId ?? NONE)
  const [errors, setErrors] = useState<{ amount?: string; account?: string; to?: string; date?: string }>({})

  const fromOptions = useAccountOptions(accountId)
  const toOptions = useAccountOptions(toAccountId)
  const hasAccounts = accounts.some((a) => !a.archived) || !!existing

  // An account added from the empty state becomes the choice.
  useEffect(() => {
    if (accountId) return
    const first = defaultAccountId()
    if (!first) return
    setAccountId(first)
    if (!currencyPicked) setCurrency(accounts.find((a) => a.id === first)?.currency ?? settings.baseCurrency)
  }, [accounts, accountId, currencyPicked, settings.baseCurrency])

  const ongoingTrip = trips.find((tr) => tripStatus(tr) === 'ongoing')
  const tripId = type === 'expense' ? (tripChoice ?? (isNew ? ongoingTrip?.id : undefined)) || undefined : undefined
  const showTrip = type === 'expense' && trips.length > 0
  const showVehicle = type === 'expense' && vehicles.length > 0 && (categoryId === 'cat_car' || vehicleId !== NONE)

  const pickAccount = (next: ID) => {
    setAccountId(next)
    if (!currencyPicked) {
      const acc = accounts.find((a) => a.id === next)
      if (acc) setCurrency(acc.currency)
    }
  }

  const changeType = (next: TxType) => {
    setType(next)
    setErrors({})
    const cat = categories.find((c) => c.id === categoryId)
    if (cat && cat.kind !== next) {
      setCategoryId(undefined)
      setCategoryPicked(false)
      setSuggestedId(undefined)
    }
  }

  const changeNote = (v: string) => {
    setNote(v)
    if (categoryPicked || type === 'transfer') return
    const learned = settings.learned[normalize(v)]
    const hit = learned ? categories.find((c) => c.id === learned && c.kind === type && !c.archived) : undefined
    if (hit) {
      setCategoryId(hit.id)
      setSuggestedId(hit.id)
    }
  }

  const save = () => {
    const e: typeof errors = {}
    if (amount <= 0) e.amount = t('common.amountRequired')
    if (!accountId) e.account = t('money.accountRequired')
    if (!date) e.date = t('common.required')
    if (type === 'transfer') {
      if (!toAccountId) e.to = t('money.accountRequired')
      else if (toAccountId === accountId) e.to = t('money.sameAccount')
    }
    setErrors(e)
    if (!accountId || !date || Object.keys(e).length > 0) {
      haptic('error')
      return
    }
    const input: TxInput = {
      type,
      amount,
      currency,
      date,
      categoryId: type === 'transfer' ? undefined : categoryId,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      note: note.trim() || undefined,
      tripId,
      vehicleId: showVehicle && vehicleId !== NONE ? vehicleId : undefined,
      wishId: init.wishId,
      recurringId: init.recurringId,
    }
    if (existing) updateTransaction(existing.id, input)
    else addTransaction(input)
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!existing || !(await confirmDelete())) return
    deleteTransaction(existing.id)
    onClose()
  }

  const title = existing
    ? t('money.editTx')
    : t(type === 'expense' ? 'money.newExpense' : type === 'income' ? 'money.newIncome' : 'money.newTransfer')

  if (!hasAccounts) {
    return (
      <Sheet title={title} onClose={onClose}>
        <Empty
          icon="wallet"
          title={t('money.needAccount')}
          text={t('money.needAccountText')}
          action={{ label: t('money.addAccount'), onClick: () => nav.openSheet('account') }}
        />
      </Sheet>
    )
  }

  const yesterday = addDays(today(), -1)

  return (
    <Sheet title={title} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      <Segmented<TxType>
        value={type}
        onChange={changeType}
        options={[
          { value: 'expense', label: t('common.expense') },
          { value: 'income', label: t('common.income') },
          { value: 'transfer', label: t('common.transfer') },
        ]}
      />

      <Block error={errors.amount} center className="!mt-2">
        <AmountInput
          hero
          autoFocus={isNew}
          value={amount}
          onChange={(v) => {
            setAmount(v)
            if (errors.amount && v > 0) setErrors({ ...errors, amount: undefined })
          }}
          currency={currency}
          onCurrency={(c) => {
            setCurrency(c)
            setCurrencyPicked(true)
          }}
        />
      </Block>

      <Field
        label={t('common.note')}
        optional
        hint={suggestedId && suggestedId === categoryId ? t('money.suggested', { name: catName(suggestedId) }) : undefined}
        className="!mt-3"
      >
        <TextInput value={note} onChange={changeNote} placeholder={t('money.notePlaceholder')} maxLength={80} />
      </Field>

      {type !== 'transfer' && (
        <Block label={t('common.category')}>
          <CategoryPicker
            kind={type}
            value={categoryId}
            onChange={(next) => {
              setCategoryId(next)
              setCategoryPicked(true)
              setSuggestedId(undefined)
            }}
            onManage={() => {
              onClose()
              nav.push('categories')
            }}
          />
        </Block>
      )}

      <Field label={type === 'transfer' ? t('money.fromAccount') : t('common.account')} error={errors.account}>
        <Select value={accountId} onChange={pickAccount} options={fromOptions} placeholder={t('money.chooseAccount')} />
      </Field>

      {type === 'transfer' && (
        <Field label={t('money.toAccount')} error={errors.to}>
          <Select
            value={toAccountId}
            onChange={(v) => {
              setToAccountId(v)
              setErrors({ ...errors, to: undefined })
            }}
            options={toOptions}
            placeholder={t('money.chooseAccount')}
          />
        </Field>
      )}

      <Field label={t('common.date')} error={errors.date}>
        <DateInput value={date} onChange={setDate} />
      </Field>
      <Chips
        className="mt-2"
        value={date === today() ? 'today' : date === yesterday ? 'yesterday' : undefined}
        onChange={(v) => setDate(v === 'today' ? today() : yesterday)}
        options={[
          { value: 'today', label: t('common.today') },
          { value: 'yesterday', label: t('common.yesterday') },
        ]}
      />

      {showTrip && (
        <Field label={t('money.trip')} optional>
          <Select
            value={tripId ?? NONE}
            onChange={setTripChoice}
            options={[{ value: NONE, label: t('money.noTrip') }, ...trips.map((tr) => ({ value: tr.id, label: tr.name }))]}
          />
        </Field>
      )}

      {showVehicle && (
        <Field label={t('money.vehicle')} optional>
          <Select
            value={vehicleId}
            onChange={setVehicleId}
            options={[{ value: NONE, label: t('money.noVehicle') }, ...vehicles.map((v) => ({ value: v.id, label: v.name }))]}
          />
        </Field>
      )}

      {existing && (
        <Button variant="danger" full icon="trash" className="mt-6" onClick={remove}>
          {t('common.delete')}
        </Button>
      )}
    </Sheet>
  )
}
