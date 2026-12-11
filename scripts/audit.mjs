// Touch-target and overflow audit. For each scene, lists controls whose hit
// area is under 44 points and elements that spill past the screen edge.
//   node scripts/audit.mjs [scene ...] [--scenes=scripts/scenes.x.mjs] [--light] [--en]
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const args = process.argv.slice(2)
const flag = (n) => args.includes(`--${n}`)
const opt = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d
const wanted = args.filter((a) => !a.startsWith('--'))
const base = await import(pathToFileURL(resolve('scripts/scenes.mjs')).href)
const mod = await import(pathToFileURL(resolve(opt('scenes', 'scripts/scenes.mjs'))).href)
const theme = flag('light') ? 'light' : 'dark'
const lang = flag('en') ? 'en' : 'ro'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await (await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true })).newPage()
await page.goto('http://localhost:5199')
await page.waitForFunction(() => window.__rost?.store.getState().ready)
await page.evaluate(base.seed, { theme, lang })
if (mod.setup) await mod.setup(page, { theme, lang })
await page.waitForTimeout(400)

let total = 0
for (const name of wanted.length ? wanted : Object.keys(mod.scenes)) {
  const scene = mod.scenes[name]
  if (!scene) continue
  await page.evaluate(() => window.__rost.nav.reset())
  await page.waitForTimeout(300)
  await scene(page)
  await page.waitForTimeout(600)
  const found = await page.evaluate(() => {
    const out = []
    const px = (v) => (v === 'auto' ? 0 : parseFloat(v) || 0)
    const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)
    for (const el of document.querySelectorAll('button, a[href], [role="button"], input, select, textarea')) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.pointerEvents === 'none' || el.type === 'file') continue
      // A control may extend its hit area with an absolutely placed pseudo-element.
      let w = r.width
      let h = r.height
      for (const pseudo of ['::before', '::after']) {
        const p = getComputedStyle(el, pseudo)
        if (p.content === 'none' || p.position !== 'absolute') continue
        w = Math.max(w, r.width - px(p.left) - px(p.right))
        h = Math.max(h, r.height - px(p.top) - px(p.bottom))
      }
      if (w < 43.5 || h < 43.5) out.push(`small ${Math.round(w)}x${Math.round(h)}  ${el.tagName.toLowerCase()}  "${label(el)}"`)
    }
    for (const el of document.querySelectorAll('#root *')) {
      const r = el.getBoundingClientRect()
      if (!r.width || r.right <= innerWidth + 1) continue
      // Sideways scrollers are meant to run past the edge.
      if (el.closest('.scroll-x')) continue
      out.push(`overflow +${Math.round(r.right - innerWidth)}px  ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)}`)
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`page scrolls sideways (${document.documentElement.scrollWidth})`)
    return [...new Set(out)]
  })
  total += found.length
  console.log(`${found.length ? '!!' : 'ok'} ${name}${found.length ? '\n   ' + found.join('\n   ') : ''}`)
}
await browser.close()
console.log(total ? `\n${total} to look at` : '\nclean')
