import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { useStore } from '@/store/store'

export type Haptic = 'light' | 'medium' | 'select' | 'success' | 'warning' | 'error'

/** A short tap on the Taptic Engine. Does nothing in a browser or when turned off. */
export function haptic(kind: Haptic = 'light') {
  if (!Capacitor.isNativePlatform() || !useStore.getState().settings.haptics) return
  const run = async () => {
    switch (kind) {
      case 'light':
        return Haptics.impact({ style: ImpactStyle.Light })
      case 'medium':
        return Haptics.impact({ style: ImpactStyle.Medium })
      case 'select':
        return Haptics.selectionChanged()
      case 'success':
        return Haptics.notification({ type: NotificationType.Success })
      case 'warning':
        return Haptics.notification({ type: NotificationType.Warning })
      case 'error':
        return Haptics.notification({ type: NotificationType.Error })
    }
  }
  run().catch(() => {})
}
