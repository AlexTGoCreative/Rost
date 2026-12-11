// Scenes for the savings goals and wishlist area.
//
//   node scripts/shot.mjs --scenes scripts/scenes.goals.mjs --out screenshots/goals [--light] [--en] [scene ...]
//
// setup() adds demo data on top of the base seed from scenes.mjs: goals at
// different stages, three months of contributions, a wishlist, and enough
// income and spending for a saving rate to exist.

const G = {
  trip: 'demo_goal_trip',
  laptop: 'demo_goal_laptop',
  gifts: 'demo_goal_gifts',
  emergency: 'demo_goal_emergency',
  headphones: 'demo_goal_headphones',
  phone: 'demo_goal_phone',
}
const W = {
  headphones: 'demo_wish_headphones',
  watch: 'demo_wish_watch',
  bike: 'demo_wish_bike',
  robot: 'demo_wish_robot',
  backpack: 'demo_wish_backpack',
  keyboard: 'demo_wish_keyboard',
}

/** Runs in the page. Safe to call more than once. */
function seedGoals({ lang, G, W }) {
  const { store } = window.__rost
  const s = store.getState()
  if (s.db.goals.some((g) => g.id === G.trip)) return
  const ro = lang === 'ro'
  const pad = (n) => String(n).padStart(2, '0')
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const at = (offset) => {
    const d = new Date()
    d.setHours(12, 0, 0, 0)
    d.setDate(d.getDate() + offset)
    return d
  }
  const day = (offset) => iso(at(offset))

  // Start the budget period 19 days ago, so that it is more than half over
  // and a goal with nothing set aside this period shows as behind.
  s.setSettings({ monthStartDay: Math.min(28, at(-19).getDate()) })

  const account = s.db.accounts[0]?.id
  const tx = (type, offset, amount, categoryId, note) =>
    account && s.add('transactions', { type, amount, currency: 'RON', date: day(offset), categoryId, accountId: account, note })

  // Income and spending over the last 85 days.
  for (const off of [-80, -50, -19]) tx('income', off, 780000, 'cat_salary', ro ? 'Salariu' : 'Salary')
  for (const off of [-78, -48, -17]) tx('expense', off, 220000, 'cat_home', ro ? 'Chirie' : 'Rent')
  for (const off of [-70, -40, -10]) tx('expense', off, 45000, 'cat_utilities', ro ? 'Curent și gaz' : 'Power and gas')
  for (let i = 1; i <= 85; i++) {
    if (i % 3 === 0) tx('expense', -i, 9000 + ((i * 137) % 6000), 'cat_groceries', 'Lidl')
    if (i % 5 === 0) tx('expense', -i, 3500, 'cat_transport', ro ? 'Metrou' : 'Metro')
    if (i % 7 === 0) tx('expense', -i, 12000, 'cat_restaurants', ro ? 'Prânz în oraș' : 'Lunch out')
    if (i % 9 === 0) tx('expense', -i, 25000, 'cat_shopping', ro ? 'Haine' : 'Clothes')
    if (i % 11 === 0) tx('expense', -i, 8000, 'cat_fun', ro ? 'Cinema' : 'Cinema')
  }

  const goal = (id, row) => s.add('goals', { id, ...row })
  const put = (goalId, offset, amount, note) => s.add('contributions', { goalId, amount, date: day(offset), note })

  // On track: this period's share is already set aside.
  goal(G.trip, {
    name: ro ? 'Vacanță în Grecia' : 'Holiday in Greece',
    target: 900000,
    currency: 'RON',
    deadline: day(170),
    icon: 'plane',
    color: 1,
    link: { kind: 'trip', id: 'demo_trip_greece' },
    note: ro ? 'Halkidiki, 8 nopți. Zbor din Otopeni, cazare cu mic dejun.' : 'Halkidiki, 8 nights. Flight from Bucharest, breakfast included.',
  })
  put(G.trip, -75, 150000)
  put(G.trip, -45, 120000, ro ? 'Primă de proiect' : 'Project bonus')
  put(G.trip, -12, 110000)
  s.add('trips', {
    id: 'demo_trip_greece',
    name: ro ? 'Grecia, Halkidiki' : 'Greece, Halkidiki',
    destination: 'Halkidiki',
    start: day(175),
    end: day(183),
    budget: 900000,
    currency: 'RON',
    items: [],
    packing: [],
    goalId: G.trip,
  })

  // Behind: a deadline in three months and nothing set aside this period.
  goal(G.laptop, { name: ro ? 'Laptop nou' : 'New laptop', target: 140000, currency: 'EUR', deadline: day(95), icon: 'laptop', color: 7 })
  put(G.laptop, -80, 30000)
  put(G.laptop, -50, 25000)

  // Reached.
  goal(G.gifts, { name: ro ? 'Cadouri de Crăciun' : 'Christmas gifts', target: 150000, currency: 'RON', deadline: day(9), icon: 'gift', color: 5 })
  put(G.gifts, -70, 50000)
  put(G.gifts, -40, 50000)
  put(G.gifts, -8, 50000)

  // No deadline, with a withdrawal in its history.
  goal(G.emergency, { name: ro ? 'Fond de urgență' : 'Emergency fund', target: 2000000, currency: 'RON', icon: 'piggy', color: 3 })
  put(G.emergency, -85, 300000)
  put(G.emergency, -55, 250000)
  put(G.emergency, -30, -100000, ro ? 'Reparație centrală' : 'Boiler repair')
  put(G.emergency, -25, 250000)
  put(G.emergency, -5, 200000)

  // Linked to a wish.
  goal(G.headphones, {
    name: ro ? 'Căști Sony WH-1000XM5' : 'Sony WH-1000XM5 headphones',
    target: 160000,
    currency: 'RON',
    deadline: day(40),
    icon: 'gift',
    color: 2,
    link: { kind: 'wish', id: W.headphones },
  })
  put(G.headphones, -35, 20000)
  put(G.headphones, -10, 70000)

  // Closed: the money was spent.
  goal(G.phone, {
    name: ro ? 'Telefon' : 'Phone',
    target: 350000,
    currency: 'RON',
    deadline: day(-20),
    icon: 'phone',
    color: 4,
    closedAt: at(-20).getTime(),
  })
  put(G.phone, -88, 120000)
  put(G.phone, -60, 120000)
  put(G.phone, -30, 110000)

  const wish = (id, row) => s.add('wishes', { id, ...row })
  wish(W.headphones, {
    name: ro ? 'Căști Sony WH-1000XM5' : 'Sony WH-1000XM5 headphones',
    price: 160000,
    currency: 'RON',
    priority: 1,
    targetDate: day(40),
    url: 'https://www.emag.ro/casti-sony-wh-1000xm5',
    goalId: G.headphones,
  })
  wish(W.watch, {
    name: ro ? 'Ceas Garmin Forerunner 265' : 'Garmin Forerunner 265 watch',
    price: 190000,
    currency: 'RON',
    priority: 1,
    targetDate: day(14),
    url: 'https://www.garmin.com/ro-RO/p/886785',
    note: ro ? 'Varianta de 46 mm, negru.' : 'The 46 mm one, in black.',
  })
  wish(W.bike, { name: ro ? 'Bicicletă de oraș' : 'City bike', price: 320000, currency: 'RON', priority: 2, targetDate: day(120) })
  wish(W.robot, { name: ro ? 'Aspirator robot' : 'Robot vacuum', price: 180000, currency: 'RON', priority: 2 })
  wish(W.backpack, { name: ro ? 'Rucsac de munte Osprey' : 'Osprey hiking backpack', price: 11000, currency: 'EUR', priority: 3 })
  wish(W.keyboard, {
    name: ro ? 'Tastatură mecanică' : 'Mechanical keyboard',
    price: 45000,
    currency: 'RON',
    priority: 2,
    boughtAt: at(-12).getTime(),
  })
}

