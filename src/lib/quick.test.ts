import { describe, expect, it } from 'vitest'
import { parseQuick, type QuickContext } from './quick'
import { seedCategories } from '../store/defaults'

// Friday, 11 December 2026.
const ctx: QuickContext = {
  today: '2026-12-11',
  baseCurrency: 'RON',
  categories: seedCategories(0),
  goals: [{ id: 'g1', name: 'Vacanță Grecia' }],
  learned: {},
}
const p = (s: string, c: Partial<QuickContext> = {}) => parseQuick(s, { ...ctx, ...c })!

describe('expenses', () => {
  it('reads the examples from the brief', () => {
    expect(p('I spent 250 RON on groceries today')).toMatchObject({
      intent: 'expense', amount: 25000, currency: 'RON', date: '2026-12-11', categoryId: 'cat_groceries', title: 'Groceries',
    })
    expect(p('Am cheltuit 250 lei pe mâncare azi')).toMatchObject({
      intent: 'expense', amount: 25000, currency: 'RON', date: '2026-12-11', categoryId: 'cat_groceries', title: 'Mâncare',
    })
  })
  it('takes a bare number as an amount in the base currency', () => {
    expect(p('cafea 12')).toMatchObject({ intent: 'expense', amount: 1200, currency: 'RON', categoryId: 'cat_restaurants', title: 'Cafea' })
    expect(p('cafea 12,50')).toMatchObject({ amount: 1250 })
    expect(p('12.50 coffee')).toMatchObject({ amount: 1250, title: 'Coffee' })
  })
  it('reads other currencies and symbols', () => {
    expect(p('hotel 120 euro')).toMatchObject({ amount: 12000, currency: 'EUR', categoryId: 'cat_travel' })
    expect(p('€20 lunch')).toMatchObject({ amount: 2000, currency: 'EUR', categoryId: 'cat_restaurants', title: 'Lunch' })
    expect(p('paid $9.99 for spotify yesterday')).toMatchObject({ amount: 999, currency: 'USD', date: '2026-12-10', categoryId: 'cat_subscriptions', title: 'Spotify' })
  })
  it('reads thousands', () => {
    expect(p('laptop 4.500 lei')).toMatchObject({ amount: 450000 })
    expect(p('laptop 4.500,99 lei')).toMatchObject({ amount: 450099 })
    expect(p('rent 1,250.50 eur')).toMatchObject({ amount: 125050, currency: 'EUR', categoryId: 'cat_home' })
    expect(p('mașină 5k eur')).toMatchObject({ amount: 500000, currency: 'EUR' })
    expect(p('am dat 20 de lei pe taxi')).toMatchObject({ amount: 2000, categoryId: 'cat_transport', title: 'Taxi' })
  })
  it('puts past dates in the past', () => {
    expect(p('benzină 300 lei ieri')).toMatchObject({ date: '2026-12-10', categoryId: 'cat_car', car: true })
    expect(p('cina 180 lei joi')).toMatchObject({ date: '2026-12-10' })
    expect(p('cadou 200 lei pe 3 decembrie')).toMatchObject({ date: '2026-12-03', categoryId: 'cat_gifts' })
    expect(p('bought shoes 400 lei on 20 November')).toMatchObject({ date: '2026-11-20', categoryId: 'cat_shopping', title: 'Shoes' })
    expect(p('pizza 60 lei pe 28')).toMatchObject({ date: '2026-11-28', amount: 6000 })
  })
  it('keeps the odometer out of the amount', () => {
    expect(p('schimb ulei 450 lei la 120.000 km')).toMatchObject({ amount: 45000, odometer: 120000, car: true, categoryId: 'cat_car', title: 'Schimb ulei' })
  })
  it('prefers the longest keyword and learned categories', () => {
    expect(p('bolt food 45 lei')).toMatchObject({ categoryId: 'cat_restaurants' })
    expect(p('bolt 22 lei')).toMatchObject({ categoryId: 'cat_transport' })
    expect(p('bolt 22 lei', { learned: { bolt: 'cat_fun' } })).toMatchObject({ categoryId: 'cat_fun' })
  })
})

describe('income', () => {
  it('reads salary and received money', () => {
    expect(p('salariu 7500 lei')).toMatchObject({ intent: 'income', amount: 750000, categoryId: 'cat_salary', title: 'Salariu' })
    expect(p('am primit 300 euro freelance')).toMatchObject({ intent: 'income', amount: 30000, currency: 'EUR', categoryId: 'cat_extra' })
    expect(p('received 1000 RON')).toMatchObject({ intent: 'income', amount: 100000 })
  })
})

