// Renders the app icon and splash images from SVG, using the installed Chrome.
//   node scripts/icons.mjs
// Outputs: assets/*.png (source images for the iOS project, used by
// @capacitor/assets on the build machine) and public/*.png (web app icons).
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'

// A progress ring closing into a check mark: things getting in order.
const mark = (stroke) => `
  <g fill="none" stroke="${stroke}" stroke-linecap="round" stroke-linejoin="round">
    <path d="M 716 512 A 204 204 0 1 1 614 335" stroke-width="64" opacity="0.55"/>
    <path d="M 410 520 L 490 600 L 730 348" stroke-width="72"/>
  </g>`

const icon = (bleed = 0) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3B82F6"/>
      <stop offset="1" stop-color="#1D3FBF"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#g)"/>
  <g transform="translate(512 512) scale(${1.38 * (1 - bleed)}) translate(-530 -490)">${mark('#ffffff')}</g>
</svg>`

const splash = (bg) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2732 2732" width="2732" height="2732">
  <rect width="2732" height="2732" fill="${bg}"/>
  <g transform="translate(1366 1366) scale(0.42) translate(-512 -512)">
    <rect width="1024" height="1024" rx="230" fill="#2563EB"/>
    ${mark('#ffffff')}
  </g>
</svg>`

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" rx="230" fill="#2563EB"/>${mark('#ffffff')}
</svg>`

const jobs = [
  ['assets/icon-only.png', icon(), 1024],
  ['assets/icon-foreground.png', icon(0.3), 1024],
  ['assets/icon-background.png', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><rect width="1024" height="1024" fill="#2563EB"/></svg>', 1024],
  ['assets/splash.png', splash('#F3F5F9'), 2732],
  ['assets/splash-dark.png', splash('#090C14'), 2732],
  ['public/pwa-512.png', icon(), 512],
  ['public/pwa-192.png', icon(), 192],
  ['public/pwa-512-maskable.png', icon(0.2), 512],
  ['public/apple-touch-icon.png', icon(), 180],
]

mkdirSync('assets', { recursive: true })
mkdirSync('public', { recursive: true })
writeFileSync('public/favicon.svg', favicon)

const browser = await chromium.launch({ channel: 'chrome', headless: true })
for (const [file, svg, size] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
  const scaled = svg.replace(/width="\d+" height="\d+"/, `width="${size}" height="${size}"`)
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${scaled}`)
  await page.screenshot({ path: file, omitBackground: false, clip: { x: 0, y: 0, width: size, height: size } })
  await page.close()
  console.log(file)
}
await browser.close()
