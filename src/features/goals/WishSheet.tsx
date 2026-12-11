import { useRef, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import {
  AmountInput,
  Button,
  confirmDelete,
  DateInput,
  Field,
  Icon,
  Money,
  Ring,
  Segmented,
  Sheet,
  TextArea,
  TextInput,
  toast,
} from '@/ui'
import { useT } from '@/i18n'
import { formatDate } from '@/lib/dates'
import type { Currency, ISODate, Priority, Wish } from '@/lib/types'
import { nav, useNav, type SheetProps } from '@/nav/nav'
import { createGoal, deleteWish } from '@/store/actions'
import { goalSaved } from '@/store/finance'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { normalizeUrl } from './logic'
import { Block, dateOfStamp, ON_PAGE } from './parts'

/** Opens a goal, unless that goal's screen is already the one underneath. */
function showGoal(id: string) {
  const top = useNav.getState().stack.at(-1)
  if (top?.name === 'goal' && top.params.id === id) return
  nav.push('goal', { id })
}

export function WishSheet({ id, preset, onClose }: { id?: string; preset?: Partial<Wish> } & SheetProps) {
  const t = useT()
  // Live, so the goal and bought state shown below follow changes made from here.
  const live = useStore((s) => (id ? s.db.wishes.find((w) => w.id === id) : undefined))
  // Keep the last copy so the sheet does not change shape while it slides away after a delete.
  const last = useRef(live)
  if (live) last.current = live
  const existing = live ?? last.current
  const goal = useStore((s) => (existing?.goalId ? s.db.goals.find((g) => g.id === existing.goalId) : undefined))
  const saved = useStore((s) => (goal ? Math.max(0, goalSaved(s.db, goal.id)) : 0))
  const [start] = useState(() => existing ?? preset ?? {})
  const [baseCurrency] = useState(() => useStore.getState().settings.baseCurrency)

  const [name, setName] = useState(start.name ?? '')
  const [price, setPrice] = useState(start.price ?? 0)
  const [currency, setCurrency] = useState<Currency>(start.currency ?? baseCurrency)
  const [priority, setPriority] = useState<Priority>(start.priority ?? 2)
  const [targetDate, setTargetDate] = useState<ISODate | undefined>(start.targetDate)
  const [url, setUrl] = useState(start.url ?? '')
  const [note, setNote] = useState(start.note ?? '')
  const [errors, setErrors] = useState<{ name?: string; price?: string }>({})

  const editing = !!existing
  const wanted = !!existing && !existing.boughtAt

  const validate = () => {
    const next = {
      name: name.trim() ? undefined : t('common.required'),
      price: price > 0 ? undefined : t('common.amountRequired'),
    }
    setErrors(next)
    if (next.name || next.price) {
      haptic('warning')
      return null
    }
    return {
      name: name.trim(),
      price,
      currency,
      priority,
      targetDate,
      url: normalizeUrl(url) || undefined,
      note: note.trim() || undefined,
    }
  }

  const save = () => {
    const fields = validate()
    if (!fields) return
    if (existing) useStore.getState().update('wishes', existing.id, fields)
    else useStore.getState().add('wishes', { ...fields, goalId: preset?.goalId })
    haptic('success')
    onClose()
  }

  // The three actions below also keep what was typed, so nothing is lost on the way.
  const bought = () => {
    if (!existing) return
    const fields = validate()
    if (!fields) return
    useStore.getState().update('wishes', existing.id, fields)
    onClose()
    nav.openSheet('buyWish', { id: existing.id })
  }

  const makeGoal = () => {
    if (!existing) return
    const fields = validate()
    if (!fields) return
    const created = createGoal({
      name: fields.name,
      target: fields.price,
      currency: fields.currency,
      deadline: fields.targetDate,
      icon: 'gift',
      link: { kind: 'wish', id: existing.id },
    })
    useStore.getState().update('wishes', existing.id, { ...fields, goalId: created.id })
    haptic('success')
    toast(t('plans.wish.goalCreated'), { tone: 'success' })
    onClose()
    showGoal(created.id)
  }

  const remove = async () => {
    if (!existing) return
    if (!(await confirmDelete())) return
    deleteWish(existing.id)
    onClose()
  }

  const link = normalizeUrl(url)

  return (
    <Sheet title={editing ? t('plans.wish.edit') : t('plans.wish.new')} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      <Field error={errors.price} className="[&>[role=alert]]:justify-center">
        <span className="block text-center text-footnote font-medium text-ink-3">{t('plans.wish.price')}</span>
        <AmountInput
          hero
          autoFocus={!editing && !start.price}
          value={price}
          onChange={(v) => {
            setPrice(v)
            if (errors.price) setErrors((e) => ({ ...e, price: undefined }))
          }}
          currency={currency}
          onCurrency={setCurrency}
        />
      </Field>

      <Field label={t('common.name')} error={errors.name}>
        <TextInput
          value={name}
          onChange={(v) => {
            setName(v)
            if (errors.name) setErrors((e) => ({ ...e, name: undefined }))
          }}
          placeholder={t('plans.wish.namePlaceholder')}
          maxLength={80}
        />
      </Field>

      <Block label={t('common.priority')}>
        <Segmented<'1' | '2' | '3'>
          value={String(priority) as '1' | '2' | '3'}
          onChange={(v) => setPriority(Number(v) as Priority)}
          options={[
            { value: '1', label: t('common.priority.1') },
            { value: '2', label: t('common.priority.2') },
            { value: '3', label: t('common.priority.3') },
          ]}
        />
      </Block>

      <Field label={t('plans.wish.targetDate')} optional>
        <DateInput value={targetDate} onChange={setTargetDate} clearable />
      </Field>

      <Field label={t('common.link')} optional>
        <TextInput value={url} onChange={setUrl} type="url" inputMode="url" autoCapitalize="none" placeholder={t('plans.wish.linkPlaceholder')} />
      </Field>

      <Field label={t('common.note')} optional>
        <TextArea value={note} onChange={setNote} placeholder={t('plans.wish.notePlaceholder')} rows={2} />
      </Field>

      {existing && (
        <div className="mt-6 space-y-3">
          {existing.boughtAt && (
            <p className="flex items-center justify-center gap-1.5 text-subhead font-medium text-positive">
              <Icon name="ok" size={16} />
              {t('plans.wish.boughtOn', { date: formatDate(dateOfStamp(existing.boughtAt), t.lang) })}
            </p>
          )}

          {goal && (
            <button
              type="button"
              onClick={() => {
                onClose()
                showGoal(goal.id)
              }}
              className="press flex w-full items-center gap-3.5 rounded-card bg-surface px-4 py-3.5 text-left shadow-card"
            >
              <Ring value={goal.target > 0 ? saved / goal.target : 0} size={44} stroke={5} color={goal.color}>
                <span className="tnum">{goal.target > 0 ? Math.min(100, Math.round((saved / goal.target) * 100)) : 0}%</span>
              </Ring>
              <span className="min-w-0 flex-1">
                <span className="block text-footnote text-ink-3">{t('plans.wish.goal')}</span>
                <span className="mt-0.5 block text-subhead text-ink-3">
                  <Money amount={saved} currency={goal.currency} className="font-semibold text-ink" /> {t('common.of')}{' '}
                  <Money amount={goal.target} currency={goal.currency} />
                </span>
              </span>
              <Icon name="right" size={18} className="shrink-0 text-ink-3 opacity-70" />
            </button>
          )}

          {wanted && (
            <Button size="lg" full icon="check" onClick={bought}>
              {t('plans.wish.buy')}
            </Button>
          )}
          {wanted && !goal && (
            <Button variant="soft" full icon="target" onClick={makeGoal}>
              {t('plans.wish.createGoal')}
            </Button>
          )}
          {link && (
            <Button variant="secondary" full className={ON_PAGE} onClick={() => window.open(link, '_blank', 'noopener')}>
              <ExternalLink size={18} strokeWidth={1.9} aria-hidden />
              {t('plans.wish.openLink')}
            </Button>
          )}
          {existing.boughtAt && (
            <Button variant="secondary" full icon="repeat" className={ON_PAGE} onClick={() => useStore.getState().update('wishes', existing.id, { boughtAt: undefined })}>
              {t('plans.wish.unbuy')}
            </Button>
          )}
          <Button variant="danger" full icon="trash" onClick={remove}>
            {t('plans.wish.delete')}
          </Button>
        </div>
      )}
    </Sheet>
  )
}
