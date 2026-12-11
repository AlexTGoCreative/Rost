import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { parseAmount, symbolOf, toInputValue } from '@/lib/money'
import type { ColorSlot, Currency, ID } from '@/lib/types'
import { useStore } from '@/store/store'
import { useT } from '@/i18n'
import { haptic } from '@/native/haptics'
import { cx, IconTile, slotColor } from './basics'
import { Icon, PICKABLE_ICONS } from './icons'

const CONTROL = 'w-full min-h-[48px] rounded-control bg-surface px-3.5 text-body text-ink placeholder:text-ink-3 outline-none focus:ring-2 focus:ring-primary/60 shadow-card'

// ---------------------------------------------------------------- Field

/** The id a Field gives its control, so the label points at it. */
const FieldId = createContext<string | undefined>(undefined)

/**
 * Label above, control below, hint or error under it.
 *
 * Not a wrapping <label>: that would pass a tap anywhere in the field on to
 * the first button inside it (a chip, a segment). The label is tied to the
 * input by id instead, and the block is a named group for everything else.
 */
export function Field({
  label,
  hint,
  error,
  children,
  className,
  optional,
}: {
  label?: string
  hint?: string
  error?: string | false
  children: ReactNode
  className?: string
  optional?: boolean
}) {
  const t = useT()
  const id = useId()
  return (
    <div role="group" aria-labelledby={label ? `${id}-label` : undefined} className={cx('mt-4 block first:mt-0', className)}>
      {label && (
        <label id={`${id}-label`} htmlFor={id} className="mb-1.5 block px-1 text-footnote font-medium text-ink-2">
          {label}
          {optional && <span className="font-normal text-ink-3"> · {t('common.optional')}</span>}
        </label>
      )}
      <FieldId.Provider value={id}>{children}</FieldId.Provider>
      {error ? (
        <span role="alert" className="mt-1.5 flex items-center gap-1 px-1 text-footnote text-negative">
          <Icon name="alert" size={14} />
          {error}
        </span>
      ) : (
        hint && <span className="mt-1.5 block px-1 text-footnote text-ink-3">{hint}</span>
      )}
    </div>
  )
}

/** Two fields side by side. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="mt-4 grid grid-cols-2 gap-3 first:mt-0 [&>*]:mt-0">{children}</div>
}

// ---------------------------------------------------------------- text

export function TextInput({
  value,
  onChange,
  placeholder,
  autoFocus,
  type = 'text',
  inputMode,
  autoCapitalize = 'sentences',
  maxLength,
  onEnter,
  className,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoFocus?: boolean
  type?: 'text' | 'url' | 'search' | 'number' | 'password'
  inputMode?: 'text' | 'numeric' | 'decimal' | 'url' | 'search'
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters'
  maxLength?: number
  onEnter?: () => void
  className?: string
}) {
  const fieldId = useContext(FieldId)
  return (
    <input id={fieldId}
      type={type}
      inputMode={inputMode}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoFocus={autoFocus}
      autoCapitalize={autoCapitalize}
      autoComplete="off"
      maxLength={maxLength}
      enterKeyHint={onEnter ? 'done' : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && onEnter) {
          e.preventDefault()
          onEnter()
        }
      }}
      className={cx(CONTROL, className)}
    />
  )
}

export function TextArea({
  value,
  onChange,
  placeholder,
  rows = 3,
  autoFocus,
  className,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  rows?: number
  autoFocus?: boolean
  className?: string
}) {
  const fieldId = useContext(FieldId)
  return (
    <textarea id={fieldId}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      autoFocus={autoFocus}
      className={cx(CONTROL, 'resize-none py-3 leading-snug', className)}
    />
  )
}

/** A whole number (kilometres, a year, a day of the month). */
export function NumberInput({
  value,
  onChange,
  placeholder,
  suffix,
  min,
  max,
}: {
  value: number | undefined
  onChange: (v: number | undefined) => void
  placeholder?: string
  suffix?: string
  min?: number
  max?: number
}) {
  const fieldId = useContext(FieldId)
  return (
    <div className="relative">
      <input id={fieldId}
        type="text"
        inputMode="numeric"
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '')
          if (!digits) return onChange(undefined)
          let n = Number(digits)
          if (max !== undefined) n = Math.min(max, n)
          if (min !== undefined && digits.length >= String(min).length) n = Math.max(min, n)
          onChange(n)
        }}
        className={cx(CONTROL, suffix && 'pr-12')}
      />
      {suffix && <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-subhead text-ink-3">{suffix}</span>}
    </div>
  )
}

