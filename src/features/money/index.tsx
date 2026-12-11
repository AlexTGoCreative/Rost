import type { ComponentType } from 'react'
import { AccountSheet, AccountsScreen } from './accounts'
import { BillsScreen } from './BillsScreen'
import { BudgetScreen, CategoryBudgetSheet } from './budget'
import { CategoriesScreen, CategorySheet } from './categories'
import { RecurringSheet } from './RecurringSheet'
import { TransactionsScreen } from './TransactionsScreen'
import { TxSheet } from './TxSheet'

export { MoneyScreen } from './MoneyScreen'

export const routes: Record<string, ComponentType<any>> = {
  transactions: TransactionsScreen,
  budget: BudgetScreen,
  bills: BillsScreen,
  accounts: AccountsScreen,
  categories: CategoriesScreen,
}

export const sheets: Record<string, ComponentType<any>> = {
  tx: TxSheet,
  recurring: RecurringSheet,
  account: AccountSheet,
  category: CategorySheet,
  'money.categoryBudget': CategoryBudgetSheet,
}
