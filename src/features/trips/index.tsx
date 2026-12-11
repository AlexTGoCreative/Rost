import type { ComponentType } from 'react'
import { Screen } from '@/ui'
import { TripItemSheet } from './TripItemSheet'
import { TripScreen } from './TripScreen'
import { TripSheet } from './TripSheet'
import { TripsScreen, TripsSection } from './TripsSection'

export { TripsSection }

/** Development only: the Plans block on a page of its own, for the screenshot script. */
function SectionPreview() {
  return (
    <Screen pushed title="TripsSection">
      <TripsSection />
    </Screen>
  )
}

export const routes: Record<string, ComponentType<any>> = {
  trip: TripScreen,
  trips: TripsScreen,
  ...(import.meta.env.DEV ? { 'trips.preview': SectionPreview } : {}),
}

export const sheets: Record<string, ComponentType<any>> = {
  trip: TripSheet,
  tripItem: TripItemSheet,
}