// ---------------------------------------------------------------- amount

/** A money field: number on the left, currency picker on the right. Value is in minor units. */
export function AmountInput({
  value,
  onChange,
  currency,
  onCurrency,
  autoFocus,
  placeholder = '0',
  hero,
}: {
  value: number
  onChange: (minor: number) => void
  currency: Currency
  /** Leave out to show the currency as plain text. */
  onCurrency?: (c: Currency) => void
  autoFocus?: boolean
  placeholder?: string
  /** Large centred style for the main amount of a form. */
  hero?: boolean
}) {
  const fieldId = useContext(FieldId)
  const t = useT()
  const lang = useStore((s) => s.settings.lang)
  const currencies = useStore((s) => s.settings.currencies)
  const [text, setText] = useState(() => toInputValue(value, lang))
  const last = useRef(value)

  // Follow outside changes (a preset, a reset) without fighting the user's typing.
  useEffect(() => {
    if (value !== last.current) {
      last.current = value
      setText(toInputValue(value, lang))
    }
  }, [value, lang])

  const options = currencies.includes(currency) ? currencies : [currency, ...currencies]

  const input = (
    <input id={fieldId}
      type="text"
      inputMode="decimal"
      autoFocus={autoFocus}
      value={text}
      placeholder={placeholder}
      aria-label="amount"
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d.,]/g, '')
        setText(raw)
        const minor = Math.abs(parseAmount(raw) ?? 0)
        last.current = minor
        onChange(minor)
      }}
      className={
        hero
          ? 'w-full min-w-0 bg-transparent text-center text-hero font-bold tracking-tight text-ink outline-none placeholder:text-ink-3/60'
          : 'min-h-[48px] w-full min-w-0 flex-1 bg-transparent px-3.5 text-body text-ink outline-none placeholder:text-ink-3'
      }
      style={hero ? { fontSize: 'max(2.75rem, 16px)' } : undefined}
    />
  )

  const picker = onCurrency ? (
    <span className="relative shrink-0">
      <select
        aria-label={t('common.currency')}
        value={currency}
        onChange={(e) => onCurrency(e.target.value)}
        className="absolute inset-x-0 -inset-y-2 w-full opacity-0"
      >
        {options.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <span
        aria-hidden
        className={cx(
          'pointer-events-none flex items-center gap-0.5 rounded-full bg-surface-2 font-semibold text-ink-2',
          hero ? 'px-3 py-1.5 text-subhead' : 'mr-2 px-2.5 py-1.5 text-footnote',
        )}
      >
        {currency}
        <Icon name="down" size={14} />
      </span>
    </span>
  ) : (
    <span className={cx('shrink-0 font-medium text-ink-3', hero ? 'text-title' : 'pr-3.5 text-subhead')}>{symbolOf(currency)}</span>
  )

  if (hero) {
    return (
      <div className="flex flex-col items-center gap-2 py-3">
        {input}
        {picker}
      </div>
    )
  }
  return (
    <div className="flex items-center rounded-control bg-surface shadow-card focus-within:ring-2 focus-within:ring-primary/60">
      {input}
      {picker}
    </div>
  )
}

// ---------------------------------------------------------------- date, time, select

export function DateInput({
  value,
  onChange,
  clearable,
  min,
  max,
}: {
  value: string | undefined
  onChange: (v: string | undefined) => void
  clearable?: boolean
  min?: string
  max?: string
}) {
  const fieldId = useContext(FieldId)
  const t = useT()
  return (
    <div className="relative">
      <input id={fieldId}
        type="date"
        value={value ?? ''}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value || undefined)}
        className={cx(CONTROL, 'py-3', clearable && value && 'pr-11', !value && 'text-ink-3')}
      />
      {clearable && value && (
        <button
          type="button"
          aria-label={t('common.clear')}
          onClick={(e) => {
            e.preventDefault()
            onChange(undefined)
          }}
          className="press absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-3"
        >
          <Icon name="x" size={16} />
        </button>
      )}
    </div>
  )
}

