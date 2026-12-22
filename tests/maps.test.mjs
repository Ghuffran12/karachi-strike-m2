// Map validation: every chapter/map must build quickly, and every named gameplay point must be reachable from spawn.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildNav } from '../src/game/maps/nav.js'
import { CHAPTER_IDS, loadChapter } from '../src/game/catalog.js'

for (const id of CHAPTER_IDS) {
  test(`map ${id}: builds, nav is connected, all points reachable`, async () => {
    const c = await loadChapter(id)
    const t0 = performance.now()
    const map = typeof c.map === 'function' ? c.map() : c.map
    const t1 = performance.now()
    const nav = buildNav(map)
    const t2 = performance.now()
    console.log(`  ${id}: ${map.boxes.length} boxes, ${map.instances.length} instances, build ${(t1 - t0).toFixed(0)}ms nav ${(t2 - t1).toFixed(0)}ms, ${Object.keys(map.points).length} points`)
    assert.ok(t1 - t0 < 3000 && t2 - t1 < 3000, 'build time')
    const sp = map.points.spawn
    assert.ok(sp, 'has spawn')
    const start = nav.nodeAt(sp.x, sp.y || 0, sp.z)
    assert.ok(start >= 0, 'spawn on walkable ground')
    for (const g of new Set(map.boxes.filter((b) => b.gate).map((b) => b.gate))) map.setGateOpen(g, true)
    nav.refresh(map.bounds.x0, map.bounds.z0, map.bounds.x1, map.bounds.z1)
    const seen = nav.reachable(start)
    const skip = new Set(c.unreachableOk || [])
    const bad = []
    for (const [name, p] of Object.entries(map.points)) {
      if (skip.has(name) || name.startsWith('sky_')) continue
      const n = nav.nodeAt(p.x, p.y || 0, p.z)
      if (n < 0 || !seen[n]) bad.push(`${name}(${p.x.toFixed(1)},${(p.y || 0).toFixed(1)},${p.z.toFixed(1)})${n < 0 ? ' no-node' : ' unreachable'}`)
    }
    assert.equal(bad.length, 0, 'unreachable points: ' + bad.join(', '))
  })
}
