import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.rost.personal',
  appName: 'Rost',
  webDir: 'dist',
  backgroundColor: '#090C14',
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
    backgroundColor: '#090C14',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 300,
      backgroundColor: '#090C14',
      showSpinner: false,
    },
    Keyboard: { resize: 'native', style: 'DARK' },
    LocalNotifications: { iconColor: '#2563EB' },
  },
}

export default config
