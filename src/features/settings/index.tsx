import type { ComponentType } from 'react'
import { SettingsScreen } from './SettingsScreen'
import { CurrenciesSheet, PinSheet, RatesSheet, SnapshotsSheet } from './sheets'

export const routes: Record<string, ComponentType<any>> = { settings: SettingsScreen }
export const sheets: Record<string, ComponentType<any>> = {
  'settings.currencies': CurrenciesSheet,
  'settings.rates': RatesSheet,
  'settings.pin': PinSheet,
  'settings.snapshots': SnapshotsSheet,
}
