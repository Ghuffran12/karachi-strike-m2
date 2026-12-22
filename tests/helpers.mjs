// Shared helpers for headless tests: a small test map and an auto-play "bot" that drives the real Player/Sim API.
import { MapBuilder } from '../src/game/maps/MapBuilder.js'
import { buildNav } from '../src/game/maps/nav.js'
import { createSim } from '../src/game/engine/content.js'
import { emptyInput } from '../src/game/player/Player.js'
import { yawTo } from '../src/game/engine/math.js'
import { hitVolumes } from '../src/game/weapons/combat.js'

export function testMap() {
  const B = new MapBuilder({ name: 'test', x0: -60, z0: -60, x1: 60, z1: 60, seed: 3, ground: 'asphalt' })
  B.road(-60, -4, 60, 4)
  const info = B.building({ x0: 12, z0: -16, x1: 34, z1: -4, floors: 2, mat: 'brick', entrance: { side: 'S', at: 0.5 }, roofAccess: true })
  B.point('spawn', 0, 0, 0, 0)
  B.point('a', 20, 0, 12); B.point('b', -30, 0, 0); B.point('c', 40, 0, 20); B.point('crate', 4, 0, -3)
  B.point('safe_c', -45, 0, 45)
  B.zone('safe', -52, 38, -38, 52)
  B.point('room', info.rooms[0].x, info.rooms[0].y, info.rooms[0].z)
  const map = B.build()
  buildNav(map)
  return { map, info }
}

export function makeSim(content = {}, opts = {}) {
  const { map } = testMap()
  return createSim({ map, ...content }, { graphics: 'medium', ...opts })
}

/** Face and shoot the nearest living infected. Returns the target (or null). */
export function aimAt(sim, tgt, fire = true) {
  const p = sim.player
  const c = sim.camera
  const ox = p.x + Math.cos(p.yaw) * (c.shoulder || 0), oz = p.z - Math.sin(p.yaw) * (c.shoulder || 0)
  const v = hitVolumes(tgt)
  const dx = tgt.x - ox, dz = tgt.z - oz
  p.yaw = yawTo(dx, dz)
  const d = Math.hypot(dx, dz)
  p.pitch = Math.atan2(v.hy - 0.15 - (p.y + 1.62), d)
  return d
}

export function run(sim, seconds, fn = null, dt = 1 / 30) {
  const n = Math.round(seconds / dt)
  for (let i = 0; i < n; i++) {
    const inp = emptyInput()
    if (fn) fn(inp, i * dt)
    sim.step(dt, inp)
    if (sim.over) break
  }
}

export const nearestZ = (sim, filter = (z) => z.state !== 'defeated' && z.state !== 'dormant') => {
  let best = null, bd = 1e9
  for (const z of sim.zombies.active) { if (!filter(z)) continue; const d = Math.hypot(z.x - sim.player.x, z.z - sim.player.z); if (d < bd) { bd = d; best = z } }
  return best
}

