import { useEffect, useRef, useState } from 'react'
import { AmountInput, Button, Chips, ColorPicker, confirmDelete, DateInput, Field, IconPicker, Sheet, TextArea, TextInput, useToday } from '@/ui'
import { useT } from '@/i18n'
import type { ColorSlot, Currency, GoalLink, ISODate } from '@/lib/types'
import type { SheetProps } from '@/nav/nav'
import { createGoal, deleteGoal } from '@/store/actions'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { Block } from './parts'

export interface GoalPreset {
  name?: string
  target?: number
  currency?: Currency
  deadline?: ISODate
  icon?: string
  color?: ColorSlot
  link?: GoalLink
  note?: string
}

const SUGGESTIONS = [
  { key: 'holiday', icon: 'plane' },
  { key: 'emergency', icon: 'piggy' },
  { key: 'car', icon: 'car' },
  { key: 'phone', icon: 'phone' },
  { key: 'laptop', icon: 'laptop' },
  { key: 'gifts', icon: 'gift' },
] as const

/** The record a new goal was made for should point back at it. */
function attachLink(link: GoalLink, goalId: string) {
  const { db, update } = useStore.getState()
  if (link.kind === 'trip' && db.trips.some((x) => x.id === link.id)) update('trips', link.id, { goalId })
  if (link.kind === 'wish' && db.wishes.some((x) => x.id === link.id)) update('wishes', link.id, { goalId })
  if (link.kind === 'car' && db.carDues.some((x) => x.id === link.id)) update('carDues', link.id, { goalId })
}

export function GoalSheet({ id, preset, onClose }: { id?: string; preset?: GoalPreset } & SheetProps) {
  const t = useT()
  const todayISO = useToday()
  // Read once: the form keeps its own copy while it is open.
  const [existing] = useState(() => (id ? useStore.getState().db.goals.find((g) => g.id === id) : undefined))
  const [init] = useState(() => {
    const { db, settings } = useStore.getState()
    return { currency: settings.baseCurrency, color: ((db.goals.length % 8) + 1) as ColorSlot }
  })

  const [name, setName] = useState(existing?.name ?? preset?.name ?? '')
  const [target, setTarget] = useState(existing?.target ?? preset?.target ?? 0)
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? preset?.currency ?? init.currency)
  const [deadline, setDeadline] = useState<ISODate | undefined>(existing?.deadline ?? preset?.deadline)
  const [icon, setIcon] = useState(existing?.icon ?? preset?.icon ?? 'target')
  const [color, setColor] = useState<ColorSlot>(existing?.color ?? preset?.color ?? init.color)
  const [note, setNote] = useState(existing?.note ?? preset?.note ?? '')
  const [suggestion, setSuggestion] = useState<string>()
  const [errors, setErrors] = useState<{ name?: string; target?: string }>({})

  const editing = !!existing
  const showSuggestions = !editing && !preset

  // The icon row scrolls sideways: bring the chosen icon into view when the
  // sheet opens and when a suggestion picks one, but not on a direct tap.
  const icons = useRef<HTMLDivElement>(null)
  const [reveal, setReveal] = useState(0)
  useEffect(() => {
    const row = icons.current?.querySelector<HTMLElement>('[role=radiogroup]')
    const chosen = row?.querySelector<HTMLElement>('[aria-checked=true]')
    if (!row || !chosen) return
    const target = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2
    row.scrollTo({ left: Math.max(0, target), behavior: reveal ? 'smooth' : 'auto' })
  }, [reveal])

  const save = () => {
    const next = {
      name: name.trim() ? undefined : t('common.required'),
      target: target > 0 ? undefined : t('common.amountRequired'),
    }
    setErrors(next)
    if (next.name || next.target) {
      haptic('warning')
      return
    }
    const fields = { name: name.trim(), target, currency, deadline, icon, color, note: note.trim() || undefined }
    if (existing) {
      useStore.getState().update('goals', existing.id, fields)
    } else {
      const goal = createGoal({ ...fields, link: preset?.link })
      if (preset?.link) attachLink(preset.link, goal.id)
    }
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!existing) return
    if (!(await confirmDelete(t('plans.goal.deleteTitle'), t('plans.goal.deleteText')))) return
    deleteGoal(existing.id)
    onClose()
  }

  return (
    <Sheet title={editing ? t('plans.goal.edit') : t('plans.goal.new')} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      <Field error={errors.target} className="[&>[role=alert]]:justify-center">
        <span className="block text-center text-footnote font-medium text-ink-3">{t('plans.goal.target')}</span>
        <AmountInput
          hero
          autoFocus={!editing && !preset?.target}
          value={target}
          onChange={(v) => {
            setTarget(v)
            if (errors.target) setErrors((e) => ({ ...e, target: undefined }))
          }}
          currency={currency}
          onCurrency={setCurrency}
        />
      </Field>

      {showSuggestions && (
        <Chips
          className="mt-2"
          value={suggestion}
          onChange={(key) => {
            const hit = SUGGESTIONS.find((s) => s.key === key)
            if (!hit) return
            setSuggestion(key)
            setName(t(`plans.goal.suggest.${hit.key}`))
            setIcon(hit.icon)
            setReveal((n) => n + 1)
            setErrors((e) => ({ ...e, name: undefined }))
          }}
          options={SUGGESTIONS.map((s) => ({ value: s.key as string, label: t(`plans.goal.suggest.${s.key}`), icon: s.icon }))}
        />
      )}

      <Field label={t('common.name')} error={errors.name}>
        <TextInput
          value={name}
          onChange={(v) => {
            setName(v)
            setSuggestion(undefined)
            if (errors.name) setErrors((e) => ({ ...e, name: undefined }))
          }}
          placeholder={t('plans.goal.namePlaceholder')}
          maxLength={60}
        />
      </Field>

      <Field label={t('plans.goal.deadline')} hint={deadline ? undefined : t('plans.goal.deadlineHint')} optional>
        <DateInput value={deadline} onChange={setDeadline} clearable min={todayISO} />
      </Field>

      <Block label={t('common.icon')}>
        <div ref={icons}>
          <IconPicker value={icon} onChange={setIcon} color={color} />
        </div>
      </Block>

      <Block label={t('common.color')}>
        <ColorPicker value={color} onChange={setColor} />
      </Block>

      <Field label={t('common.note')} optional>
        <TextArea value={note} onChange={setNote} placeholder={t('plans.goal.notePlaceholder')} rows={2} />
      </Field>

      {editing && (
        <Button variant="danger" full icon="trash" className="mt-6" onClick={remove}>
          {t('plans.goal.delete')}
        </Button>
      )}
    </Sheet>
  )
}