describe('goals', () => {
  it('reads the example from the brief', () => {
    expect(p('Set aside 500 RON for an oil change on January 15')).toMatchObject({
      intent: 'goal', amount: 50000, currency: 'RON', date: '2027-01-15', title: 'Oil change', car: true,
    })
    expect(p('Pune deoparte 500 RON pentru schimbul de ulei pe 15 ianuarie')).toMatchObject({
      intent: 'goal', amount: 50000, date: '2027-01-15', title: 'Schimbul de ulei', car: true,
    })
  })
  it('matches an existing goal', () => {
    expect(p('pune deoparte 300 lei pentru vacanța Grecia')).toMatchObject({ intent: 'goal', goalId: 'g1', amount: 30000 })
    expect(p('save 200 eur for a new phone')).toMatchObject({ intent: 'goal', amount: 20000, currency: 'EUR', title: 'New phone' })
  })
})

describe('wishlist', () => {
  it('reads wishes', () => {
    expect(p('vreau AirPods Pro 1200 lei')).toMatchObject({ intent: 'wish', amount: 120000, title: 'AirPods Pro' })
    expect(p('I want a standing desk 1800 lei by March 1')).toMatchObject({ intent: 'wish', amount: 180000, date: '2027-03-01', title: 'Standing desk' })
  })
})

describe('tasks and events', () => {
  it('reads reminders', () => {
    expect(p('Remind me to pay rent on Friday')).toMatchObject({ intent: 'task', date: '2026-12-11', title: 'Pay rent', remind: true })
    expect(p('amintește-mi să plătesc chiria luni')).toMatchObject({ intent: 'task', date: '2026-12-14', title: 'Plătesc chiria', remind: true })
    expect(p('remind me to call the bank next friday at 10am')).toMatchObject({ intent: 'task', date: '2026-12-18', time: '10:00', title: 'Call the bank' })
    expect(p('trebuie să reînnoiesc RCA în 2 săptămâni')).toMatchObject({ intent: 'task', date: '2026-12-25', title: 'Reînnoiesc RCA' })
  })
  it('reads appointments', () => {
    expect(p('Dentist mâine la 15:00')).toMatchObject({ intent: 'event', date: '2026-12-12', time: '15:00', title: 'Dentist' })
    expect(p('dentist maine la 15')).toMatchObject({ intent: 'event', date: '2026-12-12', time: '15:00', title: 'Dentist' })
    expect(p('Meeting with Ana on 20 Dec at 3pm')).toMatchObject({ intent: 'event', date: '2026-12-20', time: '15:00', title: 'Meeting with Ana' })
    expect(p('ITP pe 15.03.2027')).toMatchObject({ intent: 'task', date: '2027-03-15', title: 'ITP' })
    expect(p('zbor Milano 2027-02-03 06:40')).toMatchObject({ intent: 'event', date: '2027-02-03', time: '06:40', title: 'Zbor Milano' })
  })
  it('falls back to a task or a note', () => {
    expect(p('sună la mama')).toMatchObject({ intent: 'task', title: 'Sună la mama' })
    expect(p('an idea for the summer trip: rent a camper van and drive the coast')).toMatchObject({ intent: 'note' })
    expect(p('notă: codul de la interfon e 4521')).toMatchObject({ intent: 'note', title: 'Codul de la interfon e 4521' })
  })
  it('does not read numbers in tasks as money', () => {
    expect(p('remind me to call 112 tomorrow')).toMatchObject({ intent: 'task', date: '2026-12-12', title: 'Call 112' })
    expect(p('remind me to call 112 tomorrow').amount).toBeUndefined()
  })
})

describe('lists', () => {
  it('splits shopping items', () => {
    expect(p('cumpără lapte, ouă și pâine')).toMatchObject({ intent: 'list', items: ['Lapte', 'Ouă', 'Pâine'] })
    expect(p('buy milk, eggs and bread')).toMatchObject({ intent: 'list', items: ['Milk', 'Eggs', 'Bread'] })
  })
})

describe('edge cases', () => {
  it('returns null for nothing', () => {
    expect(parseQuick('   ', ctx)).toBeNull()
  })
  it('does not mistake months for weekdays', () => {
    expect(p('plătesc asigurarea în 3 luni')).toMatchObject({ date: '2027-03-11' })
    expect(p('ședință luni la 9:30')).toMatchObject({ intent: 'event', date: '2026-12-14', time: '09:30' })
  })
})
