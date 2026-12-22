// Playwright end-to-end helper. Usage: node tools/e2e.mjs <scenario> [outDir]
// Scenarios: menu | play | mobile | routes
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/opt/npm-tools/node_modules/')
const { chromium } = require('playwright')

const scenario = process.argv[2] || 'play'
const out = process.argv[3] || '/tmp/ks-shots'
const base = process.env.BASE || 'http://127.0.0.1:4173/#'
fs.mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
})
const mobile = scenario === 'mobile'
const ctx = await browser.newContext(mobile ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(`[${m.type()}] ${m.text()}`.slice(0, 500)) })
page.on('pageerror', (e) => errors.push(`[pageerror] ${String(e.stack || e).slice(0, 800)}`))
const shot = async (name) => { await page.screenshot({ path: `${out}/${name}.png` }); console.log('shot', name) }
const wait = (ms) => page.waitForTimeout(ms)
const click = async (text) => { await page.getByRole('button', { name: text }).first().click({ timeout: 6000 }) }
const ks = (fn, arg) => page.evaluate(fn, arg)

async function startChapter(label = /new game/i) {
  await page.goto(base + '/', { waitUntil: 'load' })
  await wait(600)
  await click(label)
  await page.waitForSelector('.btn-primary:not([disabled])', { timeout: 60000 })
  await wait(800)
  await shot('01-loading-ready')
  await page.locator('.btn-primary').click()
  await wait(2500)
}

if (scenario === 'menu') {
  await page.goto(base + '/', { waitUntil: 'load' }); await wait(800); await shot('menu')
}
if (scenario === 'combat') {
  await startChapter()
  await ks(() => { const s = window.__ks.sim, p = s.player; p.x = 0; p.z = -70; p.yaw = Math.PI; p.y = 0; p.pitch = 0.05 })
  await wait(500)
  // three infected ahead, alerted
  await ks(() => {
    const s = window.__ks.sim, p = s.player
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw)
    for (const [d, t, off] of [[9, 'standard', 0], [12, 'fast', 2], [14, 'heavy', -2], [11, 'standard', 3]]) s.zombies.spawnActive(t, p.x + fx * d + Math.cos(p.yaw) * off, 0, p.z + fz * d - Math.sin(p.yaw) * off, { state: 'alerted' })
    p.inv.addAmmo('pistol', 90)
  })
  await wait(1200); await shot('c1-approach')
  // auto-aim the nearest and hold fire
  for (let i = 0; i < 6; i++) {
    await ks(() => {
      const s = window.__ks.sim, p = s.player
      let best = null, bd = 1e9
      for (const z of s.zombies.active) { if (z.state === 'defeated' || z.state === 'dormant') continue; const d = Math.hypot(z.x - p.x, z.z - p.z); if (d < bd) { bd = d; best = z } }
      if (best) { p.yaw = Math.atan2(-(best.x - p.x), -(best.z - p.z)); p.pitch = Math.atan2(best.y + 1.4 * best.scale - (p.y + 1.62), bd) }
      window.__ks.ctl.mouse.fire = true; window.__ks.ctl.fireEdge = true
    })
    await wait(350)
    if (i === 1) await shot('c2-firing')
    if (i === 3) await shot('c3-firing')
  }
  await ks(() => { window.__ks.ctl.mouse.fire = false })
  await wait(600); await shot('c4-after')
  const st = await ks(() => ({ kills: window.__ks.sim.stats.kills, hp: window.__ks.sim.player.hp, shots: window.__ks.sim.stats.shots }))
  console.log('combat', JSON.stringify(st))
}
if (scenario === 'play' || scenario === 'mobile') {
  await startChapter()
  await shot('02-start')
  const info = await ks(() => ({ t: window.__ks?.sim.time, hp: window.__ks?.sim.player.hp, z: window.__ks?.sim.zombies.active.length, frames: window.__ks?.run.current.frames }))
  console.log('info', JSON.stringify(info))
  if (!mobile) {
    await page.keyboard.down('KeyW'); await wait(2500); await page.keyboard.up('KeyW'); await shot('03-walk')
    // teleport around to check different areas
    const spots = { market: [0, -30, 0], park: [-45, 0, 1.2], school: [24, 40, 0.5], evac: [0, 90, 3.1] }
    for (const [k, [x, z, yaw]] of Object.entries(spots)) {
      await ks(([x, z, yaw]) => { const p = window.__ks.sim.player; p.x = x; p.z = z; p.yaw = yaw; p.y = 0 }, [x, z, yaw])
      await wait(1800); await shot('area-' + k)
    }
    await page.keyboard.press('KeyI'); await wait(500); await shot('inventory'); await page.keyboard.press('KeyI'); await wait(300)
    await page.keyboard.press('Escape'); await wait(500); await shot('pause')
  } else {
    await wait(1500); await shot('03-touch')
  }
}
console.log(JSON.stringify({ errors: [...new Set(errors)].slice(0, 20) }, null, 2))
await browser.close()
