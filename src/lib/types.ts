/**
 * The whole data model. Everything is stored locally on the device.
 *
 * Conventions
 * - Money is an integer number of minor units (bani, cents) plus a currency code.
 * - Calendar dates are 'YYYY-MM-DD' strings in local time; times are 'HH:mm'.
 * - createdAt / updatedAt are epoch milliseconds.
 */

export type ID = string
export type ISODate = string
export type Currency = string

export interface Base {
  id: ID
  createdAt: number
  updatedAt: number
}

/** Chart colour slot, 1 to 8. See --s1..--s8 in styles.css. */
export type ColorSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

// ---------------------------------------------------------------- money

export type AccountType = 'cash' | 'card' | 'savings'

export interface Account extends Base {
  name: string
  type: AccountType
  currency: Currency
  /** Balance on the day the account was added, minor units. */
  initialBalance: number
  archived?: boolean
}

export type CategoryKind = 'expense' | 'income'

export interface Category extends Base {
  /** Built-in categories have a key and take their name from the translations. */
  key?: string
  /** Set for custom categories, or when the user renames a built-in one. */
  name?: string
  kind: CategoryKind
  icon: string
  color: ColorSlot
  /** Monthly budget in the base currency, minor units. 0 or undefined = none. */
  budget?: number
  archived?: boolean
  order: number
}

export type TxType = 'expense' | 'income' | 'transfer'

export interface Transaction extends Base {
  type: TxType
  amount: number
  currency: Currency
  date: ISODate
  categoryId?: ID
  accountId: ID
  /** Transfers only. */
  toAccountId?: ID
  note?: string
  tripId?: ID
  vehicleId?: ID
  wishId?: ID
  recurringId?: ID
}

export type Frequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly'

/** A bill, subscription or regular income. */
export interface Recurring extends Base {
  title: string
  type: 'expense' | 'income'
  amount: number
  currency: Currency
  categoryId?: ID
  accountId?: ID
  frequency: Frequency
  /** Next date it falls due. */
  nextDate: ISODate
  /** Days before the due date to send a reminder. Undefined = no reminder. */
  remindDays?: number
  paused?: boolean
}

// ---------------------------------------------------------------- goals

export interface GoalLink {
  kind: 'trip' | 'wish' | 'car'
  id: ID
}

export interface Goal extends Base {
  name: string
  target: number
  currency: Currency
  deadline?: ISODate
  icon: string
  color: ColorSlot
  link?: GoalLink
  note?: string
  /** Set when the goal is finished or the money was spent. */
  closedAt?: number
}

/** Money set aside for a goal. A negative amount is a withdrawal. */
export interface Contribution extends Base {
  goalId: ID
  amount: number
  date: ISODate
  note?: string
}

export type Priority = 1 | 2 | 3

export interface Wish extends Base {
  name: string
  price: number
  currency: Currency
  /** 1 = high, 2 = medium, 3 = low. */
  priority: Priority
  targetDate?: ISODate
  url?: string
  note?: string
  goalId?: ID
  boughtAt?: number
}

// ---------------------------------------------------------------- car

export type Fuel = 'petrol' | 'diesel' | 'hybrid' | 'electric' | 'lpg'

export interface Vehicle extends Base {
  name: string
  make?: string
  model?: string
  year?: number
  plate?: string
  fuel?: Fuel
  odometer?: number
}

export type CarLogKind =
  | 'fuel'
  | 'oil'
  | 'service'
  | 'repair'
  | 'tires'
  | 'insurance'
  | 'inspection'
  | 'tax'
  | 'wash'
  | 'other'

export interface CarLog extends Base {
  vehicleId: ID
  kind: CarLogKind
  date: ISODate
  odometer?: number
  cost: number
  currency: Currency
  /** Litres, for fuel entries. */
  litres?: number
  note?: string
  /** The expense this entry created, if any. */
  transactionId?: ID
}

export type CarDueKind =
  | 'rca'
  | 'casco'
  | 'itp'
  | 'rovinieta'
  | 'oil'
  | 'service'
  | 'tires'
  | 'firstaid'
  | 'extinguisher'
  | 'licence'
  | 'other'

