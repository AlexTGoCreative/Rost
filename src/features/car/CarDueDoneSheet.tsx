import { useEffect, useState } from 'react'
import { AmountInput, DateInput, Field, FieldRow, Icon, NumberInput, Sheet } from '@/ui'
import { useT } from '@/i18n'
import type { SheetProps } from '@/nav/nav'
import { addMonths, formatDate, today } from '@/lib/dates'
import { completeCarDue } from '@/store/actions'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { formatNumber } from './calc'
import { useDueLabel } from './parts'

/** "Done": logs the deadline as a cost and schedules the next one. */
export function CarDueDoneSheet({ id, onClose }: { id: string } & SheetProps) {
  const t = useT()
  // A snapshot: marking it done may remove the row while the sheet is still closing.
  const [due] = useState(() => useStore.getState().db.carDues.find((d) => d.id === id))
  const vehicle = useStore((s) => s.db.vehicles.find((v) => v.id === due?.vehicleId))
  const base = useStore((s) => s.settings.baseCurrency)
  const dueLabel = useDueLabel()
  const [date, setDate] = useState(today())
  const [cost, setCost] = useState(due?.estCost ?? 0)
  const [odometer, setOdometer] = useState<number | undefined>(undefined)

  useEffect(() => {
    if (!due) onClose()
  }, [due, onClose])
  if (!due) return null

  const label = dueLabel(due)
  const repeats = !!due.everyMonths || !!due.everyKm
  const next = [
    due.everyMonths ? formatDate(addMonths(date, due.everyMonths), t.lang, { year: true }) : undefined,
    due.everyKm && odometer ? t('car.atKm', { km: formatNumber(odometer + due.everyKm, t.lang) }) : undefined,
  ].filter(Boolean)

  const notes = [
    repeats ? (next.length ? t('car.doneNext', { when: next.join(' · ') }) : undefined) : t('car.doneRemove'),
    cost > 0 ? t('car.doneExpense') : undefined,
    due.goalId ? t('car.doneGoal') : undefined,
  ].filter(Boolean)

  const save = () => {
    completeCarDue(due.id, { date, cost, odometer, note: label })
    haptic('success')
    onClose()
  }

  return (
    <Sheet title={label} onClose={onClose} action={{ label: t('common.done'), onClick: save }}>
      <Field label={t('car.doneCost')}>
        <AmountInput hero value={cost} onChange={setCost} currency={due.currency ?? base} />
      </Field>
      <FieldRow>
        <Field label={t('car.doneDate')}>
          <DateInput value={date} onChange={(v) => setDate(v ?? today())} max={today()} />
        </Field>
        <Field label={t('car.odometer')} optional>
          <NumberInput
            value={odometer}
            onChange={setOdometer}
            suffix="km"
            placeholder={vehicle?.odometer ? formatNumber(vehicle.odometer, t.lang) : undefined}
            max={9_999_999}
          />
        </Field>
      </FieldRow>
      {notes.length > 0 && (
        <ul className="mt-5 space-y-2 rounded-control bg-surface-2 px-3.5 py-3">
          {notes.map((text) => (
            <li key={text} className="flex items-start gap-2 text-footnote text-ink-2">
              <Icon name="info" size={15} className="mt-[2px] shrink-0 text-ink-3" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
