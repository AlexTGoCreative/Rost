// Takes screenshots of the running dev server at iPhone size, using the
// Chrome that is already installed. For checking layouts by eye.
//
//   npm run dev -- --port 5199        (in another terminal)
//   node scripts/shot.mjs [scene ...] [--light] [--en] [--out dir] [--scenes scripts/scenes.x.mjs]
//
// Scenes are defined in scripts/scenes.mjs. With no scene, all are taken.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { seed } from './scenes.mjs'

const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const opt = (name, def) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : def)
const out = opt('out', 'screenshots')
const url = opt('url', 'http://localhost:5199')
const scenesFile = opt('scenes', 'scripts/scenes.mjs')
const mod = await import(pathToFileURL(resolve(scenesFile)).href)
const scenes = mod.scenes
const valued = ['--out', '--url', '--scenes']
const wanted = args.filter((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]))
const theme = flag('light') ? 'light' : 'dark'
const lang = flag('en') ? 'en' : 'ro'

mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({
  viewport: { width: 393, height: 852 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  colorScheme: theme,
  locale: lang === 'ro' ? 'ro-RO' : 'en-GB',
  timezoneId: 'Europe/Bucharest',
})
const page = await context.newPage()
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`)
})
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`))

await page.goto(url)
await page.waitForFunction(() => window.__rost?.store.getState().ready)
if (!flag('fresh')) await page.evaluate(seed, { theme, lang })
// A scenes file may export setup(page) to add its own demo data.
if (!flag('fresh') && mod.setup) await mod.setup(page, { theme, lang })
await page.waitForTimeout(400)

const list = wanted.length ? wanted : Object.keys(scenes)
for (const name of list) {
  const scene = scenes[name]
  if (!scene) {
    console.error(`unknown scene: ${name}`)
    continue
  }
  await page.evaluate(() => window.__rost.nav.reset())
  await page.waitForTimeout(350)
  await scene(page)
  await page.waitForTimeout(650)
  const file = join(out, `${name}-${theme}-${lang}.png`)
  await page.screenshot({ path: file })
  console.log(file)
}
if (errors.length) console.log('\nconsole:\n' + [...new Set(errors)].join('\n'))
await browser.close()
