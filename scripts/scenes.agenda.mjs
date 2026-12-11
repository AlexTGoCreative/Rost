// Scenes for the Agenda tab (calendar, upcoming, the event sheet).
//   node scripts/shot.mjs --scenes scripts/scenes.agenda.mjs --out screenshots/agenda [--light] [--en]

let LANG = 'ro'
const L = (ro, en) => (LANG === 'ro' ? ro : en)

/** Adds demo events, tasks, bills, a goal, a trip and a car deadline on top of the base seed. Does nothing when they are already there. */
export async function setup(page, { lang } = {}) {
  LANG = lang ?? 'ro'
  await page.evaluate(() => {
    const { store } = window.__rost
    const s = store.getState()
    if (s.db.events.some((x) => x.title === 'Ședință cu echipa')) return

    const pad = (n) => String(n).padStart(2, '0')
    const day = (offset) => {
      const d = new Date()
      d.setDate(d.getDate() + offset)
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    }

    s.add('events', { title: 'Ședință cu echipa', date: day(0), time: '11:00', location: 'Birou, etajul 3', remindMinutes: 10 })
    s.add('events', { title: 'Cină cu părinții', date: day(1), time: '19:30', location: 'La Mama, Dorobanți' })
    s.add('events', { title: 'Control la dentist', date: day(4), time: '15:30', remindMinutes: 60, note: 'De luat radiografia.' })
    s.add('events', { title: 'Conferința DevTalks', date: day(6), endDate: day(7), location: 'Cluj-Napoca' })
    s.add('events', { title: 'Ziua Ioanei', date: day(9), remindMinutes: 1440 })
    s.add('events', { title: 'Adunarea asociației de proprietari', date: day(-5), time: '18:00' })

    s.add('tasks', { title: 'Ia coletul de la easybox', done: false, due: day(0) })
    s.add('tasks', { title: 'Trimite contractul semnat', done: false, due: day(-1), priority: 1 })
    s.add('tasks', { title: 'Cumpără bradul', done: false, due: day(8) })

    // The base seed already has bills; add them only when it has none.
    if (!s.db.recurring.length) {
      s.add('recurring', { title: 'Netflix', type: 'expense', amount: 5600, currency: 'RON', categoryId: 'cat_subscriptions', frequency: 'monthly', nextDate: day(0) })
      s.add('recurring', { title: 'Internet Digi', type: 'expense', amount: 5500, currency: 'RON', categoryId: 'cat_utilities', frequency: 'monthly', nextDate: day(-2) })
      s.add('recurring', { title: 'Chirie', type: 'expense', amount: 180000, currency: 'RON', categoryId: 'cat_home', frequency: 'monthly', nextDate: day(4), remindDays: 1 })
      s.add('recurring', { title: 'Salariu', type: 'income', amount: 850000, currency: 'RON', categoryId: 'cat_salary', frequency: 'monthly', nextDate: day(3) })
    }

    s.add('goals', { name: 'Laptop nou', target: 600000, currency: 'RON', deadline: day(14), icon: 'laptop', color: 1 })
    s.add('wishes', { name: 'Căști cu anulare de zgomot', price: 120000, currency: 'RON', priority: 2, targetDate: day(10) })
    s.add('trips', { name: 'Crăciun la Brașov', destination: 'Brașov', start: day(12), end: day(16), budget: 250000, currency: 'RON', items: [], packing: [] })

    const car = s.add('vehicles', { name: 'Dacia Duster', plate: 'B 123 ABC', fuel: 'diesel', odometer: 84200 })
    s.add('carDues', { vehicleId: car.id, kind: 'itp', dueDate: day(18), estCost: 15000, currency: 'RON' })
    s.add('carDues', { vehicleId: car.id, kind: 'other', title: 'Schimb anvelope de iarnă', dueDate: day(2) })
  })
}

const go = (tab) => (page) => page.evaluate((t) => window.__rost.nav.setTab(t), tab)
const segment = (ro, en) => (page) => page.getByRole('tab', { name: L(ro, en), exact: true }).click()
const scrollTo = (y) => (page) => page.evaluate((top) => document.querySelector('.scroll-y')?.scrollTo(0, top), y)

/** The date `offset` days from now, as the app writes it. */
const dayISO = (page, offset) =>
  page.evaluate((o) => {
    const d = new Date()
    d.setDate(d.getDate() + o)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }, offset)

const calendar = async (page) => {
  await go('agenda')(page)
  await segment('Calendar', 'Calendar')(page)
  // Back on today, whatever an earlier scene selected.
  const todayButton = page.locator('.rounded-card button', { hasText: new RegExp(`^${L('Azi', 'Today')}$`) })
  if (await todayButton.count()) await todayButton.click()
  await scrollTo(0)(page)
}
const upcoming = async (page) => {
  await go('agenda')(page)
  await segment('Urmează', 'Upcoming')(page)
  await scrollTo(0)(page)
}

export const scenes = {
  calendar,
  'calendar-list': async (page) => {
    await calendar(page)
    await scrollTo(99999)(page)
  },
  'calendar-free': async (page) => {
    await calendar(page)
    // The first day after today with nothing on it.
    await page.locator(`button[aria-current] ~ button[aria-label$="${L('nimic programat', 'nothing planned')}"]`).first().click()
    await page.waitForTimeout(200)
    await scrollTo(99999)(page)
  },
  'calendar-next': async (page) => {
    await calendar(page)
    await page.getByRole('button', { name: L('Luna următoare', 'Next month') }).click()
  },
  upcoming,
  'upcoming-more': async (page) => {
    await upcoming(page)
    await scrollTo(620)(page)
  },
  add: async (page) => {
    await calendar(page)
    const date = await dayISO(page, 0)
    await page.evaluate((d) => window.__rost.nav.openSheet('agenda.add', { date: d }), date)
  },
  'event-new': async (page) => {
    await calendar(page)
    const date = await dayISO(page, 3)
    await page.evaluate((d) => window.__rost.nav.openSheet('event', { preset: { date: d } }), date)
  },
  'event-edit': async (page) => {
    await calendar(page)
    const id = await page.evaluate(() => window.__rost.store.getState().db.events.find((e) => e.title === 'Control la dentist')?.id)
    await page.evaluate((i) => window.__rost.nav.openSheet('event', { id: i }), id)
  },
  'event-error': async (page) => {
    await calendar(page)
    const [date, endDate] = [await dayISO(page, 5), await dayISO(page, 3)]
    await page.evaluate(([d, e]) => window.__rost.nav.openSheet('event', { preset: { title: 'Weekend la munte', date: d, endDate: e } }), [date, endDate])
    await page.waitForTimeout(500)
    await page.getByRole('button', { name: L('Salvează', 'Save'), exact: true }).click()
  },
}
