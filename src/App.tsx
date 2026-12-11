import { useEffect } from 'react'
import { MotionConfig } from 'motion/react'
import { App as CapApp } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { flushNow, onPersistError, useStore } from '@/store/store'
import { ConfirmHost, ErrorBoundary, Failed, Toaster, toast } from '@/ui'
import { currentT } from '@/i18n'
import { Shell } from '@/nav/Shell'
import { isNative } from '@/native/platform'
import { initLock, onBackground, onForeground, useLock } from '@/native/lock'
import { writeAutoBackup } from '@/native/backup'
import { syncNotifications } from '@/native/notifications'
import { LockScreen } from '@/features/lock/LockScreen'
import { Onboarding } from '@/features/onboarding/Onboarding'
import type { ThemePref } from '@/lib/types'

function applyTheme(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  try {
    localStorage.setItem('rost.theme', pref)
  } catch {
    /* private mode */
  }
  const bg = dark ? '#090c14' : '#f3f5f9'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
  if (isNative) StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {})
}

export function App() {
  const ready = useStore((s) => s.ready)
  const theme = useStore((s) => s.settings.theme)
  const lang = useStore((s) => s.settings.lang)
  const hideAmounts = useStore((s) => s.settings.hideAmounts)
  const onboarded = useStore((s) => s.settings.onboarded)
  const rev = useStore((s) => s.rev)
  const notifications = useStore((s) => s.settings.notifications)
  const locked = useLock((s) => s.locked)
  const covered = useLock((s) => s.covered)

  // Boot: load the data, then decide whether to show the lock.
  useEffect(() => {
    onPersistError(() => toast(currentT()('common.storageError'), { tone: 'error', duration: 6000 }))
    useStore
      .getState()
      .load()
      .then(initLock)
  }, [])

  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  // Background / foreground: save, back up, lock.
  useEffect(() => {
    const background = () => {
      onBackground()
      void flushNow().then(writeAutoBackup)
    }
    const foreground = () => onForeground()
    const onVisibility = () => (document.hidden ? background() : foreground())
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', background)
    let remove: (() => void) | undefined
    if (isNative) {
      CapApp.addListener('appStateChange', ({ isActive }) => (isActive ? foreground() : background())).then((h) => {
        remove = () => void h.remove()
      })
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', background)
      remove?.()
    }
  }, [])

  // Keep the scheduled reminders in step with the data.
  useEffect(() => {
    if (ready) syncNotifications()
  }, [ready, rev, notifications, lang])

  if (!ready) return <div className="fixed inset-0 bg-bg" />

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-private={hideAmounts}
        className="fixed inset-x-0 top-0 overflow-hidden bg-bg text-ink"
        style={{ height: 'var(--app-h, 100dvh)', ['--tabbar-h' as string]: '54px' }}
      >
        <div className="relative mx-auto h-full max-w-[640px]">
          <ErrorBoundary fallback={() => <Failed onRetry={() => location.reload()} />}>{onboarded ? <Shell /> : <Onboarding />}</ErrorBoundary>
          <Toaster />
          <ConfirmHost />
        </div>
        {(locked || covered) && <LockScreen passive={!locked} />}
      </div>
    </MotionConfig>
  )
}
