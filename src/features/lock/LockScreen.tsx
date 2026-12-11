import { useCallback, useEffect, useState } from 'react'
import { Button, Icon } from '@/ui'
import { useT } from '@/i18n'
import { biometry, checkPin, hasPin, unlock, verifyBiometric, type Biometry } from '@/native/lock'
import { isNative } from '@/native/platform'
import { haptic } from '@/native/haptics'
import { PinPad } from './PinPad'

/**
 * Covers the whole app. `passive` is the plain cover shown while the app is
 * in the background, so nothing private appears in the app switcher.
 */
export function LockScreen({ passive }: { passive?: boolean }) {
  const t = useT()
  const [bio, setBio] = useState<Biometry>('none')
  const [error, setError] = useState('')
  const pin = hasPin()

  const tryBiometric = useCallback(async () => {
    if (await verifyBiometric(t('setup.unlockReason'))) {
      haptic('success')
      unlock()
    }
  }, [t])

  useEffect(() => {
    if (passive || !isNative) return
    let alive = true
    biometry().then((b) => {
      if (!alive) return
      setBio(b)
      // The system prompt also offers the iPhone passcode, so try it even
      // when no biometrics are enrolled.
      void tryBiometric()
    })
    return () => {
      alive = false
    }
  }, [passive, tryBiometric])

  return (
    <div className="pt-safe pb-safe fixed inset-0 z-[100] flex flex-col items-center justify-center bg-bg px-8" role="dialog" aria-modal="true" aria-label={t('setup.locked')}>
      <span className="grid h-16 w-16 place-items-center rounded-[20px] bg-primary-fill text-on-primary">
        <Icon name="lock" size={30} />
      </span>
      {passive ? null : pin && !isNative ? (
        <div className="mt-8">
          <PinPad
            title={t('setup.enterPin')}
            error={error}
            onComplete={async (code) => {
              const ok = await checkPin(code)
              if (ok) {
                haptic('success')
                unlock()
              } else setError(t('setup.wrongPin'))
              return ok
            }}
          />
        </div>
      ) : (
        <>
          <p className="mt-5 text-title font-semibold text-ink">{t('setup.locked')}</p>
          <Button size="lg" className="mt-8" icon="lock" onClick={tryBiometric}>
            {bio === 'touch' ? t('setup.unlockTouch') : t('setup.unlockFace')}
          </Button>
        </>
      )}
    </div>
  )
}
