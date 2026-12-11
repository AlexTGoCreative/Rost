import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { isNative } from './native/platform'
import './styles.css'

// The usable height: shrinks when the on-screen keyboard is up, so sheets
// and fixed bars stay above it in a browser as well as in the installed app.
function syncViewport() {
  const vv = window.visualViewport
  const h = vv ? vv.height + vv.offsetTop : window.innerHeight
  document.documentElement.style.setProperty('--app-h', `${Math.round(h)}px`)
}
syncViewport()
window.visualViewport?.addEventListener('resize', syncViewport)
window.addEventListener('resize', syncViewport)

// Development only: lets the screenshot script seed data and drive navigation.
if (import.meta.env.DEV) {
  void Promise.all([import('./store/store'), import('./nav/nav'), import('./store/actions'), import('./native/lock'), import('./nav/registry')]).then(
    ([store, navm, actions, lock, registry]) => {
      Object.assign(window, { __rost: { store: store.useStore, nav: navm.nav, useNav: navm.useNav, actions, lock: lock.useLock, registry } })
    },
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Offline support in a browser comes from the service worker. The installed
// app ships its files inside the bundle and does not need one.
if (!isNative && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {})
}
