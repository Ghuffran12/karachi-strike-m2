// Hitscan combat: traces shots against world geometry, infected, bots and range targets; applies damage.
import { raySphere, rayVCyl, clamp } from '../engine/math.js'
import { BATON } from './weaponDefs.js'

const _hit = { t: 0, box: null, nx: 0, ny: 0, nz: 0 }
const METAL = new Set(['metal', 'car', 'container', 'rickshaw', 'bike', 'barrel', 'truckart', 'shutter', 'fence'])

/** Head sphere + body cylinder for any humanoid-ish entity (zombie / bot). */
export function hitVolumes(e) {
  const sc = e.scale || 1
  const posture = e.state === 'dormant' || e.state === 'awakening' ? e.posture : 'stand'
  if (e.state === 'defeated') return { hx: e.x, hy: e.y + 0.3, hz: e.z, hr: 0.22 * sc, bh: 0.5 * sc, br: 0.75 * sc }
  if (posture === 'lie') return { hx: e.x, hy: e.y + 0.35, hz: e.z, hr: 0.22 * sc, bh: 0.55 * sc, br: 0.8 * sc }
  if (posture === 'sit') return { hx: e.x, hy: e.y + 1.0 * sc, hz: e.z, hr: 0.19 * sc, bh: 1.1 * sc, br: 0.45 * sc }
  if (posture === 'kneel') return { hx: e.x, hy: e.y + 1.2 * sc, hz: e.z, hr: 0.19 * sc, bh: 1.3 * sc, br: 0.45 * sc }
  const crouch = e.crouching ? 0.7 : 1
  return { hx: e.x, hy: e.y + 1.62 * sc * crouch, hz: e.z, hr: 0.19 * sc, bh: 1.5 * sc * crouch, br: 0.4 * sc * (e.wide ? 1.2 : 1) }
}

/**
 * Closest hit along a normalised ray. kinds: 'world' | 'zombie' | 'bot' | 'target'.
 * `skip` is an entity to ignore (the shooter).
 */
export function traceShot(sim, ox, oy, oz, dx, dy, dz, range, skip = null) {
  const best = { kind: null, t: range, ent: null, head: false, nx: 0, ny: 1, nz: 0, box: null, radial: 0 }
  const w = sim.map.raycast(ox, oy, oz, dx, dy, dz, range, _hit)
  if (w) { best.kind = 'world'; best.t = w.t; best.box = w.box; best.nx = w.nx; best.ny = w.ny; best.nz = w.nz }

  const test = (e, kind) => {
    if (e === skip) return
    const v = hitVolumes(e)
    const rx = e.x - ox, ry = e.y + 0.9 - oy, rz = e.z - oz
    const tc = rx * dx + ry * dy + rz * dz
    if (tc < -1 || tc > best.t + 2) return
    const px = rx - dx * tc, py = ry - dy * tc, pz = rz - dz * tc
    const lim = 1.7 * (e.scale || 1)
    if (px * px + py * py + pz * pz > lim * lim) return
    const th = raySphere(ox, oy, oz, dx, dy, dz, v.hx, v.hy, v.hz, v.hr, best.t)
    const tb = rayVCyl(ox, oy, oz, dx, dy, dz, e.x, e.z, e.y, e.y + v.bh, v.br, best.t)
    let t = -1, head = false
    if (th >= 0 && (tb < 0 || th <= tb + 0.08)) { t = th; head = true } else if (tb >= 0) t = tb
    if (t >= 0 && t < best.t) { best.kind = kind; best.t = t; best.ent = e; best.head = head }
  }
  for (const z of sim.zombies.active) { if (z.state === 'defeated' && z.deadT > 0.25) continue; test(z, 'zombie') }
  for (const b of sim.bots) { if (b.alive) test(b, 'bot') }
  for (const tg of sim.targets) {
    if (!tg.up || tg.hitT > 0) continue
    // vertical disc facing along (-sin yaw, -cos yaw)
    const nx = -Math.sin(tg.yaw), nz = -Math.cos(tg.yaw)
    const den = dx * nx + dz * nz
    if (Math.abs(den) < 1e-5) continue
    const t = ((tg.x - ox) * nx + (tg.z - oz) * nz) / den
    if (t < 0 || t >= best.t) continue
    const qx = ox + dx * t - tg.x, qy = oy + dy * t - (tg.y + tg.cy), qz = oz + dz * t - tg.z
    const d = Math.hypot(qx, qy, qz)
    if (d <= tg.r) { best.kind = 'target'; best.t = t; best.ent = tg; best.radial = d / tg.r; best.head = false }
  }
  return best
}

