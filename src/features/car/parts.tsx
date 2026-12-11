import { BriefcaseMedical, CircleDot, ClipboardCheck, FireExtinguisher, Hammer, IdCard, ShieldCheck, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx, ICONS } from '@/ui'
import { useT } from '@/i18n'
import { haptic } from '@/native/haptics'
import type { CarDue, CarDueKind, CarLogKind } from '@/lib/types'

export const LOG_KINDS: CarLogKind[] = ['fuel', 'oil', 'service', 'repair', 'tires', 'insurance', 'inspection', 'tax', 'wash', 'other']

export const LOG_ICON: Record<CarLogKind, LucideIcon> = {
  fuel: ICONS.fuel,
  oil: ICONS.droplet,
  service: ICONS.wrench,
  repair: Hammer,
  tires: CircleDot,
  insurance: ICONS.shield,
  inspection: ClipboardCheck,
  tax: ICONS.receipt,
  wash: ICONS.sparkles,
  other: ICONS.dots,
}

export const DUE_ICON: Record<CarDueKind, LucideIcon> = {
  rca: ICONS.shield,
  casco: ShieldCheck,
  itp: ClipboardCheck,
  rovinieta: ICONS.ticket,
  oil: ICONS.droplet,
  service: ICONS.wrench,
  tires: CircleDot,
  firstaid: BriefcaseMedical,
  extinguisher: FireExtinguisher,
  licence: IdCard,
  other: ICONS.dots,
}

/** The usual deadlines of a car in Romania, with how often each comes back. */
export const DUE_PRESETS: { kind: CarDueKind; everyMonths?: number; everyKm?: number }[] = [
  { kind: 'rca', everyMonths: 12 },
  { kind: 'itp', everyMonths: 24 },
  { kind: 'rovinieta', everyMonths: 12 },
  { kind: 'casco', everyMonths: 12 },
  { kind: 'oil', everyMonths: 12, everyKm: 10000 },
  { kind: 'service', everyMonths: 12 },
  { kind: 'tires', everyMonths: 6 },
  { kind: 'firstaid', everyMonths: 48 },
  { kind: 'extinguisher', everyMonths: 12 },
  { kind: 'licence', everyMonths: 120 },
  { kind: 'other' },
]

/** The name a deadline goes by: its own title, or the name of its kind. */
export function useDueLabel() {
  const t = useT()
  return (due: Pick<CarDue, 'kind' | 'title'>) => due.title?.trim() || t(`car.due.${due.kind}`)
}

type Tone = 'neutral' | 'primary' | 'negative' | 'warning'
const TONE: Record<Tone, string> = {
  neutral: 'var(--text-2)',
  primary: 'var(--primary)',
  negative: 'var(--negative)',
  warning: 'var(--warning)',
}
const TILE = { sm: 'h-8 w-8 rounded-[10px]', md: 'h-10 w-10 rounded-[12px]' }

/** Like IconTile from the kit, for icons that are not in its registry. */
export function KindTile({ icon: Cmp, tone = 'neutral', size = 'md' }: { icon: LucideIcon; tone?: Tone; size?: keyof typeof TILE }) {
  const c = TONE[tone]
  return (
    <span className={cx('relative grid shrink-0 place-items-center overflow-hidden', TILE[size])} style={{ color: c }}>
      <span aria-hidden className="absolute inset-0 opacity-[0.16]" style={{ background: c }} />
      <Cmp size={size === 'sm' ? 16 : 20} strokeWidth={1.9} className="relative" aria-hidden />
    </span>
  )
}

/** Pick-one chips that wrap, so every kind is visible without scrolling. */
export function KindChips<V extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: V
  onChange: (v: V) => void
  options: { value: V; label: string; icon: LucideIcon }[]
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              haptic('select')
              onChange(o.value)
            }}
            className={cx(
              'press relative inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-subhead font-medium after:absolute after:inset-x-0 after:-inset-y-0.5',
              active ? 'bg-primary-fill text-on-primary' : 'bg-surface text-ink-2 shadow-card',
            )}
          >
            <o.icon size={16} strokeWidth={1.9} aria-hidden />
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** A labelled block for a group of buttons. (A <label> would hand every stray tap to the first button.) */
export function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-4 first:mt-0">
      <span className="mb-1.5 block px-1 text-footnote font-medium text-ink-2">{label}</span>
      {children}
    </div>
  )
}

/** Stretches the hit area of a small button to 44px without changing its look. */
export const TALL_HIT = "relative before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']"
