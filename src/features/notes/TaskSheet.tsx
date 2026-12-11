import { useState } from 'react'
import {
  Button,
  Chips,
  DateInput,
  Field,
  FieldRow,
  Group,
  IconTile,
  Segmented,
  Select,
  Sheet,
  TextArea,
  TextInput,
  TimeInput,
  Toggle,
  confirmDelete,
  cx,
  useToday,
  type Option,
} from '@/ui'
import { useT } from '@/i18n'
import { addDays } from '@/lib/dates'
import type { Priority, Task } from '@/lib/types'
import { useStore } from '@/store/store'
import type { SheetProps } from '@/nav/nav'
import { haptic } from '@/native/haptics'

type Repeat = NonNullable<Task['repeat']> | 'never'
type PriorityChoice = 'none' | '1' | '2' | '3'

/** Add or edit a task. */
export function TaskSheet({ id, preset, onClose }: { id?: string; preset?: Partial<Task> } & SheetProps) {
  const t = useT()
  const today = useToday()
  const notificationsOn = useStore((s) => s.settings.notifications)
  const [initial] = useState<Partial<Task>>(() => (id ? useStore.getState().db.tasks.find((x) => x.id === id) : undefined) ?? preset ?? {})
  const editing = Boolean(id)

  const [title, setTitle] = useState(initial.title ?? '')
  const [due, setDue] = useState(initial.due)
  const [time, setTime] = useState(initial.time)
  const [remind, setRemind] = useState(Boolean(initial.remind))
  const [priority, setPriority] = useState<Priority | undefined>(initial.priority)
  const [repeat, setRepeat] = useState<Repeat>(initial.repeat ?? 'never')
  const [note, setNote] = useState(initial.note ?? '')
  const [errors, setErrors] = useState<{ title?: string; repeat?: string }>({})

  // A time, a reminder and a repeat all hang on the date: they go when it goes.
  const changeDue = (next: string | undefined) => {
    setDue(next)
    if (!next) {
      setTime(undefined)
      setRemind(false)
      setRepeat('never')
    }
    setErrors((e) => ({ ...e, repeat: undefined }))
  }

  const save = () => {
    const name = title.trim()
    if (!name) return setErrors({ title: t('common.required') })
    if (repeat !== 'never' && !due) return setErrors({ repeat: t('notes.repeatNeedsDate') })
    const data = {
      title: name,
      due,
      time: due ? time : undefined,
      priority,
      note: note.trim() || undefined,
      remind: due && remind ? true : undefined,
      repeat: repeat === 'never' ? undefined : repeat,
    }
    const st = useStore.getState()
    if (id) st.update('tasks', id, data)
    else st.add('tasks', { ...data, done: false })
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!id || !(await confirmDelete(t('notes.deleteTaskTitle')))) return
    useStore.getState().remove('tasks', id)
    haptic('success')
    onClose()
  }

  const repeatOptions: Option<Repeat>[] = (['never', 'daily', 'weekly', 'monthly', 'yearly'] as Repeat[])
    // "Every 3 months" is not offered, but a task that already has it keeps it.
    .concat(repeat === 'quarterly' ? ['quarterly'] : [])
    .map((value) => ({ value, label: t(`common.freq.${value}`) }))

  return (
    <Sheet
      title={t(editing ? 'notes.editTask' : 'notes.newTask')}
      onClose={onClose}
      action={{ label: t('common.save'), onClick: save }}
    >
      <Field label={t('common.title')} error={errors.title}>
        <TextInput
          value={title}
          onChange={(v) => {
            setTitle(v)
            if (errors.title) setErrors((e) => ({ ...e, title: undefined }))
          }}
          placeholder={t('notes.taskTitlePh')}
          autoFocus={!editing}
          onEnter={save}
        />
      </Field>

      <FieldRow>
        <Field label={t('notes.due')}>
          <DateInput value={due} onChange={changeDue} clearable />
        </Field>
        <Field label={t('common.time')}>
          <TimeInput
            value={time}
            onChange={(v) => {
              setTime(v)
              if (v && !due) setDue(today)
            }}
          />
        </Field>
      </FieldRow>
      <Chips
        className="mt-2.5"
        value={due}
        onChange={changeDue}
        options={[
          { value: today, label: t('common.today') },
          { value: addDays(today, 1), label: t('common.tomorrow') },
          { value: addDays(today, 7), label: t('notes.nextWeek') },
        ]}
      />

      <div className={cx('mt-4 transition-opacity', !due && 'opacity-50')} inert={!due}>
        <Group>
          <Toggle
            checked={remind}
            onChange={setRemind}
            label={t('notes.remindMe')}
            hint={!due ? t('notes.remindNeedsDate') : notificationsOn ? t('notes.remindHintOn') : t('notes.remindHintOff')}
            icon={<IconTile icon="bell" tone="primary" size="sm" />}
          />
        </Group>
      </div>

      <Field label={t('common.priority')}>
        <Segmented<PriorityChoice>
          value={priority ? (String(priority) as PriorityChoice) : 'none'}
          onChange={(v) => setPriority(v === 'none' ? undefined : (Number(v) as Priority))}
          options={[
            { value: 'none', label: t('notes.priority.none') },
            { value: '1', label: t('common.priority.1') },
            { value: '2', label: t('common.priority.2') },
            { value: '3', label: t('common.priority.3') },
          ]}
        />
      </Field>

      <Field label={t('common.repeat')} error={errors.repeat}>
        <Select<Repeat>
          value={repeat}
          onChange={(v) => {
            setRepeat(v)
            if (v !== 'never' && !due) setDue(today)
            setErrors((e) => ({ ...e, repeat: undefined }))
          }}
          options={repeatOptions}
        />
      </Field>

      <Field label={t('common.note')} optional>
        <TextArea value={note} onChange={setNote} placeholder={t('notes.notePh')} />
      </Field>

      {editing && (
        <Button variant="danger" full icon="trash" className="mt-6" onClick={remove}>
          {t('common.delete')}
        </Button>
      )}
    </Sheet>
  )
}
