import { useState } from 'react'
import { Button, DateInput, Field, FieldRow, Select, Sheet, TextArea, TextInput, TimeInput, confirmDelete, useToday, type Option } from '@/ui'
import { useT } from '@/i18n'
import type { CalEvent } from '@/lib/types'
import { useStore } from '@/store/store'
import type { SheetProps } from '@/nav/nav'
import { haptic } from '@/native/haptics'

/** Minutes before the event; -1 stands for "no reminder" in the picker. */
const REMIND_CHOICES = [-1, 0, 10, 30, 60, 1440]

/** Add or edit a calendar event. */
export function EventSheet({ id, preset, onClose }: { id?: string; preset?: Partial<CalEvent> } & SheetProps) {
  const t = useT()
  const today = useToday()
  const notificationsOn = useStore((s) => s.settings.notifications)
  const [initial] = useState<Partial<CalEvent>>(() => (id ? useStore.getState().db.events.find((x) => x.id === id) : undefined) ?? preset ?? {})
  const editing = Boolean(id)

  const [title, setTitle] = useState(initial.title ?? '')
  const [date, setDate] = useState<string | undefined>(initial.date ?? today)
  const [endDate, setEndDate] = useState(initial.endDate)
  const [time, setTime] = useState(initial.time)
  const [location, setLocation] = useState(initial.location ?? '')
  const [remind, setRemind] = useState(initial.remindMinutes ?? -1)
  const [note, setNote] = useState(initial.note ?? '')
  const [errors, setErrors] = useState<{ title?: string; date?: string; endDate?: string }>({})

  const save = () => {
    const name = title.trim()
    const found: typeof errors = {}
    if (!name) found.title = t('common.required')
    if (!date) found.date = t('agenda.dateRequired')
    if (date && endDate && endDate < date) found.endDate = t('agenda.endBeforeStart')
    if (found.title || found.date || found.endDate || !date) return setErrors(found)

    const data = {
      title: name,
      date,
      // An end on the same day adds nothing.
      endDate: endDate && endDate > date ? endDate : undefined,
      time,
      location: location.trim() || undefined,
      remindMinutes: remind < 0 ? undefined : remind,
      note: note.trim() || undefined,
    }
    const st = useStore.getState()
    if (id) st.update('events', id, data)
    else st.add('events', data)
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!id || !(await confirmDelete(t('agenda.deleteEventTitle')))) return
    useStore.getState().remove('events', id)
    haptic('success')
    onClose()
  }

  const remindOptions: Option<number>[] = (REMIND_CHOICES.includes(remind) ? REMIND_CHOICES : [...REMIND_CHOICES, remind]).map((value) => ({
    value,
    label: value < 0 ? t('agenda.remind.none') : REMIND_CHOICES.includes(value) ? t(`agenda.remind.${value}`) : t.n('common.days', Math.round(value / 1440)),
  }))

  return (
    <Sheet title={t(editing ? 'agenda.editEvent' : 'agenda.newEvent')} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      <Field label={t('common.title')} error={errors.title}>
        <TextInput
          value={title}
          onChange={(v) => {
            setTitle(v)
            if (errors.title) setErrors((e) => ({ ...e, title: undefined }))
          }}
          placeholder={t('agenda.eventTitlePh')}
          autoFocus={!editing}
          onEnter={save}
        />
      </Field>

      <FieldRow>
        <Field label={t('common.date')} error={errors.date}>
          <DateInput
            value={date}
            onChange={(v) => {
              setDate(v)
              setErrors((e) => ({ ...e, date: undefined, endDate: undefined }))
            }}
          />
        </Field>
        <Field label={t('common.time')}>
          <TimeInput value={time} onChange={setTime} />
        </Field>
      </FieldRow>

      <Field label={t('agenda.endDate')} optional error={errors.endDate}>
        <DateInput
          value={endDate}
          min={date}
          clearable
          onChange={(v) => {
            setEndDate(v)
            setErrors((e) => ({ ...e, endDate: undefined }))
          }}
        />
      </Field>

      <Field label={t('agenda.location')} optional>
        <TextInput value={location} onChange={setLocation} placeholder={t('agenda.locationPh')} />
      </Field>

      <Field label={t('common.reminder')} hint={remind >= 0 && !notificationsOn ? t('agenda.remindHintOff') : undefined}>
        <Select<number> value={remind} onChange={setRemind} options={remindOptions} />
      </Field>

      <Field label={t('common.note')} optional>
        <TextArea value={note} onChange={setNote} placeholder={t('agenda.notePh')} />
      </Field>

      {editing && (
        <Button variant="danger" full icon="trash" className="mt-6" onClick={remove}>
          {t('common.delete')}
        </Button>
      )}
    </Sheet>
  )
}