export async function setup(page, { lang }) {
  await page.evaluate(seedGoals, { lang, G, W })
  // shot.mjs closes sheets between scenes with a synchronous
  // `while (document.querySelector('[role=dialog]')) nav.closeSheet()`, which
  // never ends because React cannot remove the sheet inside the loop. Make the
  // no-argument close also unmark the sheets that are on their way out.
  await page.evaluate(() => {
    const { nav } = window.__rost
    if (nav.__goalsPatched) return
    const close = nav.closeSheet
    nav.closeSheet = (key) => {
      if (key) return close(key)
      for (let i = 0; i < 6; i++) close()
      document.querySelectorAll('[role=dialog]').forEach((el) => el.removeAttribute('role'))
    }
    nav.__goalsPatched = true
  })
}

const push = (name, params) => (page) => page.evaluate(([n, p]) => window.__rost.nav.push(n, p), [name, params])
const sheet = (name, props) => (page) => page.evaluate(([n, p]) => window.__rost.nav.openSheet(n, p), [name, props])
const settle = (page) => page.waitForTimeout(500)

/** Scrolls the topmost sheet or pushed screen to its end. */
const toBottom = (page) =>
  page.evaluate(() => {
    const all = document.querySelectorAll('[role=dialog] .scroll-y')
    const el = all.length ? all[all.length - 1] : [...document.querySelectorAll('.scroll-y')].pop()
    if (el) el.scrollTop = el.scrollHeight
  })

