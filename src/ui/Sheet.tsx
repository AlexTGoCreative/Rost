import { useEffect, useId, useRef, type ReactNode } from 'react'
import { motion, useDragControls, useReducedMotion } from 'motion/react'
import { cx, IconButton } from './basics'
import { useT } from '@/i18n'

export interface SheetShellProps {
  title?: string
  onClose: () => void
  children: ReactNode
  /** Sticks to the bottom of the sheet, above the home indicator. */
  footer?: ReactNode
  /** A text button at the top right, iOS style ("Save"). */
  action?: { label: string; onClick: () => void; disabled?: boolean }
  /** 'full' takes nearly the whole screen; 'auto' is as tall as its content. */
  size?: 'auto' | 'full'
  className?: string
}

/**
 * A bottom sheet. It slides up over a dimmed page, and closes with the X,
 * a tap outside, the Escape key, or by dragging the handle down.
 *
 * Sheets are mounted by <SheetHost/>, which wraps them in AnimatePresence, so
 * the exit animation runs when the sheet is removed from the nav store.
 */
export function Sheet({ title, onClose, children, footer, action, size = 'auto', className }: SheetShellProps) {
  const t = useT()
  const controls = useDragControls()
  const reduce = useReducedMotion()
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    // Move focus into the sheet for keyboard and screen-reader users.
    const prev = document.activeElement as HTMLElement | null
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.({ preventScroll: true })
    }
  }, [onClose])

  return (
    <div className="fixed inset-x-0 top-0 z-50 flex flex-col justify-end" style={{ height: 'var(--app-h, 100dvh)' }}>
      <motion.div
        aria-hidden
        className="absolute inset-0 bg-scrim"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        onClick={onClose}
      />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={cx(
          'relative flex max-h-[calc(100%-env(safe-area-inset-top,0px)-12px)] flex-col rounded-t-[28px] bg-bg shadow-float outline-none',
          size === 'full' && 'h-full',
          className,
        )}
        initial={reduce ? { opacity: 0 } : { y: '100%' }}
        animate={reduce ? { opacity: 1 } : { y: 0 }}
        exit={reduce ? { opacity: 0 } : { y: '100%' }}
        transition={reduce ? { duration: 0.15 } : { type: 'spring', stiffness: 380, damping: 38, mass: 0.9 }}
        drag={reduce ? false : 'y'}
        dragControls={controls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 110 || info.velocity.y > 600) onClose()
        }}
      >
        <div
          className="shrink-0 touch-none"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return
            controls.start(e)
          }}
        >
          <div aria-hidden className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-line-strong" />
          <div className="flex min-h-[52px] items-center gap-1 px-2">
            <IconButton icon="x" label={t('common.close')} onClick={onClose} />
            <h2 id={titleId} className="min-w-0 flex-1 truncate text-center text-headline font-semibold text-ink">
              {title}
            </h2>
            {action ? (
              <button
                type="button"
                disabled={action.disabled}
                onClick={action.onClick}
                className="press min-h-11 min-w-11 px-3 text-body font-semibold text-primary disabled:opacity-40"
              >
                {action.label}
              </button>
            ) : (
              <span className="w-11" />
            )}
          </div>
        </div>
        <div className="scroll-y min-h-0 flex-1 px-4 pb-4">{children}</div>
        {footer ? (
          <div className="shrink-0 border-t border-line bg-bg px-4 pt-3 pb-[max(env(safe-area-inset-bottom,0px),12px)]">{footer}</div>
        ) : (
          <div className="pb-safe shrink-0" />
        )}
      </motion.div>
    </div>
  )
}
