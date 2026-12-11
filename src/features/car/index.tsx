import type { ComponentType } from 'react'
import { Screen } from '@/ui'
import { CarDueDoneSheet } from './CarDueDoneSheet'
import { CarDueSheet } from './CarDueSheet'
import { CarLogSheet } from './CarLogSheet'
import { CarScreen } from './CarScreen'
import { CarSection } from './CarSection'
import { VehicleSheet } from './VehicleSheet'

export { CarSection }

/** Development only: the Plans block on a page of its own, for the screenshot script. */
function SectionPreview() {
  return (
    <Screen pushed title="CarSection">
      <CarSection />
    </Screen>
  )
}

export const routes: Record<string, ComponentType<any>> = {
  car: CarScreen,
  ...(import.meta.env.DEV ? { 'car.preview': SectionPreview } : {}),
}

export const sheets: Record<string, ComponentType<any>> = {
  vehicle: VehicleSheet,
  carLog: CarLogSheet,
  carDue: CarDueSheet,
  'car.dueDone': CarDueDoneSheet,
}
