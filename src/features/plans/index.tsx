import type { ComponentType } from 'react'
import { Screen } from '@/ui'
import { useT } from '@/i18n'
import { GoalsSection, WishlistSection } from '@/features/goals'
import { CarSection } from '@/features/car'
import { TripsSection } from '@/features/trips'

/** The Plans tab: everything you are saving and preparing for, in one scroll. */
export function PlansScreen() {
  const t = useT()
  return (
    <Screen title={t('common.tab.plans')}>
      <GoalsSection />
      <WishlistSection />
      <TripsSection />
      <CarSection />
    </Screen>
  )
}

export const routes: Record<string, ComponentType<any>> = {}
export const sheets: Record<string, ComponentType<any>> = {}
