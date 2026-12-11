import { useState } from 'react'
import { AmountInput, Button, DateInput, Empty, Field, FieldRow, Icon, NumberInput, Select, Sheet, TextInput, confirmDelete } from '@/ui'
import { useT } from '@/i18n'
import { nav, type SheetProps } from '@/nav/nav'
import type { CarDue, CarDueKind } from '@/lib/types'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { DUE_ICON, DUE_PRESETS, KindChips, Labeled } from './parts'

export function CarDueSheet({
  id,
  vehicleId: givenVehicle,
  preset,
  onClose,
}: { id?: string; vehicleId?: string; preset?: Partial<CarDue> } & SheetProps) {
  const t = useT()
  const vehicles = useStore((s) => s.db.vehicles)
  const [existing] = useState(() => useStore.getState().db.carDues.find((d) => d.id === id))
  const base = useStore((s) => s.settings.baseCurrency)
  const init: Partial<CarDue> = existing ?? preset ?? {}
  const firstKind = init.kind ?? 'rca'
  const firstPreset = existing ? undefined : DUE_PRESETS.find((p) => p.kind === firstKind)

  const fixedVehicle = existing?.vehicleId ?? givenVehicle
  const [vehicleId, setVehicleId] = useState(fixedVehicle ?? preset?.vehicleId ?? vehicles[0]?.id)
  const [kind, setKind] = useState<CarDueKind>(firstKind)
  const [title, setTitle] = useState(init.title ?? '')
  const [dueDate, setDueDate] = useState(init.dueDate)
  const [dueOdometer, setDueOdometer] = useState(init.dueOdometer)
  const [everyMonths, setEveryMonths] = useState(init.everyMonths ?? firstPreset?.everyMonths)
  const [everyKm, setEveryKm] = useState(init.everyKm ?? firstPreset?.everyKm)
  const [estCost, setEstCost] = useState(init.estCost ?? 0)
  const [currency, setCurrency] = useState(init.currency ?? base)
  const [errors, setErrors] = useState<{ title?: boolean; when?: boolean }>({})

  const vehicle = vehicles.find((v) => v.id === vehicleId)

  if (!vehicle) {
    const addCar = () => {
      onClose()
      nav.openSheet('vehicle')
    }
    return (
      <Sheet title={t('car.dueNew')} onClose={onClose}>
        <Empty icon="car" title={t('car.noCarTitle')} text={t('car.noCarText')} action={{ label: t('car.addCar'), onClick: addCar }} />
      </Sheet>
    )
  }

  // For a new deadline, choosing a kind also fills in how often it comes back.
  const pickKind = (next: CarDueKind) => {
    setKind(next)
    setErrors({})
    if (existing) return
    const p = DUE_PRESETS.find((x) => x.kind === next)
    setEveryMonths(p?.everyMonths)
    setEveryKm(p?.everyKm)
  }

  const save = () => {
    const name = title.trim()
    const bad = { title: kind === 'other' && !name, when: !dueDate && !dueOdometer }
    if (bad.title || bad.when) {
      setErrors(bad)
      haptic('error')
      return
    }
    const row = {
      vehicleId: vehicle.id,
      kind,
      title: name || undefined,
      dueDate,
      dueOdometer,
      everyMonths: everyMonths || undefined,
      everyKm: everyKm || undefined,
      estCost: estCost || undefined,
      currency,
    }
    const { add, update } = useStore.getState()
    if (existing) update('carDues', existing.id, row)
    else add('carDues', row)
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!existing) return
    if (!(await confirmDelete())) return
    useStore.getState().remove('carDues', existing.id)
    onClose()
  }

  return (
    <Sheet title={t(existing ? 'car.dueEdit' : 'car.dueNew')} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      {!fixedVehicle && vehicles.length > 1 && (
        <Field label={t('car.title')}>
          <Select value={vehicleId} onChange={setVehicleId} options={vehicles.map((v) => ({ value: v.id, label: v.name }))} />
        </Field>
      )}
      <Labeled label={t('car.kind')}>
        <KindChips
          label={t('car.kind')}
          value={kind}
          onChange={pickKind}
          options={DUE_PRESETS.map((p) => ({ value: p.kind, label: t(`car.due.${p.kind}`), icon: DUE_ICON[p.kind] }))}
        />
      </Labeled>
      <Field label={t('car.dueName')} optional={kind !== 'other'} error={errors.title && t('common.required')}>
        <TextInput
          value={title}
          onChange={(v) => {
            setTitle(v)
            setErrors({})
          }}
          placeholder={kind === 'other' ? t('car.dueNamePh') : t(`car.due.${kind}`)}
          maxLength={40}
        />
      </Field>
      <FieldRow>
        <Field label={t('car.dueDate')}>
          <DateInput
            value={dueDate}
            onChange={(v) => {
              setDueDate(v)
              setErrors({})
            }}
            clearable
          />
        </Field>
        <Field label={t('car.dueOdometer')}>
          <NumberInput
            value={dueOdometer}
            onChange={(v) => {
              setDueOdometer(v)
              setErrors({})
            }}
            suffix="km"
            max={9_999_999}
          />
        </Field>
      </FieldRow>
      {errors.when && (
        <p role="alert" className="mt-1.5 flex items-center gap-1 px-1 text-footnote text-negative">
          <Icon name="alert" size={14} />
          {t('car.dueNeedsWhen')}
        </p>
      )}
      <FieldRow>
        <Field label={t('car.repeatMonths')}>
          <NumberInput value={everyMonths} onChange={setEveryMonths} suffix={t('car.monthsSuffix')} max={240} />
        </Field>
        <Field label={t('car.repeatKm')}>
          <NumberInput value={everyKm} onChange={setEveryKm} suffix="km" max={999_999} />
        </Field>
      </FieldRow>
      <p className="mt-1.5 px-1 text-footnote text-ink-3">{t('car.repeatHint')}</p>
      <Field label={t('car.estCost')} optional>
        <AmountInput value={estCost} onChange={setEstCost} currency={currency} onCurrency={setCurrency} />
      </Field>
      {existing && (
        <Button variant="danger" full icon="trash" className="mt-8" onClick={remove}>
          {t('car.dueDelete')}
        </Button>
      )}
    </Sheet>
  )
}
