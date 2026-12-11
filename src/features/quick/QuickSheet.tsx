import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Badge, Button, CategoryPicker, cx, Icon, IconTile, Money, Sheet, toast, useCategoryName, useDayLabel, useToday } from '@/ui'
import { useT } from '@/i18n'
import { parseQuick, type Intent, type Parsed, type QuickContext } from '@/lib/quick'
import { formatDate } from '@/lib/dates'
import { defaultAccountId } from '@/store/actions'
import { useStore } from '@/store/store'
import { nav, type SheetProps } from '@/nav/nav'
import { haptic } from '@/native/haptics'
import { carFor, commit, tripFor } from './commit'

const INTENTS: { intent: Intent; icon: string }[] = [
  { intent: 'expense', icon: 'out' },
  { intent: 'income', icon: 'in' },
  { intent: 'goal', icon: 'target' },
  { intent: 'wish', icon: 'gift' },
  { intent: 'task', icon: 'todo' },
  { intent: 'event', icon: 'calendar' },
  { intent: 'note', icon: 'note' },
  { intent: 'list', icon: 'basket' },
]

const FORMS: { intent: Intent; icon: string; open: () => void }[] = [
  { intent: 'expense', icon: 'out', open: () => nav.openSheet('tx', { preset: { type: 'expense' } }) },
  { intent: 'income', icon: 'in', open: () => nav.openSheet('tx', { preset: { type: 'income' } }) },
  { intent: 'task', icon: 'todo', open: () => nav.openSheet('task') },
  { intent: 'event', icon: 'calendar', open: () => nav.openSheet('event') },
  { intent: 'goal', icon: 'target', open: () => nav.openSheet('goal') },
  { intent: 'wish', icon: 'gift', open: () => nav.openSheet('wish') },
]

/**
 * The quick-entry sheet. One text field; what you type is parsed as you type
 * and shown back as a card, so you can see what will be saved before you
 * save it, and correct the type with one tap.
 */
