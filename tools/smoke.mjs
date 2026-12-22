// Headless-Chrome smoke test: loads a URL, collects console errors, optional actions, saves a screenshot.
// Usage: node tools/smoke.mjs <url> <out.png> [waitMs] [--click=selector]... [--keys=KeyW,KeyD] [--hold=ms]
import { createRequire } from 'node:module'
const require = createRequire('/opt/npm-tools/node_modules/')
const { chromium } = require('playwright')

const [url, out, waitArg] = process.argv.slice(2)
const flags = process.argv.slice(5)
const waitMs = Number(waitArg || 2500)
const clicks = flags.filter((f) => f.startsWith('--click=')).map((f) => f.slice(8))
const keys = (flags.find((f) => f.startsWith('--keys=')) || '').slice(7).split(',').filter(Boolean)
const hold = Number((flags.find((f) => f.startsWith('--hold=')) || '--hold=1500').slice(7))
const mobile = flags.includes('--mobile')

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
})
const ctx = await browser.newContext(
  mobile
    ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }
    : { viewport: { width: 1280, height: 720 } }
)
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) errors.push(`[${m.type()}] ${m.text()}`.slice(0, 400))
})
page.on('pageerror', (e) => errors.push(`[pageerror] ${String(e.stack || e).slice(0, 600)}`))
await page.goto(url, { waitUntil: 'load' })
await page.waitForTimeout(waitMs)
for (const sel of clicks) {
  try {
    await page.click(sel, { timeout: 4000 })
  } catch (e) {
    errors.push(`[click-fail] ${sel}: ${String(e).slice(0, 200)}`)
  }
  await page.waitForTimeout(1200)
}
for (const k of keys) await page.keyboard.down(k)
if (keys.length) await page.waitForTimeout(hold)
for (const k of keys) await page.keyboard.up(k)
await page.waitForTimeout(400)
await page.screenshot({ path: out })
const info = await page.evaluate(() => {
  const c = document.querySelector('canvas')
  let gl = null
  try { gl = c && (c.getContext('webgl2') || c.getContext('webgl')) } catch {}
  return { canvas: !!c, text: document.body.innerText.slice(0, 300) }
})
console.log(JSON.stringify({ url, info, errors: [...new Set(errors)].slice(0, 15) }, null, 2))
await browser.close()
