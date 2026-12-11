import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'
import { formatMoney, type MoneyFormat } from '@/lib/money'
import type { ColorSlot, Currency } from '@/lib/types'
import { useStore } from '@/store/store'
import { haptic } from '@/native/haptics'
import { Icon } from './icons'

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

export const slotColor = (slot: ColorSlot | number | undefined) => `var(--s${slot ?? 1})`

// ---------------------------------------------------------------- Button

type Variant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger'
type Size = 'lg' | 'md' | 'sm'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  icon?: string
  full?: boolean
}

const VARIANT: Record<Variant, string> = {
  primary: 'bg-primary-fill text-on-primary',
  // Sits on the page as well as on cards, so it needs the stronger inset tone.
  secondary: 'bg-surface-3 text-ink',
  soft: 'bg-primary-soft text-primary',
  ghost: 'bg-transparent text-primary',
  danger: 'bg-negative-soft text-negative',
}
const SIZE: Record<Size, string> = {
  lg: 'min-h-[52px] px-5 text-body rounded-[16px] gap-2',
  md: 'min-h-[44px] px-4 text-subhead rounded-[14px] gap-1.5',
  sm: 'relative min-h-[36px] px-3 text-footnote rounded-[12px] gap-1 after:absolute after:inset-x-0 after:-inset-y-1',
}

export function Button({ variant = 'primary', size = 'md', icon, full, className, children, onClick, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      onClick={(e) => {
        haptic('light')
        onClick?.(e)
      }}
      className={cx(
        'press press-scale inline-flex items-center justify-center font-semibold whitespace-nowrap select-none disabled:opacity-40',
        VARIANT[variant],
        SIZE[size],
        full && 'w-full',
        className,
      )}
    >
      {icon && <Icon name={icon} size={size === 'sm' ? 16 : 18} />}
      {children}
    </button>
  )
}

/** A round icon-only button with a 44pt hit area. `label` is required for screen readers. */
export function IconButton({
  icon,
  label,
  onClick,
  tone = 'plain',
  className,
  size = 20,
}: {
  icon: string
  label: string
  onClick?: () => void
  tone?: 'plain' | 'filled' | 'primary'
  className?: string
  size?: number
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cx(
        'press grid h-11 w-11 shrink-0 place-items-center rounded-full',
        tone === 'filled' && 'bg-surface-2 text-ink',
        tone === 'primary' && 'text-primary',
        tone === 'plain' && 'text-ink-2',
        className,
      )}
    >
      <Icon name={icon} size={size} />
    </button>
  )
}

// ---------------------------------------------------------------- IconTile

const TILE = { sm: 'h-8 w-8 rounded-[10px]', md: 'h-10 w-10 rounded-[12px]', lg: 'h-12 w-12 rounded-[15px]' }
const TILE_ICON = { sm: 16, md: 20, lg: 24 }

/** A tinted square with an icon in a series colour, or a neutral or status tone. */
export function IconTile({
  icon,
  color,
  tone,
  size = 'md',
  className,
}: {
  icon: string
  color?: ColorSlot | number
  tone?: 'neutral' | 'primary' | 'positive' | 'negative' | 'warning'
  size?: keyof typeof TILE
  className?: string
}) {
  const c = tone
    ? { neutral: 'var(--text-2)', primary: 'var(--primary)', positive: 'var(--positive)', negative: 'var(--negative)', warning: 'var(--warning)' }[tone]
    : slotColor(color)
  return (
    <span className={cx('relative grid shrink-0 place-items-center overflow-hidden', TILE[size], className)} style={{ color: c }}>
      <span aria-hidden className="absolute inset-0 opacity-[0.16]" style={{ background: c }} />
      <Icon name={icon} size={TILE_ICON[size]} className="relative" />
    </span>
  )
}

// ---------------------------------------------------------------- Money

export interface MoneyProps extends MoneyFormat {
  amount: number
  currency?: Currency
  /** Green for positive, red for negative. */
  colored?: boolean
  className?: string
  style?: CSSProperties
}