export function TimeInput({
  value,
  onChange,
  clearable = true,
}: {
  value: string | undefined
  onChange: (v: string | undefined) => void
  clearable?: boolean
}) {
  const fieldId = useContext(FieldId)
  const t = useT()
  return (
    <div className="relative">
      <input id={fieldId}
        type="time"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || undefined)}
        className={cx(CONTROL, 'py-3', clearable && value && 'pr-11', !value && 'text-ink-3')}
      />
      {clearable && value && (
        <button
          type="button"
          aria-label={t('common.clear')}
          onClick={(e) => {
            e.preventDefault()
            onChange(undefined)
          }}
          className="press absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-3"
        >
          <Icon name="x" size={16} />
        </button>
      )}
    </div>
  )
}

export interface Option<V extends string | number = string> {
  value: V
  label: string
}

/** The system picker, styled to match. */
export function Select<V extends string | number>({
  value,
  onChange,
  options,
  placeholder,
}: {
  value: V | undefined
  onChange: (v: V) => void
  options: Option<V>[]
  placeholder?: string
}) {
  const fieldId = useContext(FieldId)
  return (
    <div className="relative">
      <select id={fieldId}
        value={value === undefined ? '' : String(value)}
        onChange={(e) => {
          const hit = options.find((o) => String(o.value) === e.target.value)
          if (hit) onChange(hit.value)
        }}
        className={cx(CONTROL, 'appearance-none pr-10', value === undefined && 'text-ink-3')}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="down" size={18} className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-ink-3" />
    </div>
  )
}

// ---------------------------------------------------------------- toggle, segmented, chips

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  icon,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  hint?: string
  icon?: ReactNode
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        haptic('select')
        onChange(!checked)
      }}
      className="press flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-body text-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-footnote text-ink-3">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={cx(
          'relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200',
          checked ? 'bg-positive' : 'bg-surface-3',
        )}
        style={checked ? { background: '#30b65a' } : undefined}
      >
        <span
          className={cx(
            'absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_5px_rgba(0,0,0,0.25)] transition-transform duration-200 ease-ios',
            checked && 'translate-x-5',
          )}
        />
      </span>
    </button>
  )
}

