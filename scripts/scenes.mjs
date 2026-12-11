// Scenes for scripts/shot.mjs. Each one drives the app to a state worth a look.

/** Runs in the page: puts the app past setup, with demo data, in the chosen theme and language. */
export function seed({ theme, lang }) {
  const { store, actions } = window.__rost
  const s = store.getState()
  s.setSettings({ theme, lang })
  if (s.settings.onboarded) return
  const ro = lang === 'ro'
  const pad = (n) => String(n).padStart(2, '0')
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const day = (offset) => {
    const d = new Date()
    d.setDate(d.getDate() + offset)
    return iso(d)
  }
  const card = s.add('accounts', { name: 'Card', type: 'card', currency: 'RON', initialBalance: 640000 })
  const cash = s.add('accounts', { name: ro ? 'Numerar' : 'Cash', type: 'cash', currency: 'RON', initialBalance: 35000 })
  s.add('accounts', { name: 'Revolut', type: 'card', currency: 'EUR', initialBalance: 42000 })
  s.setSettings({ onboarded: true, defaultAccountId: card.id, monthlyBudget: 700000, monthStartDay: 1 })

  const tx = (offset, amount, categoryId, note, extra = {}) =>
    actions.addTransaction({ type: 'expense', amount, currency: 'RON', date: day(offset), categoryId, accountId: card.id, note, ...extra })
  tx(-45, 850000, 'cat_salary', ro ? 'Salariu' : 'Salary', { type: 'income' })
  tx(-9, 850000, 'cat_salary', ro ? 'Salariu' : 'Salary', { type: 'income' })
  const spend = [
    [0, 4500, 'cat_restaurants', ro ? 'Prânz' : 'Lunch'],
    [0, 1800, 'cat_restaurants', ro ? 'Cafea' : 'Coffee', { accountId: cash.id }],
    [-1, 23750, 'cat_groceries', 'Lidl'],
    [-1, 31000, 'cat_car', ro ? 'Benzină' : 'Fuel'],
    [-2, 5990, 'cat_subscriptions', 'Netflix'],
    [-2, 8900, 'cat_fun', 'Cinema'],
    [-3, 18240, 'cat_groceries', 'Kaufland'],
    [-4, 12000, 'cat_health', ro ? 'Farmacie' : 'Pharmacy'],
    [-5, 34900, 'cat_shopping', ro ? 'Pantofi' : 'Shoes'],
    [-6, 9700, 'cat_restaurants', 'Pizza'],
    [-7, 21000, 'cat_utilities', ro ? 'Curent' : 'Electricity'],
    [-8, 16480, 'cat_groceries', 'Mega Image'],
    [-9, 4200, 'cat_transport', 'Bolt'],
    [-10, 180000, 'cat_home', ro ? 'Chirie' : 'Rent'],
    [-11, 6500, 'cat_care', ro ? 'Tuns' : 'Haircut', { accountId: cash.id }],
    [-18, 27000, 'cat_groceries', 'Carrefour'],
    [-20, 45000, 'cat_gifts', ro ? 'Cadou Ana' : 'Gift for Ana'],
    [-24, 15500, 'cat_restaurants', ro ? 'Cină' : 'Dinner'],
    [-27, 29000, 'cat_car', ro ? 'Benzină' : 'Fuel'],
    [-31, 19800, 'cat_groceries', 'Lidl'],
    [-35, 9900, 'cat_education', ro ? 'Carte' : 'Book'],
    [-40, 180000, 'cat_home', ro ? 'Chirie' : 'Rent'],
  ]
  for (const [o, a, c, n, e] of spend) tx(o, a, c, n, e)

  s.add('recurring', { title: ro ? 'Chirie' : 'Rent', type: 'expense', amount: 180000, currency: 'RON', categoryId: 'cat_home', frequency: 'monthly', nextDate: day(21), remindDays: 1 })
  s.add('recurring', { title: 'Digi', type: 'expense', amount: 6500, currency: 'RON', categoryId: 'cat_utilities', frequency: 'monthly', nextDate: day(2), remindDays: 0 })
  s.add('recurring', { title: 'Spotify', type: 'expense', amount: 2699, currency: 'RON', categoryId: 'cat_subscriptions', frequency: 'monthly', nextDate: day(-1) })
  s.add('recurring', { title: ro ? 'Salariu' : 'Salary', type: 'income', amount: 850000, currency: 'RON', categoryId: 'cat_salary', frequency: 'monthly', nextDate: day(16) })

  const trip = actions.createGoal({ name: ro ? 'Vacanță Grecia' : 'Greece holiday', target: 600000, currency: 'RON', deadline: day(170), icon: 'plane', color: 3 })
  actions.contribute(trip.id, 150000, day(-40))
  actions.contribute(trip.id, 90000, day(-12))
  const oil = actions.createGoal({ name: ro ? 'Schimb ulei' : 'Oil change', target: 50000, currency: 'RON', deadline: day(35), icon: 'car', color: 7 })
  actions.contribute(oil.id, 20000, day(-5))
  const fund = actions.createGoal({ name: ro ? 'Fond de urgență' : 'Emergency fund', target: 2000000, currency: 'RON', icon: 'piggy', color: 6 })
  actions.contribute(fund.id, 520000, day(-30))

  s.add('tasks', { title: ro ? 'Sună la bancă' : 'Call the bank', done: false, due: day(0), time: '10:00', remind: true })
  s.add('tasks', { title: ro ? 'Reînnoiește abonamentul la sală' : 'Renew the gym pass', done: false, due: day(3) })
  s.add('events', { title: 'Dentist', date: day(1), time: '15:00', remindMinutes: 60 })
  s.add('wishes', { name: 'AirPods Pro', price: 120000, currency: 'RON', priority: 2 })
  s.add('notes', { kind: 'note', title: ro ? 'Idei cadouri' : 'Gift ideas', body: ro ? 'Mama: eșarfă\nAndrei: boxă portabilă' : 'Mum: scarf\nAndrei: portable speaker', items: [] })
}

