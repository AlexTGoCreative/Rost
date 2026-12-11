// Scenes for the money area. Run with:
//   node scripts/shot.mjs --scenes scripts/scenes.money.mjs --out screenshots/money [--light] [--en]

/** Adds the demo data the money screens need. Safe to run twice. */
export async function setup(page, { lang } = { lang: 'ro' }) {
  await page.evaluate((lang) => {
    const { store, actions } = window.__rost
    const s = store.getState()
    // Idempotent: the marker category is added last.
    if (s.db.categories.some((c) => c.id === 'cat_demo_pets')) return
    const ro = lang === 'ro'

    const pad = (n) => String(n).padStart(2, '0')
    const day = (offset) => {
      const d = new Date()
      d.setDate(d.getDate() + offset)
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    }

    // The shared seed (scenes.mjs) already gives a card, cash, a euro account, about two
    // dozen transactions and four recurring items. This adds what the money screens need
    // on top of that: more accounts, euro and transfer entries, budgets, a trip, a car.
    const open = s.db.accounts
    const card = open.find((a) => a.type === 'card' && a.currency === 'RON') ?? s.add('accounts', { name: 'Card', type: 'card', currency: 'RON', initialBalance: 640000 })
    const cash = open.find((a) => a.type === 'cash') ?? s.add('accounts', { name: ro ? 'Numerar' : 'Cash', type: 'cash', currency: 'RON', initialBalance: 35000 })
    const revolut = open.find((a) => a.currency === 'EUR') ?? s.add('accounts', { name: 'Revolut', type: 'card', currency: 'EUR', initialBalance: 42000 })
    const savings = s.add('accounts', { name: ro ? 'Economii' : 'Savings', type: 'savings', currency: 'RON', initialBalance: 1250000 })
    s.add('accounts', { name: ro ? 'Card vechi' : 'Old card', type: 'card', currency: 'RON', initialBalance: 0, archived: true })
    if (!s.settings.defaultAccountId) s.setSettings({ defaultAccountId: card.id })
    s.setSettings({ monthlyBudget: 750000 })

    const base = s.db.transactions.length > 0
    // [days ago, amount, category, note, account, currency]
    const expenses = [
      [0, 8450, 'groceries', 'Lidl', card],
      [1, 6500, 'transport', 'Bolt', card],
      [2, 14800, 'restaurants', ro ? 'Cină cu Ioana' : 'Dinner with Ioana', card],
      [4, 3500, 'transport', ro ? 'Abonament metrou' : 'Metro pass', card],
      [6, 8000, 'fun', ro ? 'Bilete concert' : 'Concert tickets', card],
      [14, 31500, 'shopping', ro ? 'Căști' : 'Headphones', card],
      [16, 13300, 'groceries', 'Lidl', card],
      [22, 19900, 'groceries', 'Kaufland', card],
      [26, 4500, 'restaurants', ro ? 'Covrigi și cafea' : 'Pretzels and coffee', cash],
      [48, 5200, 'fun', 'Bowling', card],
      // a few in euro
      [3, 4500, 'travel', ro ? 'Bilet tren Viena' : 'Train ticket Vienna', revolut, 'EUR'],
      [15, 8900, 'travel', ro ? 'Hotel Budapesta' : 'Hotel Budapest', revolut, 'EUR'],
      [33, 1299, 'subscriptions', 'iCloud', revolut, 'EUR'],
    ]
    if (!base) {
      // Without the shared seed, fill in the everyday entries too.
      expenses.push(
        [0, 2300, 'restaurants', ro ? 'Cafea' : 'Coffee', cash],
        [1, 21990, 'groceries', 'Kaufland', card],
        [3, 25000, 'car', ro ? 'Benzină' : 'Fuel', card],
        [5, 18900, 'shopping', ro ? 'Tricou și șosete' : 'T-shirt and socks', card],
        [7, 12050, 'groceries', 'Mega Image', card],
        [8, 9000, 'health', ro ? 'Farmacie' : 'Pharmacy', cash],
        [9, 21000, 'utilities', ro ? 'Curent' : 'Electricity', card],
        [10, 180000, 'home', ro ? 'Chirie' : 'Rent', card],
        [12, 2900, 'care', ro ? 'Tuns' : 'Haircut', cash],
        [20, 6000, 'gifts', ro ? 'Cadou Andrei' : 'Gift for Andrei', cash],
        [29, 11200, 'groceries', 'Mega Image', card],
        [31, 23000, 'car', ro ? 'Benzină' : 'Fuel', card],
        [34, 7400, 'transport', 'Bolt', card],
        [37, 15600, 'groceries', 'Lidl', card],
        [40, 180000, 'home', ro ? 'Chirie' : 'Rent', card],
        [44, 20500, 'groceries', 'Carrefour', card],
        [55, 12800, 'restaurants', 'Pizza', card],
      )
    }
    for (const [ago, amount, cat, note, account, currency] of expenses) {
      actions.addTransaction({
        type: 'expense',
        amount,
        currency: currency ?? 'RON',
        date: day(-ago),
        categoryId: `cat_${cat}`,
        accountId: account.id,
        note,
      })
    }
    const incomes = [[19, 45000, 'extra', ro ? 'Proiect freelance' : 'Freelance project', card]]
    if (!base) {
      incomes.push([9, 850000, 'salary', ro ? 'Salariu' : 'Salary', card], [40, 850000, 'salary', ro ? 'Salariu' : 'Salary', card])
    }
    for (const [ago, amount, cat, note, account] of incomes) {
      actions.addTransaction({ type: 'income', amount, currency: 'RON', date: day(-ago), categoryId: `cat_${cat}`, accountId: account.id, note })
    }
    actions.addTransaction({ type: 'transfer', amount: 100000, currency: 'RON', date: day(-2), accountId: card.id, toAccountId: savings.id })
    actions.addTransaction({ type: 'transfer', amount: 30000, currency: 'RON', date: day(-21), accountId: card.id, toAccountId: cash.id, note: ro ? 'Retragere' : 'Withdrawal' })

    // budgets on five categories: comfortable, close to the limit, and over it
    const budgets = { cat_groceries: 120000, cat_restaurants: 40000, cat_transport: 15000, cat_fun: 15000, cat_shopping: 60000 }
    for (const [id, budget] of Object.entries(budgets)) s.update('categories', id, { budget })

    // five active recurring items, one of them overdue, and a paused one
    const rec = [[ro ? 'Asigurare locuință' : 'Home insurance', 'expense', 42000, 'RON', 'home', 'yearly', 24, 7]]
    if (!base) {
      rec.push(
        ['Spotify', 'expense', 2699, 'RON', 'subscriptions', 'monthly', -1, undefined],
        ['Digi', 'expense', 6500, 'RON', 'utilities', 'monthly', 2, 0],
        [ro ? 'Chirie' : 'Rent', 'expense', 180000, 'RON', 'home', 'monthly', 4, 1],
        [ro ? 'Salariu' : 'Salary', 'income', 850000, 'RON', 'salary', 'monthly', 16, undefined],
      )
    }
    for (const [title, type, amount, currency, cat, frequency, inDays, remindDays] of rec) {
      s.add('recurring', { title, type, amount, currency, categoryId: `cat_${cat}`, frequency, nextDate: day(inDays), remindDays })
    }
    s.add('recurring', { title: ro ? 'Sală' : 'Gym', type: 'expense', amount: 15000, currency: 'RON', categoryId: 'cat_health', frequency: 'monthly', nextDate: day(12), paused: true })

    // things from other areas that the money screens react to
    if (!s.db.trips.some((tr) => tr.start <= day(0) && tr.end >= day(0))) {
      s.add('trips', {
        name: ro ? 'Weekend la Viena' : 'Weekend in Vienna',
        destination: ro ? 'Viena' : 'Vienna',
        start: day(-1),
        end: day(2),
        budget: 250000,
        currency: 'RON',
        items: [],
        packing: [],
      })
    }
    if (s.db.vehicles.length === 0) s.add('vehicles', { name: 'Dacia Duster', fuel: 'petrol' })

    s.add('categories', { name: ro ? 'Fumat' : 'Smoking', kind: 'expense', icon: 'tag', color: 8, order: 41, archived: true })
    s.add('categories', { id: 'cat_demo_pets', name: ro ? 'Animale' : 'Pets', kind: 'expense', icon: 'dog', color: 4, order: 40 })
  }, lang)
}