/** Something that falls due on the car: insurance, inspection, oil change. */
export interface CarDue extends Base {
  vehicleId: ID
  kind: CarDueKind
  title?: string
  dueDate?: ISODate
  dueOdometer?: number
  /** Repeat interval, applied when it is marked done. */
  everyMonths?: number
  everyKm?: number
  estCost?: number
  currency?: Currency
  goalId?: ID
}

// ---------------------------------------------------------------- trips

export type TripItemKind = 'flight' | 'lodging' | 'transport' | 'activity' | 'food' | 'other'

export interface TripItem {
  id: ID
  kind: TripItemKind
  title: string
  date?: ISODate
  time?: string
  cost: number
  currency: Currency
  booked: boolean
  paid: boolean
  ref?: string
  note?: string
}

export interface CheckItem {
  id: ID
  text: string
  done: boolean
}

export interface Trip extends Base {
  name: string
  destination?: string
  start: ISODate
  end: ISODate
  budget: number
  currency: Currency
  items: TripItem[]
  packing: CheckItem[]
  note?: string
  goalId?: ID
}

// ---------------------------------------------------------------- notes, tasks, calendar

export interface Note extends Base {
  kind: 'note' | 'list'
  title: string
  body: string
  items: CheckItem[]
  pinned?: boolean
  color?: ColorSlot
}

export interface Task extends Base {
  title: string
  done: boolean
  due?: ISODate
  time?: string
  priority?: Priority
  note?: string
  /** Send a notification at the due time. */
  remind?: boolean
  repeat?: Frequency | 'daily'
  completedAt?: number
}

export interface CalEvent extends Base {
  title: string
  date: ISODate
  time?: string
  endDate?: ISODate
  location?: string
  note?: string
  /** Minutes before the event to notify. Undefined = no reminder. */
  remindMinutes?: number
  color?: ColorSlot
}

// ---------------------------------------------------------------- settings

export type Lang = 'ro' | 'en'
export type ThemePref = 'system' | 'light' | 'dark'

export interface Settings {
  lang: Lang
  theme: ThemePref
  baseCurrency: Currency
  /** Currencies offered in pickers, base currency first. */
  currencies: Currency[]
  /** How many units of the base currency one unit of each currency is worth. */
  rates: Record<Currency, number>
  ratesUpdatedAt?: number
  /** Day of the month the budget period starts on (1 to 28). Use your payday. */
  monthStartDay: number
  /** Spending money per period, base currency minor units. 0 = use income. */
  monthlyBudget: number
  weekStartsMonday: boolean
  lockEnabled: boolean
  /** Salted hash of the passcode, used when biometrics are unavailable. */
  pinHash?: string
  pinSalt?: string
  /** Minutes in the background before the app locks again. */
  lockAfterMinutes: number
  hideAmounts: boolean
  notifications: boolean
  haptics: boolean
  defaultAccountId?: ID
  onboarded: boolean
  lastBackupAt?: number
  /** Learned from past entries: normalised note text to category id. */
  learned: Record<string, ID>
}

// ---------------------------------------------------------------- database

export interface Database {
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  recurring: Recurring[]
  goals: Goal[]
  contributions: Contribution[]
  wishes: Wish[]
  vehicles: Vehicle[]
  carLogs: CarLog[]
  carDues: CarDue[]
  trips: Trip[]
  notes: Note[]
  tasks: Task[]
  events: CalEvent[]
}

export type CollectionName = keyof Database
export type Row<K extends CollectionName> = Database[K][number]

export const COLLECTIONS: CollectionName[] = [
  'accounts',
  'categories',
  'transactions',
  'recurring',
  'goals',
  'contributions',
  'wishes',
  'vehicles',
  'carLogs',
  'carDues',
  'trips',
  'notes',
  'tasks',
  'events',
]

export const SCHEMA_VERSION = 1

export interface BackupFile {
  app: 'rost'
  schema: number
  exportedAt: number
  settings: Settings
  data: Database
}
