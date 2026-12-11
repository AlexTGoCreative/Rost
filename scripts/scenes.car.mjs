// Scenes for the car feature. Run with:
//   node scripts/shot.mjs --scenes scripts/scenes.car.mjs --out screenshots/car [--light] [--en]

const PLATE = 'B 123 RST'

/** Seeds one car with a year of costs and four deadlines. Safe to run twice. */
export async function setup(page) {
  await page.evaluate((plate) => {
    const { store, actions } = window.__rost
    const s = store.getState()
    if (s.db.vehicles.some((v) => v.plate === plate)) return

    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const day = (offset) => {
      const d = new Date()
      d.setDate(d.getDate() + offset)
      return iso(d)
    }

    const car = s.add('vehicles', { name: 'BMW Seria 3', make: 'BMW', model: '320d', year: 2019, plate, fuel: 'diesel', odometer: 144200 })
    const log = (kind, offset, cost, extra = {}) =>
      actions.addCarLog({ vehicleId: car.id, kind, date: day(offset), cost, currency: 'RON', ...extra })

    // Oldest first, so the odometer climbs the way it would in real use.
    log('insurance', -215, 235000, { note: 'CASCO Allianz' })
    log('tax', -190, 14000, { note: 'Rovinietă 12 luni' })
    log('oil', -150, 65000, { odometer: 144350, note: 'Ulei și filtre' })
    log('service', -150, 124000, { odometer: 144350, note: 'Revizie anuală' })
    log('fuel', -112, 33480, { odometer: 145180, litres: 43.9, note: 'OMV' })
    log('repair', -96, 78000, { odometer: 145600, note: 'Plăcuțe de frână față' })
    log('fuel', -81, 34610, { odometer: 145950, litres: 45.3, note: 'Petrom' })
    log('fuel', -53, 36080, { odometer: 146700, litres: 47.1, note: 'OMV' })
    log('tires', -40, 189000, { odometer: 147020, note: 'Anvelope de iarnă' })
    log('fuel', -25, 34230, { odometer: 147480, litres: 44.8, note: 'MOL' })
    log('wash', -9, 6000)
    log('fuel', -3, 35240, { odometer: 148250, litres: 46.2, note: 'OMV, plin' })

    s.add('carDues', { vehicleId: car.id, kind: 'itp', dueDate: day(-8), everyMonths: 24, estCost: 15000, currency: 'RON' })
    const rca = s.add('carDues', { vehicleId: car.id, kind: 'rca', dueDate: day(9), everyMonths: 12, estCost: 145000, currency: 'RON' })
    s.add('carDues', { vehicleId: car.id, kind: 'rovinieta', dueDate: day(64), everyMonths: 12, estCost: 14000, currency: 'RON' })
    s.add('carDues', {
      vehicleId: car.id,
      kind: 'oil',
      dueDate: day(150),
      dueOdometer: 154350,
      everyMonths: 12,
      everyKm: 10000,
      estCost: 65000,
      currency: 'RON',
    })

    // One deadline already has money set aside for it.
    const goal = actions.createGoal({
      name: 'RCA',
      target: 145000,
      currency: 'RON',
      deadline: day(9),
      icon: 'car',
      link: { kind: 'car', id: rca.id },
    })
    store.getState().update('carDues', rca.id, { goalId: goal.id })
    actions.contribute(goal.id, 60000, day(-40))
    actions.contribute(goal.id, 35000, day(-10))
  }, PLATE)
}

const carId = (page) => page.evaluate((plate) => window.__rost.store.getState().db.vehicles.find((v) => v.plate === plate)?.id, PLATE)
const settle = (page) => page.waitForTimeout(500)

/** Scrolls the page that is on top. */
const scrollTo = (page, y) =>
  page.evaluate((top) => {
    const all = [...document.querySelectorAll('.scroll-y')]
    all[all.length - 1].scrollTop = top
  }, y)

const pushCar = async (page) => {
  const id = await carId(page)
  await page.evaluate((v) => window.__rost.nav.push('car', { id: v }), id)
  await settle(page)
  return id
}

const openSheet = (page, name, props) => page.evaluate(([n, p]) => window.__rost.nav.openSheet(n, p), [name, props])

const dueId = (page, kind) =>
  page.evaluate((k) => window.__rost.store.getState().db.carDues.find((d) => d.kind === k)?.id, kind)

export const scenes = {
  'section': (page) => page.evaluate(() => window.__rost.nav.push('car.preview')),
  'car': pushCar,
  'car-costs': async (page) => {
    await pushCar(page)
    await scrollTo(page, 560)
  },
  'car-history': async (page) => {
    await pushCar(page)
    await scrollTo(page, 1250)
  },
  'car-end': async (page) => {
    await pushCar(page)
    await scrollTo(page, 99999)
  },
  'vehicle-edit': async (page) => openSheet(page, 'vehicle', { id: await pushCar(page) }),
  'vehicle-new-error': async (page) => {
    await openSheet(page, 'vehicle', {})
    await settle(page)
    await page.locator('[role=dialog] button', { hasText: /Salvează|Save/ }).click()
  },
  'log-new': async (page) => openSheet(page, 'carLog', { vehicleId: await pushCar(page) }),
  'log-edit': async (page) => {
    await pushCar(page)
    const id = await page.evaluate(() => {
      const logs = window.__rost.store.getState().db.carLogs.filter((l) => l.kind === 'fuel')
      return logs.sort((a, b) => b.date.localeCompare(a.date))[0]?.id
    })
    await openSheet(page, 'carLog', { id })
    await settle(page)
    await scrollTo(page, 99999)
  },
  'due-new': async (page) => openSheet(page, 'carDue', { vehicleId: await pushCar(page) }),
  'due-new-error': async (page) => {
    await openSheet(page, 'carDue', { vehicleId: await pushCar(page) })
    await settle(page)
    await page.locator('[role=dialog] button', { hasText: /Altceva|Something else/ }).click()
    await page.locator('[role=dialog] button', { hasText: /Salvează|Save/ }).click()
    await scrollTo(page, 99999)
  },
  'due-edit': async (page) => {
    await pushCar(page)
    await openSheet(page, 'carDue', { id: await dueId(page, 'oil') })
    await settle(page)
    await scrollTo(page, 99999)
  },
  'due-done': async (page) => {
    await pushCar(page)
    await openSheet(page, 'car.dueDone', { id: await dueId(page, 'rca') })
  },
  // Last: it deletes the demo car to show the empty block.
  'section-empty': async (page) => {
    const id = await carId(page)
    await page.evaluate((v) => {
      window.__rost.actions.deleteVehicle(v)
      window.__rost.nav.push('car.preview')
    }, id)
  },
}