/** A formatted amount. Blurred when "hide amounts" is on. */
export function Money({ amount, currency, colored, className, style, ...fmt }: MoneyProps) {
  const lang = useStore((s) => s.settings.lang)
  const base = useStore((s) => s.settings.baseCurrency)
  return (
    <span
      style={style}
      className={cx(
        'amount whitespace-nowrap',
        colored && amount > 0 && 'text-positive',
        colored && amount < 0 && 'text-negative',
        className,
      )}
    >
      {formatMoney(amount, currency ?? base, lang, fmt)}
    </span>
  )
}

/** Hook form of the money formatter, for strings (labels, aria text). */
export function useMoney() {
  const lang = useStore((s) => s.settings.lang)
  const base = useStore((s) => s.settings.baseCurrency)
  return (amount: number, currency?: Currency, fmt?: MoneyFormat) => formatMoney(amount, currency ?? base, lang, fmt)
}

// ---------------------------------------------------------------- layout pieces

/** A rounded surface. */
export function Card({
  children,
  className,
  onClick,
  padded = true,
  label,
}: {
  children: ReactNode
  className?: string
  onClick?: () => void
  padded?: boolean
  label?: string
}) {
  const cls = cx('block w-full rounded-card bg-surface text-left shadow-card', padded && 'p-4', onClick && 'press cursor-pointer', className)
  if (onClick) {
    // A div with the button role, not a <button>: a card may hold buttons of its own.
    return (
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            onClick()
          }
        }}
        className={cls}
      >
        {children}
      </div>
    )
  }
  return <div className={cls}>{children}</div>
}

/** A titled block of content, with an optional action on the right. */
export function Section({
  title,
  action,
  children,
  className,
}: {
  title?: string
  action?: { label: string; onClick: () => void }
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cx('mt-7 first:mt-0', className)}>
      {(title || action) && (
        <div className="mb-2 flex min-h-[28px] items-end justify-between px-1">
          {title && <h2 className="text-headline font-semibold text-ink">{title}</h2>}
          {action && (
            <button type="button" onClick={action.onClick} className="press -my-3 min-h-[44px] min-w-[44px] pl-3 text-right text-subhead font-medium text-primary">
              {action.label}
            </button>
          )}
        </div>
      )}
      {children}
    </section>
  )
}

/** iOS-style grouped list container: rows separated by hairlines. */
export function Group({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('overflow-hidden rounded-card bg-surface shadow-card [&>*+*]:border-t [&>*+*]:border-line', className)}>
      {children}
    </div>
  )
}

export interface RowProps {
  icon?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  right?: ReactNode
  rightSub?: ReactNode
  chevron?: boolean
  onClick?: () => void
  destructive?: boolean
  className?: string
  /** Extra content under the text, full width (a progress bar, for instance). */
  below?: ReactNode
}

export function Row({ icon, title, subtitle, right, rightSub, chevron, onClick, destructive, className, below }: RowProps) {
  const body = (
    <>
      {icon}
      <span className="min-w-0 flex-1">
        <span className={cx('block truncate text-body', destructive ? 'text-negative' : 'text-ink')}>{title}</span>
        {subtitle && <span className="mt-0.5 block truncate text-footnote text-ink-3">{subtitle}</span>}
        {below}
      </span>
      {(right || rightSub) && (
        <span className="shrink-0 text-right">
          {right && <span className="block text-body font-medium text-ink">{right}</span>}
          {rightSub && <span className="mt-0.5 block text-footnote text-ink-3">{rightSub}</span>}
        </span>
      )}
      {chevron && <Icon name="right" size={18} className="shrink-0 text-ink-3 opacity-70" />}
    </>
  )
  const cls = 'flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left'
  if (!onClick) return <div className={cx(cls, className)}>{body}</div>
  // The tap target is a button laid under the content. Controls placed in the
  // row (a checkbox, a "Paid" button) sit above it and keep their own taps.
  return (
    <div className={cx('relative', className)}>
      <button
        type="button"
        onClick={onClick}
        aria-label={typeof title === 'string' ? title : undefined}
        className="absolute inset-0 w-full transition-colors duration-100 active:bg-surface-2"
      />
      <div className={cx(cls, 'pointer-events-none relative [&_a]:pointer-events-auto [&_button]:pointer-events-auto')}>{body}</div>
    </div>
  )
}

