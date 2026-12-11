import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react'
import { cx, ErrorBoundary, Failed, Icon, toast } from '@/ui'
import { currentT, useT } from '@/i18n'
import { haptic } from '@/native/haptics'
import { nav, useNav, type Route, type Tab } from './nav'
import { ROUTES, SHEETS, TABS } from './registry'

const TAB_ITEMS: { tab: Tab; icon: string }[] = [
  { tab: 'home', icon: 'home' },
  { tab: 'money', icon: 'wallet' },
  { tab: 'plans', icon: 'target' },
  { tab: 'agenda', icon: 'calendar' },
  { tab: 'notes', icon: 'note' },
]

function TabBar() {
  const t = useT()
  const tab = useNav((s) => s.tab)
  return (
    <nav
      aria-label="Main"
      className="glass pb-safe absolute inset-x-0 bottom-0 z-20 border-t border-line"
    >
      <div className="mx-auto flex h-[var(--tabbar-h)] max-w-[560px] items-stretch px-1">
        {TAB_ITEMS.map((item) => {
          const active = item.tab === tab
          return (
            <button
              key={item.tab}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                if (!active) haptic('select')
                nav.setTab(item.tab)
              }}
              className={cx(
                'press flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px]',
                active ? 'text-primary' : 'text-ink-3',
              )}
            >
              <Icon name={item.icon} size={23} strokeWidth={active ? 2.3 : 1.8} />
              <span className={cx('max-w-full truncate text-[0.62rem] leading-none', active ? 'font-semibold' : 'font-medium')}>
                {t(`common.tab.${item.tab}`)}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

/** The quick-entry button, floating above the tab bar. */
function Fab() {
  const t = useT()
  return (
    <motion.button
      type="button"
      aria-label={t('quick.open')}
      onClick={() => {
        haptic('medium')
        nav.openSheet('quick')
      }}
      whileTap={{ scale: 0.92 }}
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0.6, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 500, damping: 32 }}
      className="absolute right-4 z-30 grid h-[58px] w-[58px] place-items-center rounded-full bg-primary-fill text-on-primary shadow-float"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + var(--tabbar-h) + 14px)' }}
    >
      <Icon name="plus" size={28} strokeWidth={2.4} />
    </motion.button>
  )
}

function Pushed({ route }: { route: Route }) {
  const reduce = useReducedMotion()
  const controls = useDragControls()
  const Cmp = ROUTES[route.name]
  return (
    <motion.div
      className="absolute inset-0 z-30 bg-bg shadow-[-12px_0_32px_-16px_rgba(0,0,0,0.35)]"
      initial={reduce ? { opacity: 0 } : { x: '100%' }}
      animate={reduce ? { opacity: 1 } : { x: 0 }}
      exit={reduce ? { opacity: 0 } : { x: '100%' }}
      transition={reduce ? { duration: 0.15 } : { type: 'spring', stiffness: 420, damping: 42, mass: 0.9 }}
      drag={reduce ? false : 'x'}
      dragControls={controls}
      dragListener={false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0, right: 0.85 }}
      onDragEnd={(_, info) => {
        if (info.offset.x > 90 || info.velocity.x > 500) nav.pop()
      }}
    >
      <ErrorBoundary fallback={(retry) => <Failed onRetry={retry} onBack={() => nav.pop()} />}>{Cmp ? <Cmp {...route.params} /> : null}</ErrorBoundary>
      {/* Swipe from the left edge to go back, as everywhere on iOS. */}
      <div aria-hidden className="absolute inset-y-0 left-0 z-40 w-5 touch-none" onPointerDown={(e) => controls.start(e)} />
    </motion.div>
  )
}

export function Shell() {
  const tab = useNav((s) => s.tab)
  const stack = useNav((s) => s.stack)
  const sheets = useNav((s) => s.sheets)
  const TabScreen = TABS[tab]
  const atRoot = stack.length === 0

  return (
    <>
      <div className="absolute inset-0" inert={!atRoot || sheets.length > 0}>
        <div key={tab} className="absolute inset-0">
          <ErrorBoundary>
            <TabScreen />
          </ErrorBoundary>
        </div>
        <TabBar />
        <AnimatePresence>{atRoot && <Fab key="fab" />}</AnimatePresence>
      </div>

      <AnimatePresence>
        {stack.map((route, i) => (
          <div key={route.key} className="contents" inert={i < stack.length - 1 || sheets.length > 0}>
            <Pushed route={route} />
          </div>
        ))}
      </AnimatePresence>

      <AnimatePresence>
        {sheets.map((entry) => {
          const Cmp = SHEETS[entry.name]
          if (!Cmp) return null
          const close = () => nav.closeSheet(entry.key)
          return (
            // A sheet that cannot draw closes itself and says so, rather than leaving a dimmed, dead screen.
            <ErrorBoundary
              key={entry.key}
              fallback={() => null}
              onError={() => {
                close()
                toast(currentT()('common.error'), { tone: 'error' })
              }}
            >
              <Cmp {...entry.props} onClose={close} />
            </ErrorBoundary>
          )
        })}
      </AnimatePresence>
    </>
  )
}
