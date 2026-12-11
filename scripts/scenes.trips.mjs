// Scenes for the trips feature. Run with:
//   node scripts/shot.mjs --scenes scripts/scenes.trips.mjs --out screenshots/trips [--light] [--en]

const MILAN = 'City break la Milano'
const SKI = 'Schi la Bansko'
const PAST = 'Weekend la Brașov'

/** Seeds a trip that is under way, one to come and one that is over. Safe to run twice. */
export async function setup(page) {
  await page.evaluate(
    ([milan, ski, past]) => {
      const { store, actions } = window.__rost
      const s = store.getState()
      if (s.db.trips.some((t) => t.name === milan)) return

      const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const day = (offset) => {
        const d = new Date()
        d.setDate(d.getDate() + offset)
        return iso(d)
      }
      let n = 0
      const id = () => `demo-${++n}`
      const item = (kind, title, date, time, cost, currency, booked, paid, ref) => ({ id: id(), kind, title, date, time, cost, currency, booked, paid, ref })
      const pack = (text, done) => ({ id: id(), text, done })
      const account = actions.defaultAccountId()

      // Day 2 of 5.
      const trip = s.add('trips', {
        name: milan,
        destination: 'Milano, Italia',
        start: day(-1),
        end: day(3),
        budget: 120000,
        currency: 'EUR',
        note: 'Hotel: Via Solferino 12, check-in după 15:00.\nDe încercat: panzerotti la Luini.',
        items: [
          item('flight', 'Zbor OTP – BGY', day(-1), '06:40', 78000, 'RON', true, true, 'W6K8QF'),
          item('transport', 'Autocar Bergamo – Milano Centrale', day(-1), '09:10', 1000, 'EUR', false, false),
          item('lodging', 'Hotel Brera, 4 nopți', day(-1), '15:00', 42000, 'EUR', true, false, 'BK-48213977'),
          item('activity', 'Cina cea de Taină', day(0), '11:15', 1500, 'EUR', true, true, 'CEN-7741'),
          item('food', 'Cină în Navigli', day(1), '20:00', 6000, 'EUR', false, false),
          item('other', 'Suveniruri', undefined, undefined, 4000, 'EUR', false, false),
        ],
        packing: [
          pack('Buletin / pașaport', true),
          pack('Portofel și carduri', true),
          pack('Încărcător de telefon', true),
          pack('Baterie externă', true),
          pack('Medicamente', true),
          pack('Articole de toaletă', false),
          pack('Umbrelă', false),
          pack('Adaptor de priză', false),
        ],
      })
      if (account) {
        const spend = (note, offset, amount, currency, categoryId) =>
          actions.addTransaction({ type: 'expense', amount, currency, date: day(offset), categoryId, accountId: account, note, tripId: trip.id })
        spend('Wizz Air', -32, 78000, 'RON', 'cat_travel')
        spend('Cina cea de Taină, bilete', -20, 1500, 'EUR', 'cat_fun')
        spend('Taxi la aeroport', -1, 8500, 'RON', 'cat_transport')
        spend('Bilete de metrou, 3 zile', -1, 1560, 'EUR', 'cat_transport')
        spend('Prânz la Luini', -1, 1250, 'EUR', 'cat_restaurants')
        spend('Cafea și brioșă', 0, 650, 'EUR', 'cat_restaurants')
      }

      s.add('trips', {
        name: ski,
        destination: 'Bansko, Bulgaria',
        start: day(44),
        end: day(49),
        budget: 450000,
        currency: 'RON',
        items: [
          item('lodging', 'Apartament lângă gondolă', day(44), '14:00', 180000, 'RON', true, false, 'AB-2291'),
          item('activity', 'Skipass 5 zile', day(45), undefined, 22000, 'EUR', false, false),
        ],
        packing: [],
      })

      s.add('trips', {
        name: past,
        destination: 'Brașov',
        start: day(-66),
        end: day(-64),
        budget: 120000,
        currency: 'RON',
        items: [item('lodging', 'Pensiune în Șchei', day(-66), '14:00', 72000, 'RON', true, true)],
        packing: [],
      })
      const brasov = store.getState().db.trips.find((t) => t.name === past)
      if (account && brasov) {
        const spend = (note, offset, amount, categoryId) =>
          actions.addTransaction({ type: 'expense', amount, currency: 'RON', date: day(offset), categoryId, accountId: account, note, tripId: brasov.id })
        spend('Pensiune în Șchei', -66, 72000, 'cat_travel')
        spend('Benzină', -66, 28000, 'cat_car')
        spend('Restaurant Sergiana', -65, 31500, 'cat_restaurants')
        spend('Telecabină Tâmpa', -65, 6000, 'cat_fun')
      }
    },
    [MILAN, SKI, PAST],
  )
}

const tripId = (page, name) => page.evaluate((n) => window.__rost.store.getState().db.trips.find((t) => t.name === n)?.id, name)
const settle = (page) => page.waitForTimeout(500)

/** Scrolls the page that is on top. */
const scrollTo = (page, y) =>
  page.evaluate((top) => {
    const all = [...document.querySelectorAll('.scroll-y')]
    all[all.length - 1].scrollTop = top
  }, y)

const pushTrip = async (page, name = MILAN) => {
  const id = await tripId(page, name)
  await page.evaluate((v) => window.__rost.nav.push('trip', { id: v }), id)
  await settle(page)
  return id
}

const openSheet = (page, name, props) => page.evaluate(([n, p]) => window.__rost.nav.openSheet(n, p), [name, props])
const save = (page) => page.locator('[role=dialog] button', { hasText: /^(Salvează|Save)$/ }).click()

export const scenes = {
  'section': (page) => page.evaluate(() => window.__rost.nav.push('trips.preview')),
  'trips': (page) => page.evaluate(() => window.__rost.nav.push('trips')),
  'trip': (page) => pushTrip(page),
  'trip-plan': async (page) => {
    await pushTrip(page)
    await scrollTo(page, 520)
  },
  'trip-expenses': async (page) => {
    await pushTrip(page)
    await scrollTo(page, 1330)
  },
  'trip-packing': async (page) => {
    await pushTrip(page)
    await scrollTo(page, 99999)
  },
  'trip-upcoming': (page) => pushTrip(page, SKI),
  'trip-past': (page) => pushTrip(page, PAST),
  'trip-new-error': async (page) => {
    await openSheet(page, 'trip', { preset: { name: 'Paște la Viena', start: '2027-04-30', end: '2027-04-27', budget: 300000, currency: 'EUR' } })
    await settle(page)
    await save(page)
  },
  'trip-edit': async (page) => {
    await openSheet(page, 'trip', { id: await pushTrip(page) })
    await settle(page)
    await scrollTo(page, 99999)
  },
  'item-new': async (page) => openSheet(page, 'tripItem', { tripId: await pushTrip(page) }),
  'item-edit': async (page) => {
    const id = await pushTrip(page)
    const itemId = await page.evaluate((n) => window.__rost.store.getState().db.trips.find((t) => t.name === n)?.items[2]?.id, MILAN)
    await openSheet(page, 'tripItem', { tripId: id, itemId })
    await settle(page)
    await scrollTo(page, 99999)
  },
  // Last: it deletes the demo trips to show the empty block.
  'section-empty': async (page) => {
    await page.evaluate(() => {
      const { store, actions, nav } = window.__rost
      for (const t of store.getState().db.trips) actions.deleteTrip(t.id)
      nav.push('trips.preview')
    })
  },
}