// ---------------------------------------------------------------- progress

export function Progress({
  value,
  color,
  tone,
  className,
  label,
}: {
  /** 0 to 1. */
  value: number
  color?: ColorSlot | number
  tone?: 'primary' | 'positive' | 'warning' | 'negative'
  className?: string
  label?: string
}) {
  const v = Math.max(0, Math.min(1, value || 0))
  const c = tone ? `var(--${tone === 'primary' ? 'primary-fill' : tone})` : color ? slotColor(color) : 'var(--primary-fill)'
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      className={cx('relative h-2 overflow-hidden rounded-full', className)}
    >
      {/* The track is a lighter step of the fill's own colour. */}
      <span aria-hidden className="absolute inset-0 opacity-[0.18]" style={{ background: c }} />
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-ios"
        style={{ width: `${v * 100}%`, background: c, minWidth: v > 0 ? 6 : 0 }}
      />
    </div>
  )
}

export function Ring({
  value,
  size = 56,
  stroke = 6,
  color,
  tone,
  children,
  label,
}: {
  value: number
  size?: number
  stroke?: number
  color?: ColorSlot | number
  tone?: 'primary' | 'positive' | 'warning' | 'negative'
  children?: ReactNode
  label?: string
}) {
  const v = Math.max(0, Math.min(1, value || 0))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const col = tone ? `var(--${tone === 'primary' ? 'primary-fill' : tone})` : color ? slotColor(color) : 'var(--primary-fill)'
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} role="img" aria-label={label ?? `${Math.round(v * 100)}%`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeOpacity={0.18} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={col}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset 600ms var(--ease-ios)' }}
        />
      </svg>
      {children && <span className="absolute inset-0 grid place-items-center text-caption font-semibold text-ink">{children}</span>}
    </span>
  )
}

// ---------------------------------------------------------------- small pieces

export function Badge({
  children,
  tone = 'neutral',
  icon,
  className,
}: {
  children: ReactNode
  tone?: 'neutral' | 'primary' | 'positive' | 'negative' | 'warning'
  icon?: string
  className?: string
}) {
  const cls = {
    neutral: 'bg-surface-2 text-ink-2',
    primary: 'bg-primary-soft text-primary',
    positive: 'bg-positive-soft text-positive',
    negative: 'bg-negative-soft text-negative',
    warning: 'bg-warning-soft text-warning',
  }[tone]
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-semibold whitespace-nowrap', cls, className)}>
      {icon && <Icon name={icon} size={12} strokeWidth={2.4} />}
      {children}
    </span>
  )
}

export function Empty({
  icon,
  title,
  text,
  action,
  className,
}: {
  icon: string
  title: string
  text?: string
  action?: { label: string; onClick: () => void; icon?: string }
  className?: string
}) {
  return (
    <div className={cx('flex flex-col items-center px-6 py-10 text-center', className)}>
      <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-ink-3">
        <Icon name={icon} size={26} strokeWidth={1.6} />
      </span>
      <p className="mt-4 text-headline font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-[30ch] text-subhead text-ink-3">{text}</p>}
      {action && (
        <Button variant="soft" icon={action.icon ?? 'plus'} className="mt-5" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  )
}

/** A round checkbox, used for tasks and list items. */
export function Check({
  checked,
  onChange,
  label,
  color,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  color?: ColorSlot | number
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        haptic(checked ? 'light' : 'success')
        onChange(!checked)
      }}
      className="press -m-2.5 grid h-11 w-11 shrink-0 place-items-center"
    >
      <span
        className={cx(
          'grid h-6 w-6 place-items-center rounded-full border-2 transition-colors duration-200',
          checked ? 'border-transparent text-white' : 'border-line-strong text-transparent',
        )}
        style={checked ? { background: color ? slotColor(color) : 'var(--primary-fill)' } : undefined}
      >
        <Icon name="check" size={14} strokeWidth={3} />
      </span>
    </button>
  )
}