export function Segmented<V extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: V
  onChange: (v: V) => void
  options: Option<V>[]
  className?: string
}) {
  const id = useId()
  return (
    <div role="tablist" className={cx('flex rounded-[12px] bg-surface-2 p-[3px]', className)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (!active) {
                haptic('select')
                onChange(o.value)
              }
            }}
            className="relative min-h-[36px] min-w-0 flex-1 rounded-[10px] px-2 text-footnote font-semibold after:absolute after:inset-x-0 after:-inset-y-1"
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-[10px] bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <span className={cx('relative block truncate', active ? 'text-ink' : 'text-ink-2')}>{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Pick-one chips in a row that scrolls sideways. */
export function Chips<V extends string | number>({
  value,
  onChange,
  options,
  className,
}: {
  value: V | undefined
  onChange: (v: V) => void
  options: (Option<V> & { icon?: string })[]
  className?: string
}) {
  return (
    <div className={cx('scroll-x -mx-4 flex gap-2 px-4 py-0.5', className)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={active}
            onClick={() => {
              haptic('select')
              onChange(o.value)
            }}
            className={cx(
              'press relative inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-subhead font-medium after:absolute after:inset-x-0 after:-inset-y-[3px]',
              active ? 'bg-primary-fill text-on-primary' : 'bg-surface text-ink-2 shadow-card',
            )}
          >
            {o.icon && <Icon name={o.icon} size={16} />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- pickers

export function ColorPicker({ value, onChange }: { value: ColorSlot; onChange: (c: ColorSlot) => void }) {
  const t = useT()
  return (
    <div role="radiogroup" aria-label={t('common.color')} className="flex justify-between rounded-control bg-surface px-2 py-1.5 shadow-card">
      {([1, 2, 3, 4, 5, 6, 7, 8] as ColorSlot[]).map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          aria-label={`${t('common.color')} ${c}`}
          onClick={() => {
            haptic('select')
            onChange(c)
          }}
          className="relative grid h-9 w-9 place-items-center rounded-full after:absolute after:-inset-1"
        >
          <span
            className={cx('grid h-7 w-7 place-items-center rounded-full text-white transition-transform', c === value && 'scale-110 ring-2 ring-offset-2 ring-offset-[var(--surface)]')}
            style={{ background: slotColor(c), ['--tw-ring-color' as string]: slotColor(c) }}
          >
            {c === value && <Icon name="check" size={14} strokeWidth={3} />}
          </span>
        </button>
      ))}
    </div>
  )
}

export function IconPicker({ value, onChange, color }: { value: string; onChange: (icon: string) => void; color: ColorSlot }) {
  const t = useT()
  return (
    <div role="radiogroup" aria-label={t('common.icon')} className="scroll-x -mx-4 px-4">
      <div className="grid w-max grid-flow-col grid-rows-2 gap-2 py-0.5">
        {PICKABLE_ICONS.map((name) => {
          const active = name === value
          return (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={name}
              onClick={() => {
                haptic('select')
                onChange(name)
              }}
              className={cx('press grid h-11 w-11 place-items-center rounded-[13px]', active ? '' : 'bg-surface text-ink-2 shadow-card')}
            >
              {active ? <IconTile icon={name} color={color} size="lg" className="!h-11 !w-11 !rounded-[13px]" /> : <Icon name={name} size={20} />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** A grid of categories to choose from. */
export function CategoryPicker({
  kind,
  value,
  onChange,
  onManage,
}: {
  kind: 'expense' | 'income'
  value: ID | undefined
  onChange: (id: ID) => void
  /** Shows a trailing "edit categories" tile. */
  onManage?: () => void
}) {
  const t = useT()
  const categories = useStore((s) => s.db.categories)
  const list = categories.filter((c) => c.kind === kind && (!c.archived || c.id === value)).sort((a, b) => a.order - b.order)
  return (
    <div role="radiogroup" aria-label={t('common.category')} className="grid grid-cols-4 gap-x-1 gap-y-3">
      {list.map((c) => {
        const active = c.id === value
        const name = c.name ?? t(`common.cat.${c.key}`)
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              haptic('select')
              onChange(c.id)
            }}
            className="press flex flex-col items-center gap-1.5 rounded-[14px] px-0.5 py-1"
          >
            <span
              className={cx('rounded-[17px] p-[3px] transition-shadow', active && 'ring-2')}
              style={active ? { ['--tw-ring-color' as string]: slotColor(c.color) } : undefined}
            >
              <IconTile icon={c.icon} color={c.color} size="lg" />
            </span>
            <span className={cx('line-clamp-2 min-h-[2.3em] text-center text-caption leading-tight', active ? 'font-semibold text-ink' : 'text-ink-2')}>
              {name}
            </span>
          </button>
        )
      })}
      {onManage && (
        <button type="button" onClick={onManage} className="press flex flex-col items-center gap-1.5 rounded-[14px] px-0.5 py-1">
          <span className="p-[3px]">
            <IconTile icon="pencil" tone="neutral" size="lg" />
          </span>
          <span className="line-clamp-2 min-h-[2.3em] text-center text-caption leading-tight text-ink-2">{t('common.edit')}</span>
        </button>
      )}
    </div>
  )
}

/** Category name in the current language. */
export function useCategoryName() {
  const t = useT()
  const categories = useStore((s) => s.db.categories)
  return (id: ID | undefined): string => {
    const c = categories.find((x) => x.id === id)
    if (!c) return t('common.cat.none')
    return c.name ?? t(`common.cat.${c.key}`)
  }
}

/** Account options for a <Select/>. */
export function useAccountOptions(includeId?: ID): Option<ID>[] {
  const accounts = useStore((s) => s.db.accounts)
  return accounts.filter((a) => !a.archived || a.id === includeId).map((a) => ({ value: a.id, label: `${a.name} · ${a.currency}` }))
}

/** Currency options for a <Select/>. */
export function useCurrencyOptions(includeCode?: Currency): Option<Currency>[] {
  const list = useStore((s) => s.settings.currencies)
  const all = includeCode && !list.includes(includeCode) ? [includeCode, ...list] : list
  return all.map((c) => ({ value: c, label: c }))
}
