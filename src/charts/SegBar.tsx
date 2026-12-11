import { slotColor } from '@/ui'

export interface Segment {
  key: string
  value: number
  /** Colour slot 1 to 8, or undefined for the neutral "other" colour. */
  color?: number
  label: string
}

/**
 * One whole split into parts: a thin 8px bar, fully rounded, with a 2px gap
 * between parts. It carries no text; put the names and numbers in the list
 * beside it.
 */
export function SegBar({ segments, className }: { segments: Segment[]; className?: string }) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0)
  const parts = segments.filter((s) => s.value > 0)
  if (!total) return null
  return (
    <div
      role="img"
      aria-label={parts.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(', ')}
      className={`flex h-2 gap-[2px] ${className ?? ''}`}
    >
      {parts.map((p) => (
        <span
          key={p.key}
          className="h-full min-w-[3px] rounded-full"
          style={{ flexGrow: p.value, flexBasis: 0, background: p.color ? slotColor(p.color) : 'var(--s-other)' }}
        />
      ))}
    </div>
  )
}
