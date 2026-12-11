import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { cx, Icon } from '@/ui'
import { useT } from '@/i18n'
import { haptic } from '@/native/haptics'

export const PIN_LENGTH = 4

/** A numeric keypad with dots. Calls onComplete with the digits; return false to shake and clear. */
export function PinPad({
  title,
  error,
  onComplete,
  extra,
}: {
  title: string
  error?: string
  onComplete: (pin: string) => Promise<boolean> | boolean
  /** A button for the bottom-left key (Face ID, for instance). */
  extra?: { icon: string; label: string; onClick: () => void }
}) {
  const t = useT()
  const [pin, setPin] = useState('')
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)

  const press = (d: string) => {
    if (busy || pin.length >= PIN_LENGTH) return
    haptic('light')
    const next = pin + d
    setPin(next)
    if (next.length === PIN_LENGTH) {
      setBusy(true)
      Promise.resolve(onComplete(next)).then((ok) => {
        if (!ok) {
          haptic('error')
          setShake((n) => n + 1)
        }
        setPin('')
        setBusy(false)
      })
    }
  }
  const del = () => {
    if (!busy) setPin((p) => p.slice(0, -1))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') del()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const key = 'press grid h-[72px] w-[72px] place-items-center rounded-full bg-surface-2 text-[1.75rem] font-medium text-ink'
  return (
    <div className="flex flex-col items-center">
      <p className="text-headline font-semibold text-ink">{title}</p>
      <motion.div
        key={shake}
        animate={shake ? { x: [0, -10, 10, -8, 8, -4, 0] } : undefined}
        transition={{ duration: 0.4 }}
        className="mt-5 flex gap-4"
        aria-label={`${pin.length}/${PIN_LENGTH}`}
      >
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span key={i} className={cx('h-3.5 w-3.5 rounded-full border-2 border-ink-3 transition-colors', i < pin.length && 'border-ink bg-ink')} />
        ))}
      </motion.div>
      <p role="alert" className="mt-3 h-5 text-footnote text-negative">
        {error}
      </p>
      <div className="mt-4 grid grid-cols-3 gap-x-6 gap-y-4">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" aria-label={t('setup.pinDigit', { n: d })} onClick={() => press(d)} className={key}>
            {d}
          </button>
        ))}
        {extra ? (
          <button type="button" aria-label={extra.label} onClick={extra.onClick} className="press grid h-[72px] w-[72px] place-items-center rounded-full text-primary">
            <Icon name={extra.icon} size={30} />
          </button>
        ) : (
          <span />
        )}
        <button type="button" aria-label={t('setup.pinDigit', { n: 0 })} onClick={() => press('0')} className={key}>
          0
        </button>
        <button type="button" aria-label={t('setup.pinDelete')} onClick={del} className="press grid h-[72px] w-[72px] place-items-center rounded-full text-ink-2">
          <Icon name="left" size={28} />
        </button>
      </div>
    </div>
  )
}