export function QuickSheet({ onClose }: SheetProps) {
  const t = useT()
  const today = useToday()
  const dayLabel = useDayLabel()
  const categoryName = useCategoryName()
  const settings = useStore((s) => s.settings)
  const db = useStore((s) => s.db)
  const [text, setText] = useState('')
  const [override, setOverride] = useState<Intent | null>(null)
  const [category, setCategory] = useState<string | null>(null)
  const [pickCategory, setPickCategory] = useState(false)
  const [useGoal, setUseGoal] = useState(true)
  const input = useRef<HTMLTextAreaElement>(null)

  const ctx: QuickContext = useMemo(
    () => ({
      today,
      baseCurrency: settings.baseCurrency,
      categories: db.categories.filter((c) => !c.archived),
      goals: db.goals.filter((g) => !g.closedAt).map((g) => ({ id: g.id, name: g.name })),
      learned: settings.learned,
    }),
    [today, settings.baseCurrency, settings.learned, db.categories, db.goals],
  )

  const parsed: Parsed | null = useMemo(() => {
    const base = parseQuick(text, ctx)
    if (!base) return null
    if (!override || override === base.intent) return base
    // The user corrected the type: parse again as if the line began with it.
    const forced = parseQuick(text, ctx)!
    forced.intent = override
    if ((override === 'expense' || override === 'income') && !forced.date) forced.date = today
    if (override === 'event' && !forced.date) forced.date = today
    if (override === 'note') forced.title = forced.raw
    if (override === 'list' && !forced.items) {
      forced.items = forced.raw
        .split(/[,;\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
    }
    return forced
  }, [text, ctx, override, today])

  // A new line of text means a new guess; forget corrections made for the old one.
  useEffect(() => {
    if (!text.trim()) {
      setOverride(null)
      setCategory(null)
      setPickCategory(false)
      setUseGoal(true)
    }
  }, [text])

  useEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [text])

  const entry = parsed ? { ...parsed, categoryId: category ?? parsed.categoryId } : null
  const isMoney = entry && (entry.intent === 'expense' || entry.intent === 'income')
  const needsAmount = entry && (isMoney || entry.intent === 'goal') && !entry.amount
  const needsAccount = Boolean(isMoney && !defaultAccountId())
  const goal = entry?.goalId ? db.goals.find((g) => g.id === entry.goalId) : undefined
  const vehicleId = entry && entry.intent === 'expense' ? carFor(entry) : undefined
  const trip = entry && !vehicleId ? tripFor(entry) : undefined

  const openFull = () => {
    if (!entry) return
    onClose()
    const p = entry
    switch (p.intent) {
      case 'expense':
      case 'income':
        nav.openSheet('tx', {
          preset: { type: p.intent, amount: p.amount, currency: p.currency, date: p.date, categoryId: p.categoryId, note: p.title || undefined },
        })
        break
      case 'goal':
        if (goal && useGoal) nav.openSheet('contribute', { goalId: goal.id })
        else nav.openSheet('goal', { preset: { name: p.title, target: p.amount, currency: p.currency, deadline: p.date } })
        break
      case 'wish':
        nav.openSheet('wish', { preset: { name: p.title, price: p.amount, currency: p.currency, targetDate: p.date } })
        break
      case 'task':
        nav.openSheet('task', { preset: { title: p.title, due: p.date, time: p.time, remind: p.remind } })
        break
      case 'event':
        nav.openSheet('event', { preset: { title: p.title, date: p.date, time: p.time } })
        break
      default:
        save()
    }
  }

  const save = () => {
    if (!entry) return
    if (needsAmount || needsAccount) return openFull()
    const done = commit(entry, { shoppingList: t('quick.shoppingList'), noTitle: t('quick.noTitle') }, useGoal)
    if (!done) return
    haptic('success')
    onClose()
    const label = done.label.length > 28 ? done.label.slice(0, 27) + '…' : done.label
    toast(
      entry.intent === 'list' || (entry.intent === 'goal' && goal && useGoal) ? t('quick.addedTo', { name: label }) : `${t('quick.added')}: ${label}`,
      { tone: 'success', action: { label: t('common.undo'), onClick: done.undo } },
    )
  }

  const dateText = entry?.date ? dayLabel(entry.date, { weekday: true }) : undefined

  return (
    <Sheet
      title={t('quick.title')}
      onClose={onClose}
      footer={
        entry ? (
          <div className="flex gap-2">
            {entry.intent !== 'note' && entry.intent !== 'list' && !needsAmount && !needsAccount && (
              <Button variant="secondary" size="lg" onClick={openFull}>
                {t('quick.details')}
              </Button>
            )}
            <Button size="lg" full onClick={save} icon={needsAmount || needsAccount ? undefined : 'check'}>
              {needsAccount ? t('quick.addAccount') : needsAmount ? t('common.continue') : t('quick.add')}
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="rounded-card bg-surface shadow-card">
        <textarea
          ref={input}
          autoFocus
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              save()
            }
          }}
          placeholder={t('quick.placeholder')}
          enterKeyHint="done"
          autoCapitalize="sentences"
          aria-label={t('quick.title')}
          className="block w-full resize-none bg-transparent p-4 text-title leading-snug font-medium text-ink outline-none placeholder:text-ink-3"
          style={{ fontSize: 'max(1.25rem, 16px)' }}
        />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {entry ? (
          <motion.div key="preview" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
            <p className="mt-5 mb-2 px-1 text-footnote font-medium text-ink-2">{t('quick.understood')}</p>
            <div className="scroll-x -mx-4 flex gap-2 px-4 pb-1">
              {INTENTS.map((it) => {
                const active = it.intent === entry.intent
                return (
                  <button
                    key={it.intent}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      haptic('select')
                      setOverride(it.intent)
                      setCategory(null)
                    }}
                    className={cx(
                      'press relative inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-subhead font-medium after:absolute after:inset-x-0 after:-inset-y-[3px]',
                      active ? 'bg-primary-fill text-on-primary' : 'bg-surface text-ink-2 shadow-card',
                    )}
                  >
                    <Icon name={it.icon} size={16} />
                    {t(`quick.intent.${it.intent}`)}
                  </button>
                )
              })}
            </div>

            <div className="mt-3 rounded-card bg-surface p-4 shadow-card">
              <div className="flex items-start gap-3">
                {isMoney ? (
                  (() => {
                    const cat = db.categories.find((c) => c.id === entry.categoryId)
                    return <IconTile icon={vehicleId ? 'car' : (cat?.icon ?? 'dots')} color={vehicleId ? 7 : (cat?.color ?? 6)} size="lg" />
                  })()
                ) : (
                  <IconTile icon={INTENTS.find((i) => i.intent === entry.intent)!.icon} tone="primary" size="lg" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="selectable text-headline font-semibold break-words text-ink">
                    {entry.intent === 'list'
                      ? t('quick.shoppingList')
                      : entry.intent === 'goal' && goal && useGoal
                        ? goal.name
                        : entry.title || t('quick.noTitle')}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {isMoney && (
                      <button type="button" onClick={() => setPickCategory((v) => !v)} aria-expanded={pickCategory} aria-label={t('quick.changeCategory')} className="press -my-2.5 inline-flex min-h-[44px] items-center">
                        <Badge tone={entry.categoryId ? 'neutral' : 'warning'} icon={entry.categoryId ? undefined : 'alert'}>
                          {vehicleId ? categoryName('cat_car') : entry.categoryId ? categoryName(entry.categoryId) : t('quick.unknownCategory')}
                          <Icon name="down" size={12} />
                        </Badge>
                      </button>
                    )}
                    {dateText && (
                      <Badge icon="calendar">
                        {entry.intent === 'goal' || entry.intent === 'wish' ? t('quick.by', { date: formatDate(entry.date!, t.lang) }) : dateText}
                      </Badge>
                    )}
                    {entry.time && <Badge icon="clock">{entry.time}</Badge>}
                    {entry.intent === 'task' && entry.remind && entry.date && <Badge icon="bell">{t('quick.withReminder')}</Badge>}
                    {entry.intent === 'list' && <Badge>{t.n('quick.items', entry.items?.length ?? 0)}</Badge>}
                    {entry.odometer ? <Badge icon="gauge">{entry.odometer.toLocaleString(t.lang === 'ro' ? 'ro-RO' : 'en-GB')} km</Badge> : null}
                  </div>
                </div>
                {entry.amount && entry.intent !== 'task' && entry.intent !== 'event' && entry.intent !== 'note' && entry.intent !== 'list' ? (
                  <Money
                    amount={entry.intent === 'expense' ? -entry.amount : entry.amount}
                    currency={entry.currency}
                    colored={entry.intent === 'income'}
                    className="shrink-0 text-headline font-semibold text-ink"
                  />
                ) : null}
              </div>

              {entry.intent === 'list' && entry.items && entry.items.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-line pt-3">
                  {entry.items.map((it, i) => (
                    <li key={i} className="flex items-center gap-2 text-subhead text-ink-2">
                      <span aria-hidden className="h-4 w-4 rounded-full border-2 border-line-strong" />
                      {it}
                    </li>
                  ))}
                </ul>
              )}

              {(vehicleId || trip || entry.intent === 'list' || needsAmount || needsAccount) && (
                <p className={cx('mt-3 flex items-center gap-1.5 border-t border-line pt-3 text-footnote', needsAmount || needsAccount ? 'text-warning' : 'text-ink-3')}>
                  <Icon name={needsAmount || needsAccount ? 'alert' : 'info'} size={14} />
                  {needsAccount
                    ? t('quick.needAccount')
                    : needsAmount
                      ? t('quick.needAmount')
                      : vehicleId
                        ? t('quick.carLog')
                        : trip
                          ? t('quick.tripExpense', { name: trip.name })
                          : t('quick.toList')}
                </p>
              )}

              {entry.intent === 'goal' && goal && (
                <div className="mt-3 flex gap-2 border-t border-line pt-3">
                  {[true, false].map((v) => (
                    <button
                      key={String(v)}
                      type="button"
                      aria-pressed={useGoal === v}
                      onClick={() => setUseGoal(v)}
                      className={cx(
                        'press min-h-[44px] min-w-0 flex-1 truncate rounded-[12px] px-3 text-footnote font-semibold',
                        useGoal === v ? 'bg-primary-soft text-primary' : 'bg-surface-2 text-ink-2',
                      )}
                    >
                      {v ? t('quick.addToGoal', { name: goal.name }) : t('quick.newGoal')}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isMoney && pickCategory && !vehicleId && (
              <div className="mt-3 rounded-card bg-surface p-3 shadow-card">
                <CategoryPicker
                  kind={entry.intent as 'expense' | 'income'}
                  value={entry.categoryId}
                  onChange={(id) => {
                    setCategory(id)
                    setPickCategory(false)
                  }}
                />
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div key="help" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
            <p className="mt-3 px-1 text-footnote text-ink-3">{t('quick.hint')}</p>
            <p className="mt-5 mb-2 px-1 text-footnote font-medium text-ink-2">{t('quick.examples')}</p>
            <div className="overflow-hidden rounded-card bg-surface shadow-card [&>*+*]:border-t [&>*+*]:border-line">
              {['ex1', 'ex2', 'ex3', 'ex4', 'ex5', 'ex6'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setText(t(`quick.${k}`))
                    input.current?.focus()
                  }}
                  className="press flex min-h-[46px] w-full items-center gap-2 px-4 py-2 text-left text-subhead text-ink-2"
                >
                  <Icon name="sparkles" size={15} className="shrink-0 text-ink-3" />
                  <span className="min-w-0 flex-1">{t(`quick.${k}`)}</span>
                </button>
              ))}
            </div>
            <p className="mt-5 mb-2 px-1 text-footnote font-medium text-ink-2">{t('quick.orOpen')}</p>
            <div className="grid grid-cols-3 gap-2">
              {FORMS.map((f) => (
                <button
                  key={f.intent}
                  type="button"
                  onClick={() => {
                    onClose()
                    f.open()
                  }}
                  className="press flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-[16px] bg-surface text-footnote font-medium text-ink-2 shadow-card"
                >
                  <Icon name={f.icon} size={20} className="text-primary" />
                  {t(`quick.intent.${f.intent}`)}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  )
}