const tab = (name) => (page) => page.evaluate((t) => window.__rost.nav.setTab(t), name)
const push = (name, params) => async (page) => {
  await tab('money')(page)
  await page.evaluate(([n, p]) => window.__rost.nav.push(n, p), [name, params])
}
const sheet = (name, props) => async (page) => {
  await tab('money')(page)
  await page.evaluate(([n, p]) => window.__rost.nav.openSheet(n, p), [name, props])
}
/** Opens a sheet for the first row that matches, so edit forms have real content. */
const editSheet = (name, collection, pick) => async (page) => {
  await tab('money')(page)
  await page.evaluate(
    ([n, c, p]) => {
      const { store, nav } = window.__rost
      const rows = store.getState().db[c]
      const row = rows.find((r) => Object.entries(p).every(([k, v]) => r[k] === v)) ?? rows[0]
      nav.openSheet(n, { id: row.id })
    },
    [name, collection, pick],
  )
}
const scrolled = (scene, y) => async (page) => {
  await scene(page)
  await page.waitForTimeout(500)
  await page.evaluate((top) => {
    const all = [...document.querySelectorAll('.scroll-y')].filter((el) => !el.closest('[inert]'))
    const el = all[all.length - 1]
    if (el) el.scrollTop = top
  }, y)
}

