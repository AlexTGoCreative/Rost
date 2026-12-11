import { useState } from 'react'
import { AmountInput, Button, DateInput, Empty, Field, FieldRow, NumberInput, Select, Sheet, TextInput, Toggle, confirmDelete } from '@/ui'
import { useT } from '@/i18n'
import { nav, type SheetProps } from '@/nav/nav'
import { today } from '@/lib/dates'
import { parseAmount } from '@/lib/money'
import type { CarLog, CarLogKind } from '@/lib/types'
import { addCarLog, defaultAccountId, deleteCarLog } from '@/store/actions'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { formatNumber } from './calc'
import { KindChips, Labeled, LOG_ICON, LOG_KINDS } from './parts'

export function CarLogSheet({
  id,
  vehicleId: givenVehicle,
  preset,
  onClose,
}: { id?: string; vehicleId?: string; preset?: Partial<CarLog> } & SheetProps) {
  const t = useT()
  const vehicles = useStore((s) => s.db.vehicles)
  const [existing] = useState(() => useStore.getState().db.carLogs.find((l) => l.id === id))
  const base = useStore((s) => s.settings.baseCurrency)
  const init: Partial<CarLog> = existing ?? preset ?? {}

  const fixedVehicle = existing?.vehicleId ?? givenVehicle
  const [vehicleId, setVehicleId] = useState(fixedVehicle ?? preset?.vehicleId ?? vehicles[0]?.id)
  const [kind, setKind] = useState<CarLogKind>(init.kind ?? 'fuel')
  const [cost, setCost] = useState(init.cost ?? 0)
  const [currency, setCurrency] = useState(init.currency ?? base)
  const [date, setDate] = useState(init.date ?? today())
  const [odometer, setOdometer] = useState(init.odometer)
  const [litres, setLitres] = useState(init.litres ? String(init.litres).replace('.', t.lang === 'ro' ? ',' : '.') : '')
  const [note, setNote] = useState(init.note ?? '')
  const [expense, setExpense] = useState(true)
  const [error, setError] = useState(false)

  const vehicle = vehicles.find((v) => v.id === vehicleId)
  const canExpense = !existing && !!defaultAccountId()

  const addCar = () => {
    onClose()
    nav.openSheet('vehicle')
  }

  if (!vehicle) {
    return (
      <Sheet title={t('car.logNew')} onClose={onClose}>
        <Empty icon="car" title={t('car.noCarTitle')} text={t('car.noCarText')} action={{ label: t('car.addCar'), onClick: addCar }} />
      </Sheet>
    )
  }

  const save = () => {
    const text = note.trim()
    if (!cost && !odometer && !text) {
      setError(true)
      haptic('error')
      return
    }
    const parsed = kind === 'fuel' ? parseAmount(litres) : null
    const row = {
      vehicleId: vehicle.id,
      kind,
      date,
      odometer,
      cost,
      currency,
      litres: parsed && parsed > 0 ? parsed / 100 : undefined,
      note: text || undefined,
    }
    if (existing) {
      const { update } = useStore.getState()
      update('carLogs', existing.id, row)
      if (existing.transactionId) {
        update('transactions', existing.transactionId, { amount: cost, currency, date, note: text || undefined })
      }
      if (odometer && odometer > (vehicle.odometer ?? 0)) update('vehicles', vehicle.id, { odometer })
    } else {
      addCarLog(row, { expense: canExpense && expense })
    }
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!existing) return
    if (!(await confirmDelete(undefined, existing.transactionId ? t('car.logDeleteText') : undefined))) return
    deleteCarLog(existing.id)
    onClose()
  }

  return (
    <Sheet title={t(existing ? 'car.logEdit' : 'car.logNew')} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      <Field error={error && t('car.logEmpty')}>
        <AmountInput
          hero
          autoFocus={!existing}
          value={cost}
          onChange={(v) => {
            setCost(v)
            setError(false)
          }}
          currency={currency}
          onCurrency={setCurrency}
        />
      </Field>
      {!fixedVehicle && vehicles.length > 1 && (
        <Field label={t('car.title')}>
          <Select value={vehicleId} onChange={setVehicleId} options={vehicles.map((v) => ({ value: v.id, label: v.name }))} />
        </Field>
      )}
      <Labeled label={t('car.kind')}>
        <KindChips
          label={t('car.kind')}
          value={kind}
          onChange={setKind}
          options={LOG_KINDS.map((k) => ({ value: k, label: t(`car.log.${k}`), icon: LOG_ICON[k] }))}
        />
      </Labeled>
      <FieldRow>
        <Field label={t('common.date')}>
          <DateInput value={date} onChange={(v) => setDate(v ?? today())} max={today()} />
        </Field>
        <Field label={t('car.odometer')} optional>
          <NumberInput
            value={odometer}
            onChange={(v) => {
              setOdometer(v)
              setError(false)
            }}
            suffix="km"
            placeholder={vehicle.odometer ? formatNumber(vehicle.odometer, t.lang) : undefined}
            max={9_999_999}
          />
        </Field>
      </FieldRow>
      {kind === 'fuel' && (
        <Field label={t('car.litres')} optional>
          <TextInput value={litres} onChange={(v) => setLitres(v.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0" maxLength={7} />
        </Field>
      )}
      <Field label={t('common.note')} optional>
        <TextInput
          value={note}
          onChange={(v) => {
            setNote(v)
            setError(false)
          }}
          placeholder={t('car.notePh')}
          maxLength={80}
        />
      </Field>
      {canExpense && (
        <div className="mt-4 overflow-hidden rounded-control bg-surface shadow-card">
          <Toggle checked={expense} onChange={setExpense} label={t('car.alsoExpense')} hint={t('car.alsoExpenseHint')} />
        </div>
      )}
      {existing && (
        <Button variant="danger" full icon="trash" className="mt-8" onClick={remove}>
          {t('car.logDelete')}
        </Button>
      )}
    </Sheet>
  )
}
