// Scenes for the Notes tab (tasks, notes, the editor, the task sheet).
//   node scripts/shot.mjs --scenes scripts/scenes.notes.mjs --out screenshots/notes [--light] [--en]

let LANG = 'ro'
const L = (ro, en) => (LANG === 'ro' ? ro : en)

/** Adds demo tasks and notes on top of the base seed. Does nothing when they are already there. */
export async function setup(page, { lang } = {}) {
  LANG = lang ?? 'ro'
  await page.evaluate(() => {
    const { store, actions } = window.__rost
    const s = store.getState()
    if (s.db.notes.some((x) => x.title === 'Cumpărături')) return

    const pad = (n) => String(n).padStart(2, '0')
    const day = (offset) => {
      const d = new Date()
      d.setDate(d.getDate() + offset)
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    }
    const ago = (days, hours = 0) => Date.now() - days * 86_400_000 - hours * 3_600_000
    let n = 0
    const item = (text, done = false) => ({ id: `demo-item-${++n}`, text, done })

    const tasks = [
      // overdue
      { title: 'Plătește impozitul pe mașină', due: day(-3), priority: 1 },
      { title: 'Trimite contractul semnat la administrație', due: day(-1), time: '17:00', remind: true },
      // today
      { title: 'Trimite oferta către client', due: day(0), time: '14:00', remind: true, priority: 2 },
      { title: 'Udă plantele', due: day(0), repeat: 'weekly' },
      { title: 'Ia coletul de la easybox', due: day(0) },
      // next 7 days
      { title: 'Programare la dentist', due: day(2), time: '15:30', remind: true, note: 'Dr. Popescu, cabinetul de pe Dorobanți.' },
      { title: 'Cumpără cadou pentru Ioana', due: day(4), priority: 2 },
      { title: 'Schimbă anvelopele de iarnă', due: day(6) },
      // later
      { title: 'Plătește asigurarea locuinței', due: day(20), repeat: 'yearly', remind: true },
      { title: 'Rezervă cazarea pentru schi', due: day(35), priority: 3 },
      // no date
      { title: 'Organizează pozele din vacanță' },
      { title: 'Citește „Sapiens”', priority: 1 },
    ]
    tasks.forEach((t, i) => s.add('tasks', { done: false, ...t, createdAt: ago(10, -i) }))

    // completed
    for (const title of ['Plătește întreținerea', 'Du hainele la curățătorie', 'Trimite declarația unică']) {
      const t = s.add('tasks', { title, done: false, due: day(-2) })
      actions.toggleTask(t.id)
    }

    s.add('notes', {
      kind: 'note',
      title: 'Idei pentru vacanța de vară',
      body: 'Grecia, insula Thassos: două săptămâni în iulie.\nDe verificat feribotul din Keramoti și cazările din Limenaria.\nBuget orientativ: 6.000 lei cu tot cu drum.\nDe luat: umbrelă, saltea, mască de snorkeling.',
      items: [],
      pinned: true,
      color: 1,
      updatedAt: ago(0, 2),
    })
    s.add('notes', {
      kind: 'list',
      title: 'Cumpărături',
      body: '',
      items: [
        item('Lapte'),
        item('Pâine cu maia', true),
        item('Ouă'),
        item('Roșii și castraveți'),
        item('Cafea boabe', true),
        item('Detergent de vase'),
        item('Brânză telemea', true),
        item('Hârtie de copt'),
      ],
      color: 3,
      updatedAt: ago(0, 5),
    })
    s.add('notes', {
      kind: 'note',
      title: 'Rețetă de zacuscă',
      body: '3 kg vinete, 2 kg ardei capia, 1 kg ceapă, 1 l bulion, 500 ml ulei.\nVinetele și ardeii se coc pe plită, apoi se toacă mărunt.\nCeapa se călește în ulei până devine sticloasă.\nSe fierbe totul la foc mic cam două ore.',
      items: [],
      updatedAt: ago(1),
    })
    s.add('notes', {
      kind: 'list',
      title: 'Bagaj pentru munte',
      body: '',
      items: [item('Bocanci', true), item('Geacă de ploaie', true), item('Frontală'), item('Termos'), item('Trusă de prim ajutor'), item('Baterie externă')],
      updatedAt: ago(3),
    })
    s.add('notes', {
      kind: 'note',
      title: '',
      body: 'De întrebat la service\nZgomotul de la roata din față când frânez. Cât costă plăcuțele și când pot lăsa mașina.',
      items: [],
      color: 2,
      updatedAt: ago(6),
    })
    s.add('notes', {
      kind: 'note',
      title: 'Cărți de citit',
      body: 'Sapiens, Yuval Noah Harari\nMaitreyi, Mircea Eliade\nAtomic Habits, James Clear',
      items: [],
      updatedAt: ago(12),
    })
  })
}

const go = (tab) => (page) => page.evaluate((t) => window.__rost.nav.setTab(t), tab)
const segment = (ro, en) => (page) => page.getByRole('tab', { name: L(ro, en), exact: true }).click()

/** The id of a demo row, looked up by its title. */
const idOf = (page, collection, title) =>
  page.evaluate(([c, t]) => window.__rost.store.getState().db[c].find((r) => r.title === t)?.id, [collection, title])

const toTop = (page) => page.evaluate(() => document.querySelector('.scroll-y')?.scrollTo(0, 0))
const tasks = async (page) => {
  await go('notes')(page)
  await segment('Sarcini', 'Tasks')(page)
  await toTop(page)
}
const notes = async (page) => {
  await go('notes')(page)
  await segment('Notițe', 'Notes')(page)
  await toTop(page)
}
const openNote = (title) => async (page) => {
  await notes(page)
  const id = await idOf(page, 'notes', title)
  await page.evaluate((i) => window.__rost.nav.push('note', { id: i }), id)
}

const addField = (page) => page.getByPlaceholder(L('Adaugă o sarcină…', 'Add a task…'))

export const scenes = {
  tasks,
  'tasks-typing': async (page) => {
    await tasks(page)
    await addField(page).fill(L('sună la bancă mâine la 10', 'call the bank tomorrow at 10'))
  },
  'task-new': async (page) => {
    await tasks(page)
    await addField(page).fill('')
    await page.evaluate(() => window.__rost.nav.openSheet('task', {}))
  },
  'task-edit': async (page) => {
    await tasks(page)
    const id = await idOf(page, 'tasks', 'Programare la dentist')
    await page.evaluate((i) => window.__rost.nav.openSheet('task', { id: i }), id)
  },
  'tasks-done': async (page) => {
    await tasks(page)
    await page.getByRole('button', { name: L('Finalizate', 'Completed') }).click()
    await page.waitForTimeout(200)
    await page.evaluate(() => document.querySelector('.scroll-y')?.scrollTo(0, 99999))
  },
  notes,
  note: openNote('Idei pentru vacanța de vară'),
  list: openNote('Cumpărături'),
  'note-color': async (page) => {
    await openNote('Idei pentru vacanța de vară')(page)
    await page.waitForTimeout(400)
    const id = await idOf(page, 'notes', 'Idei pentru vacanța de vară')
    await page.evaluate((i) => window.__rost.nav.openSheet('notes.color', { id: i }), id)
  },
  'notes-search': async (page) => {
    await notes(page)
    await page.getByPlaceholder(L('Caută în notițe', 'Search notes')).fill('bocanci')
  },
}
