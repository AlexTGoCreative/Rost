import { useState } from 'react'
import { AmountInput, Button, DateInput, Field, FieldRow, Icon, Sheet, TextArea, TextInput, confirmDelete } from '@/ui'
import { useT } from '@/i18n'
import type { SheetProps } from '@/nav/nav'
import type { Trip } from '@/lib/types'
import { deleteTrip } from '@/store/actions'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'

export function TripSheet({ id, preset, onClose }: { id?: string; preset?: Partial<Trip> } & SheetProps) {
  const t = useT()
  // A snapshot: the row cannot change while this sheet is open, and it must not vanish mid-close after a delete.
  const [existing] = useState(() => useStore.getState().db.trips.find((x) => x.id === id))
  const base = useStore((s) => s.settings.baseCurrency)
  const init: Partial<Trip> = existing ?? preset ?? {}

  const [name, setName] = useState(init.name ?? '')
  const [destination, setDestination] = useState(init.destination ?? '')
  const [start, setStart] = useState(init.start)
  const [end, setEnd] = useState(init.end)
  const [budget, setBudget] = useState(init.budget ?? 0)
  const [currency, setCurrency] = useState(init.currency ?? base)
  const [note, setNote] = useState(init.note ?? '')
  const [errors, setErrors] = useState<{ name?: boolean; start?: boolean; end?: 'required' | 'before' }>({})

  const save = () => {
    const bad: typeof errors = {
      name: !name.trim(),
      start: !start,
      end: !end ? 'required' : start && end < start ? 'before' : undefined,
    }
    if (bad.name || bad.start || bad.end || !start || !end) {
      setErrors(bad)
      haptic('error')
      return
    }
    const row = {
      name: name.trim(),
      destination: destination.trim() || undefined,
      start,
      end,
      budget,
      currency,
      note: note.trim() || undefined,
    }
    const { add, update } = useStore.getState()
    if (existing) update('trips', existing.id, row)
    else add('trips', { items: [], packing: [], ...preset, ...row })
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!existing) return
    if (!(await confirmDelete(t('trips.tripDeleteTitle', { name: existing.name }), t('trips.tripDeleteText')))) return
    deleteTrip(existing.id)
    onClose()
  }

  return (
    <Sheet title={t(existing ? 'trips.tripEdit' : 'trips.tripNew')} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      <Field label={t('common.name')} error={errors.name && t('common.required')}>
        <TextInput
          value={name}
          onChange={(v) => {
            setName(v)
            setErrors((e) => ({ ...e, name: false }))
          }}
          placeholder={t('trips.namePh')}
          autoFocus={!existing}
          maxLength={50}
        />
      </Field>
      <Field label={t('trips.destination')} optional>
        <TextInput value={destination} onChange={setDestination} placeholder={t('trips.destinationPh')} autoCapitalize="words" maxLength={50} />
      </Field>
      <FieldRow>
        <Field label={t('trips.start')} error={errors.start && t('common.required')}>
          <DateInput
            value={start}
            onChange={(v) => {
              setStart(v)
              // Start the return on the same day, so its picker opens on the right month.
              if (v && !end) setEnd(v)
              setErrors((e) => ({ ...e, start: false }))
            }}
          />
        </Field>
        <Field label={t('trips.end')} error={errors.end === 'required' && t('common.required')}>
          <DateInput
            value={end}
            min={start}
            onChange={(v) => {
              setEnd(v)
              setErrors((e) => ({ ...e, end: undefined }))
            }}
          />
        </Field>
      </FieldRow>
      {errors.end === 'before' && (
        <p role="alert" className="mt-1.5 flex items-center gap-1 px-1 text-footnote text-negative">
          <Icon name="alert" size={14} />
          {t('trips.endBeforeStart')}
        </p>
      )}
      <Field label={t('trips.budget')} hint={t('trips.budgetHint')}>
        <AmountInput value={budget} onChange={setBudget} currency={currency} onCurrency={setCurrency} />
      </Field>
      <Field label={t('common.note')} optional>
        <TextArea value={note} onChange={setNote} rows={3} />
      </Field>
      {existing && (
        <Button variant="danger" full icon="trash" className="mt-8" onClick={remove}>
          {t('trips.tripDelete')}
        </Button>
      )}
    </Sheet>
  )
}
