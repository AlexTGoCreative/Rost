import { Capacitor } from '@capacitor/core'

/** True inside the installed iOS app, false in a browser or a home-screen web app. */
export const isNative = Capacitor.isNativePlatform()

/** True for a web app opened from the home screen. */
export const isStandalone =
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true)
