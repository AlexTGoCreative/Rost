import type { ComponentType } from 'react'
import { Screen } from '@/ui'
import { useT } from '@/i18n'
import { BuyWishSheet } from './BuyWishSheet'
import { ContributeSheet } from './ContributeSheet'
import { GoalScreen } from './GoalScreen'
import { GoalSheet } from './GoalSheet'
import { GoalsScreen, GoalsSection } from './Goals'
import { SpendSheet } from './SpendSheet'
import { WishlistScreen, WishlistSection } from './Wishlist'
import { WishSheet } from './WishSheet'

export { GoalsSection, WishlistSection }
export type { GoalPreset } from './GoalSheet'

export const routes: Record<string, ComponentType<any>> = {
  goal: GoalScreen,
  goals: GoalsScreen,
  wishlist: WishlistScreen,
}

export const sheets: Record<string, ComponentType<any>> = {
  goal: GoalSheet,
  contribute: ContributeSheet,
  wish: WishSheet,
  buyWish: BuyWishSheet,
  'goals.spend': SpendSheet,
}

// Development only: both sections on one page, for the screenshot script,
// so they can be checked without the Plans tab.
if (import.meta.env.DEV) {
  routes['goals.preview'] = function SectionsPreview() {
    const t = useT()
    return (
      <Screen pushed title={t('common.tab.plans')}>
        <GoalsSection />
        <WishlistSection />
      </Screen>
    )
  }
}