const go = (tab) => (page) => page.evaluate((t) => window.__rost.nav.setTab(t), tab)
const push = (name, params) => (page) => page.evaluate(([n, p]) => window.__rost.nav.push(n, p), [name, params])
const sheet = (name, props) => (page) => page.evaluate(([n, p]) => window.__rost.nav.openSheet(n, p), [name, props])
const typeQuick = (text) => async (page) => {
  await sheet('quick')(page)
  await page.waitForTimeout(400)
  await page.locator('textarea').first().fill(text)
}
const scrollDown = (px) => (page) =>
  page.evaluate((y) => {
    const els = [...document.querySelectorAll('.scroll-y')]
    els[els.length - 1]?.scrollTo(0, y)
  }, px)

export const scenes = {
  home: go('home'),
  home2: async (page) => {
    await go('home')(page)
    await scrollDown(620)(page)
  },
  money: go('money'),
  plans: go('plans'),
  agenda: go('agenda'),
  notes: go('notes'),
  quick: sheet('quick'),
  quickExpense: typeQuick('Am cheltuit 250 lei pe mâncare azi'),
  quickGoal: typeQuick('Pune deoparte 500 lei pentru schimb ulei pe 15 ianuarie'),
  quickEvent: typeQuick('Dentist mâine la 15:00'),
  quickList: typeQuick('Cumpără lapte, ouă și pâine'),
  settings: push('settings'),
  settings2: async (page) => {
    await push('settings')(page)
    await page.waitForTimeout(500)
    await scrollDown(700)(page)
  },
  stats: push('stats'),
  stats2: async (page) => {
    await push('stats')(page)
    await page.waitForTimeout(500)
    await scrollDown(560)(page)
  },
  stats3: async (page) => {
    await push('stats')(page)
    await page.waitForTimeout(500)
    await scrollDown(1500)(page)
  },
}
