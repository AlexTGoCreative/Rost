import { create } from 'zustand'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { haptic } from '@/native/haptics'
import { currentT } from '@/i18n'
import { cx } from './basics'
import { Icon } from './icons'

// ---------------------------------------------------------------- toast

interface Toast {
  id: number
  text: string
  tone: 'default' | 'success' | 'error'
  action?: { label: string; onClick: () => void }
}

const useToasts = create<{ toast: Toast | null }>(() => ({ toast: null }))
let toastId = 0
let toastTimer: ReturnType<typeof setTimeout> | undefined

/** Shows a short message at the bottom of the screen. One at a time. */
export function toast(text: string, opts: { tone?: Toast['tone']; action?: Toast['action']; duration?: number } = {}) {
  if (toastTimer) clearTimeout(toastTimer)
  const id = ++toastId
  useToasts.setState({ toast: { id, text, tone: opts.tone ?? 'default', action: opts.action } })
  if (opts.tone === 'error') haptic('error')
  toastTimer = setTimeout(
    () => {
      if (useToasts.getState().toast?.id === id) useToasts.setState({ toast: null })
    },
    opts.duration ?? (opts.action ? 5000 : 2400),
  )
}

export function Toaster() {
  const current = useToasts((s) => s.toast)
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-[70] flex justify-center px-4"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + var(--tabbar-h) + 20px)' }}
    >
      <AnimatePresence mode="wait">
        {current && (
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-ink py-2.5 pr-4 pl-3.5 text-subhead font-medium text-bg shadow-float"
          >
            {current.tone !== 'default' && (
              <Icon name={current.tone === 'success' ? 'ok' : 'alert'} size={18} />
            )}
            <span className="truncate">{current.text}</span>
            {current.action && (
              <button
                type="button"
                className="press -my-3 ml-1 inline-flex min-h-[44px] items-center pl-2 font-semibold underline underline-offset-2"
                onClick={() => {
                  current.action!.onClick()
                  useToasts.setState({ toast: null })
                }}
              >
                {current.action.label}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ---------------------------------------------------------------- confirm

interface ConfirmOptions {
  title: string
  text?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}
interface ConfirmState extends ConfirmOptions {
  resolve: (ok: boolean) => void
}
const useConfirm = create<{ current: ConfirmState | null }>(() => ({ current: null }))

/** Asks a yes/no question in an alert. Resolves true when confirmed. */
export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    useConfirm.getState().current?.resolve(false)
    useConfirm.setState({ current: { ...opts, resolve } })
  })
}

/** The usual "Delete this? This cannot be undone." */
export function confirmDelete(title?: string, text?: string): Promise<boolean> {
  const t = currentT()
  return confirmDialog({
    title: title ?? t('common.deleteConfirmTitle'),
    text: text ?? t('common.deleteConfirmText'),
    confirmLabel: t('common.delete'),
    destructive: true,
  })
}

export function ConfirmHost() {
  const current = useConfirm((s) => s.current)
  const t = currentT()
  const answer = (ok: boolean) => {
    current?.resolve(ok)
    useConfirm.setState({ current: null })
  }
  useEffect(() => {
    if (!current) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && answer(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <AnimatePresence>
      {current && (
        <div className="fixed inset-0 z-[80] grid place-items-center px-10">
          <motion.div
            className="absolute inset-0 bg-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => answer(false)}
          />
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-label={current.title}
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="relative w-full max-w-[300px] overflow-hidden rounded-[20px] bg-surface text-center shadow-float"
          >
            <div className="px-5 pt-5 pb-4">
              <p className="text-headline font-semibold text-ink">{current.title}</p>
              {current.text && <p className="mt-1.5 text-subhead text-ink-2">{current.text}</p>}
            </div>
            <div className="grid grid-cols-2 border-t border-line">
              <button type="button" onClick={() => answer(false)} className="press min-h-[48px] border-r border-line text-body text-primary">
                {current.cancelLabel ?? t('common.cancel')}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => answer(true)}
                className={cx('press min-h-[48px] text-body font-semibold', current.destructive ? 'text-negative' : 'text-primary')}
              >
                {current.confirmLabel ?? t('common.confirm')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
