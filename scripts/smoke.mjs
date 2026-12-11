// Opens every registered screen and sheet, with demo data and then with
// nothing at all, in both languages, and fails on any error or blank screen.
//   node scripts/smoke.mjs
import { chromium } from 'playwright-core'
import { seed } from './scenes.mjs'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
let failed = 0

for (const mode of ['demo', 'empty']) {
  for (const lang of ['ro', 'en']) {
    const page = await (await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true })).newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto('http://localhost:5199')
    await page.waitForFunction(() => window.__rost?.store.getState().ready)
    if (mode === 'demo') {
      await page.evaluate(seed, { theme: 'dark', lang })
      // One of everything that has a screen of its own.
      await page.evaluate(() => {
        const { store } = window.__rost
        const s = store.getState()
        const v = s.add('vehicles', { name: 'Car', fuel: 'petrol', odometer: 120000 })
        s.add('carDues', { vehicleId: v.id, kind: 'rca', date: '2030-01-01', everyMonths: 12 })
        s.add('carLogs', { vehicleId: v.id, kind: 'fuel', date: '2026-01-01', cost: 20000, currency: 'RON', odometer: 119000 })
        s.add('trips', { name: 'Trip', destination: 'Rome', start: '2030-05-01', end: '2030-05-05', budget: 100000, currency: 'EUR', items: [], packing: [] })
      })
    } else {
      await page.evaluate((lang) => {
        const s = window.__rost.store.getState()
        const a = s.add('accounts', { name: 'Card', type: 'card', currency: 'RON', initialBalance: 0 })
        s.setSettings({ onboarded: true, defaultAccountId: a.id, lang })
      }, lang)
    }
    await page.waitForTimeout(400)

    const plan = await page.evaluate(async () => {
      const reg = await import('/src/nav/registry.tsx')
      const db = window.__rost.store.getState().db
      const first = (c) => db[c][0]?.id
      const ids = {
        goal: { id: first('goals') },
        car: { id: first('vehicles') },
        trip: { id: first('trips') },
        note: { id: first('notes') },
      }
      const sheetProps = {
        contribute: { goalId: first('goals') },
        buyWish: { id: first('wishes') },
        tripItem: { tripId: first('trips') },
        carLog: { vehicleId: first('vehicles') },
        carDue: { vehicleId: first('vehicles') },
        'car.dueDone': { id: first('carDues') },
        'goals.spend': { goalId: first('goals') },
        'money.categoryBudget': { id: 'cat_groceries' },
        'notes.color': { id: first('notes') },
      }
      return {
        routes: Object.keys(reg.ROUTES).map((name) => [name, ids[name] ?? {}]),
        sheets: Object.keys(reg.SHEETS).map((name) => [name, sheetProps[name] ?? {}]),
      }
    })

    const visit = async (kind, name, props) => {
      const before = errors.length
      await page.evaluate(
        ([kind, name, props]) => {
          const { nav } = window.__rost
          nav.reset()
          kind === 'route' ? nav.push(name, props) : nav.openSheet(name, props)
        },
        [kind, name, props],
      )
      await page.waitForTimeout(350)
      const text = await page.evaluate(() => document.getElementById('root').innerText)
      const errs = errors.slice(before)
      const broke = /Something went wrong|Ceva n-a mers/.test(text)
      // A screen opened for something that no longer exists may say so; it may not crash.
      if (errs.length || text.trim().length < 10 || broke) {
        failed++
        console.log(`FAIL ${mode}/${lang} ${kind} ${name} ${JSON.stringify(props)}\n     ${errs.join('\n     ').slice(0, 500) || (broke ? 'error screen' : 'blank screen')}`)
      }
    }
    for (const tab of ['home', 'money', 'plans', 'agenda', 'notes']) {
      const before = errors.length
      await page.evaluate((t) => { window.__rost.nav.reset(); window.__rost.nav.setTab(t) }, tab)
      await page.waitForTimeout(350)
      if (errors.length > before) { failed++; console.log(`FAIL ${mode}/${lang} tab ${tab}\n     ${errors.slice(before).join('\n     ').slice(0, 500)}`) }
    }
    for (const [name, props] of plan.routes) await visit('route', name, props)
    for (const [name, props] of plan.sheets) await visit('sheet', name, props)
    // The same again pointing at things that no longer exist: nothing may crash.
    for (const [name] of plan.routes) await visit('route', name, { id: 'gone' })
    console.log(`ok   ${mode}/${lang}: 5 tabs, ${plan.routes.length} screens, ${plan.sheets.length} sheets`)
    await page.context().close()
  }
}
await browser.close()
console.log(failed ? `\n${failed} failed` : '\nall opened cleanly')
process.exit(failed ? 1 : 0)
