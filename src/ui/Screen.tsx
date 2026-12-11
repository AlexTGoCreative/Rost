import { useRef, useState, type ReactNode } from 'react'
import { cx } from './basics'
import { Icon } from './icons'
import { nav } from '@/nav/nav'
import { useT } from '@/i18n'

export interface ScreenProps {
  title: string
  /** Small text above the large title (a date, a greeting). */
  eyebrow?: string
  /** Buttons at the top right. */
  right?: ReactNode
  /** Pushed screens show a back button and a small title. Tab roots show a large title. */
  pushed?: boolean
  /** Fixed content between the bar and the scrolling area (a segmented control, a search field). */
  sticky?: ReactNode
  children: ReactNode
  className?: string
}

/**
 * A full page: a translucent top bar, an optional large title that
 * collapses into the bar on scroll, and a scrolling body with the right
 * insets for the status bar, the tab bar and the home indicator.
 */
export function Screen({ title, eyebrow, right, pushed, sticky, children, className }: ScreenProps) {
  const t = useT()
  const [scrolled, setScrolled] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  // With fixed content under the bar (a segmented control), a large title
  // below it would read upside down, so the title stays in the bar.
  const compact = Boolean(pushed || sticky)
  const threshold = compact ? 4 : 44

  return (
    <div className="absolute inset-0 flex flex-col bg-bg">
      <header
        className={cx(
          'pt-safe absolute inset-x-0 top-0 z-20 transition-[background-color,border-color] duration-200',
          scrolled ? 'glass border-b border-line' : 'border-b border-transparent',
        )}
      >
        <div className="flex h-11 items-center px-1">
          <div className="flex min-w-[64px] flex-1 justify-start">
            {pushed && (
              <button
                type="button"
                onClick={() => nav.pop()}
                className="press flex h-11 items-center gap-0.5 pr-3 pl-1 text-body text-primary"
              >
                <Icon name="left" size={24} strokeWidth={2.2} />
                <span>{t('common.back')}</span>
              </button>
            )}
          </div>
          <div
            aria-hidden={!compact && !scrolled}
            className={cx(
              'max-w-[60%] truncate text-headline font-semibold text-ink transition-opacity duration-200',
              compact || scrolled ? 'opacity-100' : 'opacity-0',
            )}
          >
            {title}
          </div>
          <div className="flex min-w-[64px] flex-1 items-center justify-end">{right}</div>
        </div>
        {sticky && <div className="px-4 pb-2">{sticky}</div>}
      </header>

      <div
        ref={ref}
        onScroll={(e) => {
          const next = e.currentTarget.scrollTop > threshold
          if (next !== scrolled) setScrolled(next)
        }}
        className="scroll-y flex-1"
        style={{
          paddingTop: `calc(env(safe-area-inset-top, 0px) + 44px${sticky ? ' + var(--sticky-h, 52px)' : ''})`,
          paddingBottom: pushed
            ? 'calc(env(safe-area-inset-bottom, 0px) + 32px)'
            : 'calc(env(safe-area-inset-bottom, 0px) + var(--tabbar-h) + 88px)',
        }}
      >
        {!compact && (
          <div className="px-5 pt-1 pb-3">
            {eyebrow && <p className="text-footnote font-semibold tracking-wide text-ink-3 uppercase">{eyebrow}</p>}
            <h1 className="text-large font-bold tracking-tight text-ink">{title}</h1>
          </div>
        )}
        <div className={cx('px-4', compact && 'pt-2', className)}>{children}</div>
      </div>
    </div>
  )
}