export function impactSound(sim, hit, x, y, z) {
  if (hit.kind === 'world') {
    const m = hit.box?.mat
    const id = METAL.has(m) ? `hit_metal_${1 + (sim.time * 7 | 0) % 2}` : m === 'glass' ? 'hit_glass' : m === 'wood' ? 'hit_wood' : `hit_concrete_${1 + (sim.time * 5 | 0) % 2}`
    sim.sound(id, x, y, z, 0.7)
  }
}

/** Fire one trace (one pellet). Returns the hit record; applies damage to the target. */
export function resolveHit(sim, shooter, w, hit, dx, dy, dz, ox, oy, oz) {
  const px = ox + dx * hit.t, py = oy + dy * hit.t, pz = oz + dz * hit.t
  const mult = (t) => 1 - 0.45 * clamp((t - w.falloff) / Math.max(1, w.range - w.falloff), 0, 1)
  hit.px = px; hit.py = py; hit.pz = pz
  if (hit.kind === 'world') {
    sim.fx.push({ t: 'impact', x: px, y: py, z: pz, nx: hit.nx, ny: hit.ny, nz: hit.nz, mat: hit.box?.mat || 'concrete' })
    impactSound(sim, hit, px, py, pz)
    return hit
  }
  if (hit.kind === 'zombie') {
    let dmg = w.dmg * mult(hit.t) * (hit.head ? w.headMult : hit.ent.def.body)
    if (w.cls === 'precision') dmg *= shooter.char?.precision || 1
    sim.zombies.damage(hit.ent, dmg, { head: hit.head, stun: w.stun, knock: w.knock, dir: [dx, dz], nonlethal: w.nonlethal })
    sim.fx.push({ t: 'spore', x: px, y: py, z: pz, nx: -dx, ny: 0.3, nz: -dz, big: hit.head })
    sim.sound(hit.head ? 'hit_head' : `hit_flesh_${1 + (sim.time * 9 | 0) % 3}`, px, py, pz, 0.8)
  } else if (hit.kind === 'bot') {
    const dmg = w.dmg * mult(hit.t) * (hit.head ? w.headMult : 1)
    sim.modeCtl?.hitBot?.(hit.ent, dmg, hit.head, shooter, w)
    sim.fx.push({ t: 'spore', x: px, y: py, z: pz, nx: -dx, ny: 0.3, nz: -dz, big: hit.head })
    sim.sound(hit.head ? 'hit_head' : 'hit_flesh_1', px, py, pz, 0.8)
  } else if (hit.kind === 'target') {
    sim.modeCtl?.hitTarget?.(hit.ent, hit.radial, hit.t, w)
    sim.fx.push({ t: 'impact', x: px, y: py, z: pz, nx: -dx, ny: 0, nz: -dz, mat: 'metal' })
    sim.sound('hit_target', px, py, pz, 0.9)
  }
  return hit
}

/** Short-range arc attack with the shock baton. */
export function meleeSwing(sim, p) {
  sim.sound('melee_swing', p.x, p.y, p.z, 0.8)
  sim.noise(p.x, p.y, p.z, BATON.noise, 'melee')
  let hits = 0
  const fx = -Math.sin(p.bodyYaw), fz = -Math.cos(p.bodyYaw)
  for (const z of sim.zombies.active) {
    if (z.state === 'defeated') continue
    const dx = z.x - p.x, dz = z.z - p.z
    const d = Math.hypot(dx, dz)
    if (d > BATON.range + 0.3 * z.scale || Math.abs(z.y - p.y) > 1.6) continue
    const dot = (dx * fx + dz * fz) / Math.max(d, 0.01)
    if (Math.acos(clamp(dot, -1, 1)) > BATON.arc / 2) continue
    sim.zombies.damage(z, BATON.dmg, { stun: BATON.stun, knock: 0.6, dir: [fx, fz], nonlethal: true })
    sim.fx.push({ t: 'spark', x: z.x, y: z.y + 1.2, z: z.z, c: '#5ac8ff' })
    hits++
  }
  for (const b of sim.bots) {
    if (!b.alive) continue
    const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz)
    if (d > BATON.range + 0.3 || Math.abs(dx * fz - dz * fx) > 1.2) continue
    sim.modeCtl?.hitBot?.(b, BATON.dmg * 2, false, p, { nonlethal: true, stun: 0.9 })
    hits++
  }
  if (hits) { sim.sound('melee_hit', p.x + fx, p.y + 1, p.z + fz, 0.9); p.hitMarker = { t: 0.18, head: false } }
  return hits
}
