import { useEffect, useState } from 'react'
import { AmountInput, Button, Chips, DateInput, Field, FieldRow, Sheet, TextInput, TimeInput, Toggle, confirmDelete } from '@/ui'
import { useT } from '@/i18n'
import type { SheetProps } from '@/nav/nav'
import type { TripItem, TripItemKind } from '@/lib/types'
import { newId, useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { ITEM_ICON, ITEM_KINDS } from './parts'

export function TripItemSheet({ tripId, itemId, onClose }: { tripId: string; itemId?: string } & SheetProps) {
  const t = useT()
  // Snapshots: neither can change while this sheet is open, and the item must not vanish mid-close after a delete.
  const [trip] = useState(() => useStore.getState().db.trips.find((x) => x.id === tripId))
  const [existing] = useState(() => trip?.items.find((x) => x.id === itemId))

  const base = useStore((s) => s.settings.baseCurrency)

  const [kind, setKind] = useState<TripItemKind>(existing?.kind ?? 'flight')
  const [title, setTitle] = useState(existing?.title ?? '')
  const [date, setDate] = useState(existing ? existing.date : trip?.start)
  const [time, setTime] = useState(existing?.time)
  const [cost, setCost] = useState(existing?.cost ?? 0)
  const [currency, setCurrency] = useState(existing?.currency ?? trip?.currency ?? base)
  const [booked, setBooked] = useState(existing?.booked ?? false)
  const [paid, setPaid] = useState(existing?.paid ?? false)
  const [ref, setRef] = useState(existing?.ref ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [titleError, setTitleError] = useState(false)

  useEffect(() => {
    if (!trip) onClose()
  }, [trip, onClose])
  if (!trip) return null

  /** Writes a new items array to the trip as it is now, not as it was when the sheet opened. */
  const write = (change: (items: TripItem[]) => TripItem[]) => {
    const { db, update } = useStore.getState()
    const current = db.trips.find((x) => x.id === trip.id)
    if (current) update('trips', trip.id, { items: change(current.items) })
  }

  const save = () => {
    if (!title.trim()) {
      setTitleError(true)
      haptic('error')
      return
    }
    const item: TripItem = {
      id: existing?.id ?? newId(),
      kind,
      title: title.trim(),
      date,
      time,
      cost,
      currency,
      booked,
      paid,
      ref: ref.trim() || undefined,
      note: note.trim() || undefined,
    }
    write((items) => (existing ? items.map((x) => (x.id === item.id ? item : x)) : [...items, item]))
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!existing) return
    if (!(await confirmDelete())) return
    write((items) => items.filter((x) => x.id !== existing.id))
    onClose()
  }

  return (
    <Sheet title={t(existing ? 'trips.itemEdit' : 'trips.itemNew')} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      <Chips className="flex-wrap" value={kind} onChange={setKind} options={ITEM_KINDS.map((k) => ({ value: k, label: t(`trips.kind.${k}`), icon: ITEM_ICON[k] }))} />
      <Field label={t('common.title')} error={titleError && t('common.required')}>
        <TextInput
          value={title}
          onChange={(v) => {
            setTitle(v)
            setTitleError(false)
          }}
          placeholder={t('trips.itemTitlePh')}
          autoFocus={!existing}
          maxLength={60}
        />
      </Field>
      <FieldRow>
        <Field label={t('common.date')}>
          <DateInput value={date} onChange={setDate} clearable />
        </Field>
        <Field label={t('common.time')}>
          <TimeInput value={time} onChange={setTime} />
        </Field>
      </FieldRow>
      <Field label={t('trips.cost')}>
        <AmountInput value={cost} onChange={setCost} currency={currency} onCurrency={setCurrency} />
      </Field>
      <div className="mt-4 overflow-hidden rounded-control bg-surface shadow-card [&>*+*]:border-t [&>*+*]:border-line">
        <Toggle checked={booked} onChange={setBooked} label={t('trips.booked')} />
        <Toggle checked={paid} onChange={setPaid} label={t('trips.paid')} />
      </div>
      <Field label={t('trips.ref')} optional>
        <TextInput value={ref} onChange={setRef} autoCapitalize="characters" maxLength={30} />
      </Field>
      <Field label={t('common.note')} optional>
        <TextInput value={note} onChange={setNote} maxLength={120} />
      </Field>
      {existing && (
        <Button variant="danger" full icon="trash" className="mt-8" onClick={remove}>
          {t('trips.itemDelete')}
        </Button>
      )}
    </Sheet>
  )
}
