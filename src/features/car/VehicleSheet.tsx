import { useState } from 'react'
import { Button, Field, FieldRow, NumberInput, Select, Sheet, TextInput, confirmDelete } from '@/ui'
import { useT } from '@/i18n'
import type { SheetProps } from '@/nav/nav'
import type { Fuel } from '@/lib/types'
import { deleteVehicle } from '@/store/actions'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'

const FUELS: Fuel[] = ['petrol', 'diesel', 'hybrid', 'electric', 'lpg']

export function VehicleSheet({ id, onClose }: { id?: string } & SheetProps) {
  const t = useT()
  // A snapshot: the row cannot change while this sheet is open, and it must not vanish mid-close after a delete.
  const [existing] = useState(() => useStore.getState().db.vehicles.find((v) => v.id === id))
  const [name, setName] = useState(existing?.name ?? '')
  const [make, setMake] = useState(existing?.make ?? '')
  const [model, setModel] = useState(existing?.model ?? '')
  const [year, setYear] = useState(existing?.year)
  const [plate, setPlate] = useState(existing?.plate ?? '')
  const [fuel, setFuel] = useState(existing?.fuel)
  const [odometer, setOdometer] = useState(existing?.odometer)
  const [nameError, setNameError] = useState(false)

  const save = () => {
    if (!name.trim()) {
      setNameError(true)
      haptic('error')
      return
    }
    const row = {
      name: name.trim(),
      make: make.trim() || undefined,
      model: model.trim() || undefined,
      year,
      plate: plate.trim() || undefined,
      fuel,
      odometer,
    }
    const { add, update } = useStore.getState()
    if (existing) update('vehicles', existing.id, row)
    else add('vehicles', row)
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!existing) return
    if (!(await confirmDelete(t('car.vehicleDeleteTitle', { name: existing.name }), t('car.vehicleDeleteText')))) return
    deleteVehicle(existing.id)
    onClose()
  }

  return (
    <Sheet title={t(existing ? 'car.vehicleEdit' : 'car.vehicleNew')} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      <Field label={t('common.name')} error={nameError && t('common.required')}>
        <TextInput
          value={name}
          onChange={(v) => {
            setName(v)
            setNameError(false)
          }}
          placeholder={t('car.namePh')}
          autoFocus={!existing}
          maxLength={40}
        />
      </Field>
      <FieldRow>
        <Field label={t('car.make')} optional>
          <TextInput value={make} onChange={setMake} placeholder={t('car.makePh')} autoCapitalize="words" maxLength={30} />
        </Field>
        <Field label={t('car.model')} optional>
          <TextInput value={model} onChange={setModel} placeholder={t('car.modelPh')} autoCapitalize="words" maxLength={30} />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label={t('car.year')} optional>
          <NumberInput value={year} onChange={setYear} max={new Date().getFullYear() + 1} />
        </Field>
        <Field label={t('car.plateShort')} optional>
          <TextInput value={plate} onChange={(v) => setPlate(v.toUpperCase())} placeholder={t('car.platePh')} autoCapitalize="characters" maxLength={12} />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label={t('car.fuel')} optional>
          <Select value={fuel} onChange={setFuel} placeholder={t('car.fuelPh')} options={FUELS.map((f) => ({ value: f, label: t(`car.fuel.${f}`) }))} />
        </Field>
        <Field label={t('car.odometer')} optional>
          <NumberInput value={odometer} onChange={setOdometer} suffix="km" max={9_999_999} />
        </Field>
      </FieldRow>
      {existing && (
        <Button variant="danger" full icon="trash" className="mt-8" onClick={remove}>
          {t('car.vehicleDelete')}
        </Button>
      )}
    </Sheet>
  )
}