/** Simple combat bot: aim at the closest awake infected and fire; reloads and heals when needed. */
export function combatBot(sim) {
  return (inp) => {
    const p = sim.player
    const z = nearestZ(sim)
    if (z && sim.map.lineClear(p.x, p.y + 1.5, p.z, z.x, z.y + 1.3, z.z)) {
      aimAt(sim, z)
      inp.aim = true
      inp.fire = true
      inp.firePressed = sim.frame % 3 === 0
    }
    const w = p.weapon
    if (w && w.mag === 0 && !w.reloading) inp.reload = true
    if (p.hp < p.maxHp * 0.45 && p.inv.store.medkit > 0 && !p.healing) inp.medkit = true
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Auto-play bot: follows the mission objectives through the real nav grid, fights, loots, interacts. Used for the
// end-to-end "can this chapter be completed" tests. It only uses the same inputs a human has (move/aim/fire/interact).
import { ITEMS } from '../src/game/inventory/itemDefs.js'

export function autoPlay(sim, { maxSeconds = 1200, dt = 1 / 15, god = false, log = null, stopWhen = null } = {}) {
  const p = sim.player
  p.god = god
  const nav = sim.nav
  let path = null, pi = 0, pathFor = null, repath = 0, stuckT = 0, lx = p.x, lz = p.z, holdT = 0
  const stats = { seconds: 0, heals: 0, repaths: 0, interactions: 0, stuck: 0 }
  const goto = (inp, tx, ty, tz, stop = 1.2) => {
    const d = Math.hypot(tx - p.x, tz - p.z)
    if (d < stop && Math.abs(ty - p.y) < 2.5) return d
    repath -= dt
    const key = Math.round(tx) + ',' + Math.round(tz)
    if (!path || pathFor !== key || repath <= 0) {
      repath = 1.5
      const pts = nav.smooth(nav.path(nav.nodeAt(p.x, p.y, p.z), nav.nodeAt(tx, ty, tz), 60000)) // smooth() returns positions
      path = pts && pts.length ? pts : null; pi = 0; pathFor = key; stats.repaths++
    }
    let wx = tx, wz = tz
    if (path) {
      while (pi < path.length - 1) { const q = path[pi]; if (Math.hypot(q.x - p.x, q.z - p.z) < 0.9 && Math.abs(q.y - p.y) < 1.2) pi++; else break }
      const q = path[Math.min(pi, path.length - 1)]
      wx = q.x; wz = q.z
    }
    p.yaw = yawTo(wx - p.x, wz - p.z)
    inp.mz = 1
    inp.sprint = d > 14 && !sim.zombies.nearAwake
    return d
  }
  const pickups = () => sim.pickups.list.filter((k) => !k.done)
  const wantedPoint = () => {
    const o = sim.mission.cur
    if (!o) return null
    const d = o.def
    switch (d.type) {
      case 'reach': { const q = typeof d.at === 'string' ? sim.map.point(d.at) : d.at; return { x: q.x, y: q.y || 0, z: q.z, stop: Math.min(2.5, (d.r || 3.5) * 0.5) } }
      case 'interact': { const it = sim.interactables.find((i) => i.id === (d.target || d.id)); return it ? { x: it.x, y: it.y, z: it.z, stop: 1.3, act: it } : null }
      case 'collect': {
        const ks = pickups().filter((k) => !k.crate && !k.weapon && ITEMS[k.item]?.key === d.key).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))
        return ks[0] ? { x: ks[0].x, y: ks[0].y, z: ks[0].z, stop: 1.0, act: ks[0] } : null
      }
      case 'rescue': {
        const n = sim.npcs.list.find((q) => q.rescue && !q.rescued && !q.rescue.started)
        if (n) return { x: n.x, y: n.y, z: n.z, stop: 1.4, act: n }
        const z = sim.map.zones[d.zone || 'safe']
        const dz = typeof d.to === 'string' ? sim.map.point(d.to) : null
        return dz ? { x: dz.x, y: dz.y || 0, z: dz.z, stop: 2 } : null
      }
      case 'clear': {
        const gs = d.groups || [d.group]
        const rs = sim.zombies.records.filter((r) => gs.includes(r.group) && !r.dead).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))
        return rs[0] ? { x: rs[0].x, y: rs[0].y, z: rs[0].z, stop: 13, combat: true } : null
      }
      case 'encounter': { const q = typeof d.at === 'string' ? sim.map.point(d.at) : sim.map.point('school_c'); return { x: q.x, y: q.y || 0, z: q.z, stop: 4, hold: true } }
      case 'survive': case 'hold': case 'wait': { const q = d.zone ? sim.map.zones[d.zone] : null; return q ? { x: (q.x0 + q.x1) / 2, y: q.y0 > -1 ? q.y0 : 0, z: (q.z0 + q.z1) / 2, stop: 3, hold: true } : { x: p.x, y: p.y, z: p.z, stop: 99, hold: true } }
      case 'zone': { const q = sim.map.zones[d.zone]; return { x: (q.x0 + q.x1) / 2, y: 0, z: (q.z0 + q.z1) / 2, stop: 2 } }
      case 'kill': return null
    }
    return null
  }
  const steps = Math.round(maxSeconds / dt)
  for (let i = 0; i < steps && !sim.over; i++) {
    const inp = emptyInput()
    const t = i * dt
    stats.seconds = t
    // --- stuck detection
    if (i % 15 === 0) { if (Math.hypot(p.x - lx, p.z - lz) < 0.4 && !p.healing) { stuckT++; if (stuckT >= 3) { inp.jump = true; repath = 0; stats.stuck++ } } else stuckT = 0; lx = p.x; lz = p.z }
    // --- health / ammo upkeep
    const w = p.weapon
    if (p.hp < p.maxHp * 0.5 && !p.healing && (p.inv.store.medkit + p.inv.store.medkit_adv) > 0) { inp.medkit = true; stats.heals++ }
    if (p.armor < 10 && p.inv.store.armor_pack > 0 && sim.zombies.nearAwake === 0) inp.armor = true
    if (w && w.mag === 0 && !w.reloading) inp.reload = true
    if (w && !w.reloading && w.mag < w.def.mag * 0.3 && sim.zombies.nearAwake === 0) inp.reload = true
    // prefer the strongest weapon we own with ammo
    if (!p.swapT && sim.frame % 30 === 0) { const order = [4, 3, 1, 2, 0]; const best = order.find((s) => p.weapons[s] && !p.weapons[s].def.nonlethal && (p.inv.ammo[p.weapons[s].def.ammo] > 0 || p.weapons[s].mag > 0)); if (best !== undefined && best !== p.slot && p.weapons[best]) inp.slot = best + 1 }
    // --- combat
    const z = nearestZ(sim, (q) => q.state !== 'defeated' && q.state !== 'dormant' && q.state !== 'awakening')
    const zd = z ? Math.hypot(z.x - p.x, z.z - p.z) : 99
    const los = z && sim.map.lineClear(p.x, p.y + 1.5, p.z, z.x, z.y + 1.3, z.z)
    let fighting = false
    if (z && zd < 22 && los) {
      aimAt(sim, z)
      inp.aim = true; inp.fire = true; inp.firePressed = i % 2 === 0
      fighting = true
      if (zd < 3.2) { inp.mz = -1; inp.melee = zd < 2 && i % 8 === 0 } // back off from melee range
      else if (zd > 12 && !w?.def.nonlethal) inp.mz = 0.3
    }
    // --- nearest sleeper/dormant blocking the way: shoot to wake and clear if objective is clear-type
    const target = wantedPoint()
    if (!fighting) {
      if (target && target.combat) {
        const d = Math.hypot(target.x - p.x, target.z - p.z)
        if (d < 24) {
          const rec = sim.zombies.records.find((r) => !r.dead && Math.hypot(r.x - target.x, r.z - target.z) < 0.5)
          const inst = rec?.instance
          if (inst && sim.map.lineClear(p.x, p.y + 1.5, p.z, inst.x, inst.y + 1.3, inst.z)) { aimAt(sim, inst); inp.aim = true; inp.fire = true; inp.firePressed = i % 2 === 0; fighting = true }
        }
      }
      // opportunistic loot within 7 m
      if (!fighting && !(target && target.act && target.act.item)) {
        const near = pickups().filter((k) => Math.hypot(k.x - p.x, k.z - p.z) < 7 && Math.abs(k.y - p.y) < 2).map((k) => ({ k, need: !k.crate && !k.weapon && ITEMS[k.item] ? (ITEMS[k.item].kind === 'instant_heal' ? p.hp < p.maxHp - 15 : ITEMS[k.item].kind === 'ammo' ? p.inv.ammo[ITEMS[k.item].ammo] < 100 : true) : true })).filter((q) => q.need)
        if (near[0] && !sim.zombies.nearAwake) {
          const k = near[0].k
          const dd = goto(inp, k.x, k.y, k.z, 1.1)
          if (dd < 1.5 && i % 4 === 0) { p.yaw = yawTo(k.x - p.x, k.z - p.z); inp.interact = true; stats.interactions++ }
          inp.sprint = false
          sim.step(dt, inp); continue
        }
      }
      if (target) {
        if (target.hold && Math.hypot(target.x - p.x, target.z - p.z) < target.stop + 2) { /* stand and wait for waves */ }
        const d = goto(inp, target.x, target.y, target.z, target.stop)
        if (target.act && d < (target.stop + 0.9)) {
          const a = target.act
          p.yaw = yawTo(a.x - p.x, a.z - p.z)
          inp.mz = 0
          if (a.hold) { inp.interactHeld = true; inp.interact = holdT++ % 20 === 0 } else if (i % 3 === 0) { inp.interact = true; stats.interactions++ }
        }
      }
    }
    sim.step(dt, inp)
    if (log && i % 150 === 0) log(`t=${t.toFixed(0)}s hp=${p.hp.toFixed(0)} obj=${sim.mission.cur?.id} at(${p.x.toFixed(0)},${p.z.toFixed(0)}) z=${sim.zombies.aliveCount}`)
    if (stopWhen && stopWhen(sim)) break
  }
  return stats
}