/** Runs a scene, then acts on the page: checks that need a tap or typing. */
const then = (scene, act) => async (page) => {
  await scene(page)
  await page.waitForTimeout(500)
  await act(page)
}
const dialog = (page) => page.locator('[role=dialog]').last()

export const scenes = {
  money: tab('money'),
  'money-2': scrolled(tab('money'), 560),
  'money-3': scrolled(tab('money'), 1300),
  transactions: push('transactions'),
  'transactions-filter': push('transactions', { type: 'expense', categoryId: 'cat_groceries' }),
  'tx-new': sheet('tx', { preset: { type: 'expense' } }),
  'tx-new-2': scrolled(sheet('tx', { preset: { type: 'expense' } }), 600),
  'tx-transfer': sheet('tx', { preset: { type: 'transfer' } }),
  'tx-edit': editSheet('tx', 'transactions', { categoryId: 'cat_car' }),
  'tx-edit-2': scrolled(editSheet('tx', 'transactions', { categoryId: 'cat_car' }), 700),
  budget: push('budget'),
  'budget-2': scrolled(push('budget'), 620),
  'category-budget': sheet('money.categoryBudget', { id: 'cat_groceries' }),
  bills: push('bills'),
  'bills-2': scrolled(push('bills'), 500),
  'recurring-new': sheet('recurring'),
  'recurring-new-2': scrolled(sheet('recurring'), 700),
  'recurring-edit': editSheet('recurring', 'recurring', { frequency: 'yearly' }),
  'recurring-edit-2': scrolled(editSheet('recurring', 'recurring', { frequency: 'yearly' }), 900),
  accounts: push('accounts'),
  'account-new': sheet('account'),
  'account-edit': editSheet('account', 'accounts', { type: 'card' }),
  categories: push('categories'),
  'categories-2': scrolled(push('categories'), 900),
  'category-new': sheet('category', { kind: 'expense' }),
  'category-edit': editSheet('category', 'categories', { id: 'cat_groceries' }),
  // interactions
  'x-period-prev': then(tab('money'), (page) => page.locator('button[aria-label]').filter({ has: page.locator('svg.lucide-chevron-left') }).first().click()),
  'x-paid-toast': then(scrolled(tab('money'), 420), (page) => page.getByRole('button', { name: /^(Plătit|Paid)$/ }).first().click()),
  'x-tx-errors': then(sheet('tx', { preset: { type: 'transfer' } }), (page) => dialog(page).getByRole('button', { name: /^(Salvează|Save)$/ }).click()),
  'x-tx-suggest': then(sheet('tx', { preset: { type: 'expense' } }), async (page) => {
    await dialog(page).locator('input[type=text]').nth(1).fill('lidl')
  }),
  'x-tx-saved': then(sheet('tx', { preset: { type: 'expense' } }), async (page) => {
    await dialog(page).locator('input[inputmode=decimal]').fill('12,50')
    await dialog(page).locator('input[type=text]').nth(1).fill('Covrigi')
    await dialog(page).getByRole('button', { name: /^(Salvează|Save)$/ }).click()
    await page.waitForTimeout(600)
    await scrolled(async () => {}, 1050)(page)
  }),
  'x-recurring-preset': then(sheet('recurring'), (page) => dialog(page).getByRole('button', { name: /^(Curent|Electricity)$/ }).click()),
  'x-recurring-errors': then(sheet('recurring'), (page) => dialog(page).getByRole('button', { name: /^(Salvează|Save)$/ }).click()),
  'x-search': then(push('transactions'), (page) => page.locator('input[inputmode=search]').fill('lidl')),
  'x-search-none': then(push('transactions'), (page) => page.locator('input[inputmode=search]').fill('zzz')),
  'x-categories-income': then(push('categories'), (page) => page.getByRole('tab', { name: /^(Venituri|Income)$/ }).click()),
}
