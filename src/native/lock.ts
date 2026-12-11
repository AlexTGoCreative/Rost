import { create } from 'zustand'
import { useStore } from '@/store/store'
import { isNative } from './platform'

/**
 * App lock.
 *
 * In the installed app it uses Face ID / Touch ID, with the iPhone passcode
 * as the system fallback. In a browser there is no biometric API we can rely
 * on, so it uses a passcode chosen in Settings (stored as a salted PBKDF2
 * hash, never in clear).
 *
 * This is a screen lock. The data itself is protected by iOS, which encrypts
 * the app's files with the device passcode.
 */

interface LockState {
  locked: boolean
  /** Covers the content while the app is in the background (app switcher). */
  covered: boolean
}

export const useLock = create<LockState>(() => ({ locked: false, covered: false }))

let hiddenAt = 0

export function initLock() {
  const { settings } = useStore.getState()
  if (settings.lockEnabled) useLock.setState({ locked: true })
}

export function onBackground() {
  hiddenAt = Date.now()
  if (useStore.getState().settings.lockEnabled) useLock.setState({ covered: true })
}

export function onForeground() {
  const { settings } = useStore.getState()
  if (settings.lockEnabled && hiddenAt) {
    const away = (Date.now() - hiddenAt) / 60_000
    if (away >= settings.lockAfterMinutes) useLock.setState({ locked: true })
  }
  hiddenAt = 0
  useLock.setState({ covered: false })
}

export function unlock() {
  useLock.setState({ locked: false, covered: false })
}

export type Biometry = 'face' | 'touch' | 'none'

async function plugin() {
  const mod = await import('@capgo/capacitor-native-biometric')
  return mod
}

export async function biometry(): Promise<Biometry> {
  if (!isNative) return 'none'
  try {
    const { NativeBiometric, BiometryType } = await plugin()
    const res = await NativeBiometric.isAvailable({ useFallback: true })
    if (!res.isAvailable) return 'none'
    return res.biometryType === BiometryType.FACE_ID || res.biometryType === BiometryType.FACE_AUTHENTICATION ? 'face' : 'touch'
  } catch {
    return 'none'
  }
}

/** Shows the system Face ID prompt. Resolves true when the user is verified. */
export async function verifyBiometric(reason: string): Promise<boolean> {
  if (!isNative) return false
  try {
    const { NativeBiometric } = await plugin()
    await NativeBiometric.verifyIdentity({ reason, useFallback: true })
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- passcode

const enc = new TextEncoder()
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

async function derive(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150_000 },
    key,
    256,
  )
  return hex(bits)
}

export async function setPin(pin: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer)
  const pinHash = await derive(pin, salt)
  useStore.getState().setSettings({ pinHash, pinSalt: salt })
}

export async function checkPin(pin: string): Promise<boolean> {
  const { pinHash, pinSalt } = useStore.getState().settings
  if (!pinHash || !pinSalt) return false
  return (await derive(pin, pinSalt)) === pinHash
}

export function hasPin(): boolean {
  const { pinHash, pinSalt } = useStore.getState().settings
  return Boolean(pinHash && pinSalt)
}
