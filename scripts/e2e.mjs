// End-to-end check in a real browser: types sentences into quick add, saves
// them, then round-trips a backup. Needs the dev server on port 5199.
//   node scripts/e2e.mjs
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await (await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  ' + detail : ''}`)
}
const state = (fn, arg) => page.evaluate(fn, arg)

await page.goto('http://localhost:5199')
await page.waitForFunction(() => window.__rost?.store.getState().ready)

// First run: the setup screens.
await page.getByRole('button').last().click()
await page.waitForTimeout(400)
await state(() => {
  const { store } = window.__rost
  const s = store.getState()
  if (!s.settings.onboarded) {
    const card = s.add('accounts', { name: 'Card', type: 'card', currency: 'RON', initialBalance: 100000 })
    s.setSettings({ onboarded: true, defaultAccountId: card.id, lang: 'ro', monthlyBudget: 300000 })
  }
})
await page.waitForTimeout(400)

async function quick(text) {
  await state(() => {
    window.__rost.nav.reset()
    window.__rost.nav.openSheet('quick')
  })
  await page.waitForTimeout(450)
  await page.locator('textarea').first().fill(text)
  await page.waitForTimeout(200)
  await page.getByRole('button', { name: /^(Adaugă|Add)$/ }).click()
  await page.waitForTimeout(450)
}
const db = () => state(() => window.__rost.store.getState().db)
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = iso(new Date())
const tomorrow = iso(new Date(Date.now() + 86400000))

await quick('Am cheltuit 250 lei pe mâncare azi')
let d = await db()
let tx = d.transactions.at(-1)
check('expense in Romanian', d.transactions.length === 1 && tx.type === 'expense' && tx.amount === 25000 && tx.currency === 'RON' && tx.date === today && tx.categoryId === 'cat_groceries', JSON.stringify(tx))

await quick('I spent 12.50 EUR on coffee yesterday')
d = await db()
tx = d.transactions.at(-1)
check('expense in English, in euro', d.transactions.length === 2 && tx.amount === 1250 && tx.currency === 'EUR' && tx.categoryId === 'cat_restaurants', JSON.stringify(tx))

await quick('Salariu 8500 lei')
d = await db()
tx = d.transactions.at(-1)
check('income', tx.type === 'income' && tx.amount === 850000, JSON.stringify(tx))

await quick('Set aside 500 RON for an oil change on January 15')
d = await db()
const goal = d.goals.at(-1)
check('goal with a deadline and a first amount', d.goals.length === 1 && /-01-15$/.test(goal.deadline ?? '') && goal.target === 50000, JSON.stringify({ goal, c: d.contributions }))

await quick('Dentist mâine la 15:00')
d = await db()
const ev = d.events.at(-1)
check('appointment', d.events.length === 1 && ev.date === tomorrow && ev.time === '15:00' && /dentist/i.test(ev.title), JSON.stringify(ev))

await quick('Cumpără lapte, ouă și pâine')
d = await db()
const list = d.notes.at(-1)
check('shopping list', d.notes.length === 1 && list.kind === 'list' && list.items.length === 3, JSON.stringify(list))

await quick('Sună la bancă vineri')
d = await db()
check('task with a day', d.tasks.length === 1 && Boolean(d.tasks[0].due), JSON.stringify(d.tasks[0]))

await quick('Vreau căști noi 900 lei')
d = await db()
check('wish', d.wishes.length === 1 && d.wishes[0].price === 90000, JSON.stringify(d.wishes[0]))

// Balances follow.
const bal = await state(() => {
  const { store } = window.__rost
  const s = store.getState()
  return s.db.accounts.map((a) => a.id)
})
check('one account', bal.length === 1)

// Backup round trip.
const before = await state(() => JSON.stringify(window.__rost.store.getState().exportBackup().data))
const file = await state(() => JSON.stringify(window.__rost.store.getState().exportBackup()))
await state(() => window.__rost.store.getState().wipe())
await page.waitForTimeout(300)
d = await db()
check('erase empties everything', d.transactions.length === 0 && d.goals.length === 0 && d.notes.length === 0)
await state((f) => window.__rost.store.getState().importBackup(JSON.parse(f)), file)
await page.waitForTimeout(600)
const after = await state(() => JSON.stringify(window.__rost.store.getState().exportBackup().data))
check('restore brings everything back', before === after)

// It survives a reload (IndexedDB).
await page.waitForTimeout(900)
await page.reload()
await page.waitForFunction(() => window.__rost?.store.getState().ready)
const reloaded = await state(() => JSON.stringify(window.__rost.store.getState().exportBackup().data))
check('data survives a restart', reloaded === before)

// Passcode lock on the web.
await state(() => window.__rost.nav.openSheet('settings.pin', { enable: true }))
await page.waitForTimeout(500)
const typePin = async (pin) => {
  for (const digit of pin) await page.keyboard.press(digit)
  await page.waitForTimeout(600)
}
await typePin('1234')
await typePin('1234')
check('passcode turns the lock on', await state(() => window.__rost.store.getState().settings.lockEnabled === true))
await page.waitForTimeout(900)
await page.reload()
await page.waitForFunction(() => window.__rost?.store.getState().ready)
await page.waitForTimeout(500)
check('opens locked after a restart', await state(() => window.__rost.lock.getState().locked === true))
await typePin('9999')
check('a wrong passcode does not unlock', await state(() => window.__rost.lock.getState().locked === true))
await typePin('1234')
check('the right passcode unlocks', await state(() => window.__rost.lock.getState().locked === false))

check('no errors in the console', errors.length === 0, [...new Set(errors)].join(' | ').slice(0, 600))
await browser.close()
console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exit(failed ? 1 : 0)