const then =
  (first, ...rest) =>
  async (page) => {
    await first(page)
    for (const step of rest) {
      await settle(page)
      await step(page)
    }
  }

const typeAmount = (text) => (page) => page.locator('[role=dialog] input[aria-label=amount]').last().fill(text)

export const scenes = {
  // The two blocks of the Plans tab, on a development-only page.
  sections: push('goals.preview'),
  sectionsBottom: then(push('goals.preview'), toBottom),
  goals: push('goals'),
  goalsBottom: then(push('goals'), toBottom),
  goal: push('goal', { id: G.trip }),
  goalBottom: then(push('goal', { id: G.trip }), toBottom),
  goalBehind: push('goal', { id: G.laptop }),
  goalReached: push('goal', { id: G.gifts }),
  goalNoDeadline: push('goal', { id: G.emergency }),
  goalNoDeadlineBottom: then(push('goal', { id: G.emergency }), toBottom),
  goalLinkedWish: then(push('goal', { id: G.headphones }), toBottom),
  goalClosed: push('goal', { id: G.phone }),
  goalNew: sheet('goal'),
  goalNewInvalid: then(sheet('goal'), (page) => page.locator('[role=dialog] button', { hasText: /^(Salvează|Save)$/ }).click()),
  goalEdit: sheet('goal', { id: G.trip }),
  goalEditBottom: then(sheet('goal', { id: G.trip }), toBottom),
  contribute: then(sheet('contribute', { goalId: G.laptop }), typeAmount('200')),
  contributeEmpty: sheet('contribute', { goalId: G.trip }),
  withdraw: then(sheet('contribute', { goalId: G.emergency, withdraw: true }), typeAmount('500')),
  withdrawTooMuch: then(sheet('contribute', { goalId: G.laptop, withdraw: true }), typeAmount('900')),
  spend: sheet('goals.spend', { goalId: G.gifts }),
  spendBottom: then(sheet('goals.spend', { goalId: G.gifts }), toBottom),
  wishlist: push('wishlist'),
  wishlistBought: then(push('wishlist'), (page) => page.getByRole('tab').nth(1).click()),
  wishNew: sheet('wish'),
  wishEdit: sheet('wish', { id: W.watch }),
  wishEditBottom: then(sheet('wish', { id: W.watch }), toBottom),
  wishWithGoalBottom: then(sheet('wish', { id: W.headphones }), toBottom),
  wishBoughtBottom: then(sheet('wish', { id: W.keyboard }), toBottom),
  buyWish: sheet('buyWish', { id: W.headphones }),
  buyWishBottom: then(sheet('buyWish', { id: W.watch }), toBottom),
  // Keep last: it empties the goals and the wishlist to show the empty states.
  sectionsEmpty: async (page) => {
    await page.evaluate(() => {
      const { store, nav } = window.__rost
      store.setState((s) => ({ db: { ...s.db, goals: [], contributions: [], wishes: [] } }))
      nav.push('goals.preview')
    })
  },
}
