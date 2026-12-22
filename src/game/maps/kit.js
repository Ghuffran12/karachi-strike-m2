// City kit: reusable generators for believable Karachi streetscapes. Every generator keeps doors/gates >= 1.6 m wide
// and never blocks a lane completely, so maps built from it stay navigable (validated in tests/maps.test.mjs).
const PI = Math.PI

/** Split [from,to] removing the ranges in `cut` ([[a,b],...]). */
export function cutRanges(from, to, cut) {
  let segs = [[from, to]]
  for (const [a, b] of cut) {
    const out = []
    for (const [s, e] of segs) {
      if (b <= s || a >= e) { out.push([s, e]); continue }
      if (a > s) out.push([s, a])
      if (b < e) out.push([b, e])
    }
    segs = out
  }
  return segs.filter(([s, e]) => e - s > 0.5)
}

/**
 * Road along axis 'x' (centre line z=c) or 'z' (centre line x=c) from `from` to `to`, width w.
 * cross: ranges ALONG the road occupied by crossing roads (no sidewalk/lamps/trees there).
 */
export function road(B, axis, c, from, to, w, o = {}) {
  const { cross = [], lamps = true, trees = true, walk = 2.4, parked = 0.3, lampEvery = 26, treeEvery = 13, lampColor = '#ffc977' } = o
  const h = w / 2
  const X = axis === 'x'
  if (X) B.road(from, c - h, to, c + h); else B.road(c - h, from, c + h, to)
  const segs = cutRanges(from, to, cross)
  for (const [a, b] of segs) {
    if (X) { B.sidewalk(a, c - h - walk, b, c - h); B.sidewalk(a, c + h, b, c + h + walk) }
    else { B.sidewalk(c - h - walk, a, c - h, b); B.sidewalk(c + h, a, c + h + walk, b) }
  }
  const ok = (p) => segs.some(([a, b]) => p > a + 2 && p < b - 2)
  let side = 1
  if (lamps) for (let p = from + lampEvery / 2; p < to; p += lampEvery) {
    if (!ok(p)) continue
    side = -side
    const off = (h + walk * 0.5) * side
    if (X) B.lamp(p, c + off, { dir: side > 0 ? PI : 0, flicker: B.rng.chance(0.35) }); else B.lamp(c + off, p, { dir: side > 0 ? -PI / 2 : PI / 2, flicker: B.rng.chance(0.35) })
  }
  if (trees) for (let p = from + treeEvery * 0.7; p < to; p += treeEvery) {
    if (!ok(p) || B.rng.chance(0.25)) continue
    const s = B.rng.chance(0.5) ? 1 : -1
    const off = (h + walk * 0.5) * s * 1.0
    const jx = B.rng.range(-1.5, 1.5)
    if (Math.abs(jx) < 0.5) continue
    if (X) B.tree(p + jx, c + off, B.rng.range(0.9, 1.25)); else B.tree(c + off, p + jx, B.rng.range(0.9, 1.25))
  }
  // vehicles parked at the kerb (never in the middle of the road)
  for (let p = from + 9; p < to; p += 11) {
    if (!ok(p) || !B.rng.chance(parked)) continue
    const s = B.rng.chance(0.5) ? 1 : -1
    const off = (h - 1.35) * s
    const j = B.rng.range(-2, 2)
    const kind = B.rng.next()
    if (X) { const f = kind < 0.14 ? 'van' : kind < 0.22 ? 'rickshaw' : 'car'; B[f](p + j, c + off, PI / 2) } else { const f = kind < 0.14 ? 'van' : kind < 0.22 ? 'rickshaw' : 'car'; B[f](c + off, p + j, 0) }
  }
}

/** Loot points scattered through the rooms of a building (names loot_*). */
export function lootRooms(B, info, n = 2, prefix = 'loot_') {
  const rooms = info.rooms.slice()
  for (let i = 0; i < n && rooms.length; i++) {
    const r = rooms.splice(Math.floor(B.rng.next() * rooms.length), 1)[0]
    const k = Object.keys(B.points).length
    B.point(`${prefix}${k}`, r.x + B.rng.range(-1, 1), r.y, r.z + B.rng.range(-1, 1))
  }
}

const doorAt = (face, x0, z0, x1, z1, frac = 0.5) => (face === 'N' || face === 'S' ? (x1 - x0) * frac : (z1 - z0) * frac)

/** Residential plot: boundary wall + gate, garden, driveway car, and a house whose door faces `face`. */
export function bungalow(B, x0, z0, x1, z1, face = 'S', o = {}) {
  const w = x1 - x0, d = z1 - z0
  const front = o.front ?? 6, back = o.back ?? 4, side = o.side ?? 3.2
  let b
  switch (face) {
    case 'S': b = [x0 + side, z0 + back, x1 - side, z1 - front]; break
    case 'N': b = [x0 + side, z0 + front, x1 - side, z1 - back]; break
    case 'E': b = [x0 + back, z0 + side, x1 - front, z1 - side]; break
    default: b = [x0 + front, z0 + side, x1 - back, z1 - side]
  }
  const floors = o.floors ?? (B.rng.chance(0.55) ? 2 : 1)
  const wall = o.wall || (B.rng.chance(0.5) ? 'plaster' : 'brick')
  const mat = o.mat || (B.rng.chance(0.5) ? 'plaster' : 'brick')
  const at = doorAt(face, b[0], b[1], b[2], b[3], 0.5)
  const info = B.building({ x0: b[0], z0: b[1], x1: b[2], z1: b[3], floors, mat, entrance: { side: face, at, w: 2 }, roofAccess: !!o.roofAccess, maxLights: 2 })
  // boundary wall with a 4.4 m gate gap in front of the door
  const t = 0.3, H = 2.1
  const gw = 4.4
  const gapC = (face === 'N' || face === 'S') ? (b[0] - x0) + at : (b[1] - z0) + at
  const gap = [{ at: gapC, w: gw, h: 3 }]
  const none = []
  B.seg(x0, z0, x1, z0 + t, 0, H, wall, face === 'N' ? gap : none)
  B.seg(x0, z1 - t, x1, z1, 0, H, wall, face === 'S' ? gap : none)
  B.seg(x0, z0 + t, x0 + t, z1 - t, 0, H, wall, face === 'W' ? gap : none)
  B.seg(x1 - t, z0 + t, x1, z1 - t, 0, H, wall, face === 'E' ? gap : none)
  // garden + driveway vehicle (offset from the gate line so the path stays open)
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
  const nt = B.rng.int(1, 3)
  for (let i = 0; i < nt; i++) {
    const tx = B.rng.range(x0 + 2, x1 - 2), tz = B.rng.range(z0 + 2, z1 - 2)
    const inside = tx > b[0] - 1 && tx < b[2] + 1 && tz > b[1] - 1 && tz < b[3] + 1
    const onPath = face === 'N' || face === 'S' ? Math.abs(tx - (b[0] + at)) < 3.2 : Math.abs(tz - (b[1] + at)) < 3.2
    if (!inside && !onPath) B.tree(tx, tz, B.rng.range(0.7, 1.0))
  }
  if (B.rng.chance(o.car ?? 0.5)) {
    const off = 3.6
    if (face === 'S') B.car(cx + (B.rng.chance(0.5) ? off : -off) + (b[0] + at - cx) * 0, z1 - 3, PI / 2)
    else if (face === 'N') B.car(cx + off, z0 + 3, PI / 2)
    else if (face === 'E') B.car(x1 - 3, cz + off, 0)
    else B.car(x0 + 3, cz + off, 0)
  }
  lootRooms(B, info, floors, o.lootPrefix || 'loot_')
  info.plot = { x0, z0, x1, z1, face, gate: face === 'S' ? { x: b[0] + at, z: z1 + 1.5 } : face === 'N' ? { x: b[0] + at, z: z0 - 1.5 } : face === 'E' ? { x: x1 + 1.5, z: b[1] + at } : { x: x0 - 1.5, z: b[1] + at } }
  return info
}

/** Row of bungalows along a street. Houses face `face`; plots are plotW wide. */
export function houseRow(B, axis, from, to, zc0, zc1, face, plotW = 22, o = {}) {
  const out = []
  const n = Math.floor((to - from) / plotW)
  const gap = ((to - from) - n * plotW) / Math.max(1, n)
  for (let i = 0; i < n; i++) {
    const a = from + i * (plotW + gap)
    const info = axis === 'x' ? bungalow(B, a, zc0, a + plotW, zc1, face, o) : bungalow(B, zc0, a, zc1, a + plotW, face, o)
    out.push(info)
  }
  return out
}

/** Single-storey shop with an open interior (shelves leave >=1.8 m aisles), shutter + awning + sign. */
export function shop(B, x0, z0, x1, z1, face = 'S', name = 'SHOP', o = {}) {
  const w = x1 - x0, d = z1 - z0
  const at = doorAt(face, x0, z0, x1, z1, o.doorAt ?? 0.5)
  const info = B.building({ x0, z0, x1, z1, floors: o.floors ?? 1, mat: o.mat || 'brick', layout: 'open', entrance: { side: face, at, w: 2.2 }, roofAccess: false, maxLights: 1, lightColor: o.light || '#e8f0ff', parapet: 0.6 })
  // shelving against the back and one side wall (decor + cover), clear aisles in front
  const t = 0.3
  if (face === 'S' || face === 'N') {
    const zb = face === 'S' ? z0 + t : z1 - t - 0.6
    B.box(x0 + t + 0.4, 0, zb, x1 - t - 0.4, 1.9, zb + 0.6, 'wood')
    B.box(x0 + t + 0.4, 0, (z0 + z1) / 2 - 0.4, x0 + t + 2.6, 1.0, (z0 + z1) / 2 + 0.4, 'wood')
  } else {
    const xb = face === 'E' ? x0 + t : x1 - t - 0.6
    B.box(xb, 0, z0 + t + 0.4, xb + 0.6, 1.9, z1 - t - 0.4, 'wood')
    B.box((x0 + x1) / 2 - 0.4, 0, z0 + t + 0.4, (x0 + x1) / 2 + 0.4, 1.0, z0 + t + 2.6, 'wood')
  }
  const rect = face === 'S' ? [x0, z1 - 0.01, x1, z1] : face === 'N' ? [x0, z0, x1, z0 + 0.01] : face === 'E' ? [x1 - 0.01, z0, x1, z1] : [x0, z0, x0 + 0.01, z1]
  // shutters either side of the door
  if (face === 'S' || face === 'N') {
    const zf = face === 'S' ? z1 : z0 - 0.1, s = face === 'S' ? 1 : 1
    if (at - 1.1 > 1.5) B.deco(x0 + 0.5, 0, zf + (face === 'S' ? 0.02 : 0), x0 + at - 1.3, 2.4, zf + (face === 'S' ? 0.14 : 0.12), 'shutter')
    if (w - at - 1.1 > 1.5) B.deco(x0 + at + 1.3, 0, zf + (face === 'S' ? 0.02 : 0), x1 - 0.5, 2.4, zf + (face === 'S' ? 0.14 : 0.12), 'shutter')
    B.deco(x0 + 0.2, 2.55, face === 'S' ? z1 : z0 - 1.2, x1 - 0.2, 2.7, face === 'S' ? z1 + 1.2 : z0, 'canvas', { c: o.awning ?? B.rng.pick([0xc0392b, 0x2e7d6b, 0x2f5a8a, 0xd9a82e, 0x8e44ad]) })
    B.sign((x0 + x1) / 2, 3.35, face === 'S' ? z1 + 0.06 : z0 - 0.06, face === 'S' ? 0 : PI, Math.min(w - 1, 6.5), 0.9, name, { bg: o.signBg || B.rng.pick(['#1a6a3a', '#7a1a2a', '#1a3a7a', '#6a4a10', '#2a2a2a']), fg: '#ffffff' })
    void s
  } else {
    const xf = face === 'E' ? x1 : x0 - 0.1
    B.deco(xf + (face === 'E' ? 0.02 : 0), 0, z0 + 0.5, xf + (face === 'E' ? 0.14 : 0.12), 2.4, z0 + at - 1.3 > z0 + 1.5 ? z0 + at - 1.3 : z0 + 1.5, 'shutter')
    B.deco(face === 'E' ? x1 : x0 - 1.2, 2.55, z0 + 0.2, face === 'E' ? x1 + 1.2 : x0, 2.7, z1 - 0.2, 'canvas', { c: o.awning ?? B.rng.pick([0xc0392b, 0x2e7d6b, 0x2f5a8a, 0xd9a82e]) })
    B.sign(face === 'E' ? x1 + 0.06 : x0 - 0.06, 3.35, (z0 + z1) / 2, face === 'E' ? PI / 2 : -PI / 2, Math.min(d - 1, 6.5), 0.9, name, { bg: '#1a3a7a', fg: '#ffffff' })
  }
  lootRooms(B, info, 1, o.lootPrefix || 'loot_')
  void rect
  return info
}

/** Walled compound (school etc.): perimeter wall with a gate gap, returns the interior rectangle. */
export function compound(B, x0, z0, x1, z1, gateSide = 'N', gateAt = null, gw = 6, wallMat = 'plaster', H = 2.4) {
  const t = 0.4
  const gx = gateAt ?? (gateSide === 'N' || gateSide === 'S' ? (x1 - x0) / 2 : (z1 - z0) / 2)
  const gap = [{ at: gx, w: gw, h: 3.2 }]
  B.seg(x0, z0, x1, z0 + t, 0, H, wallMat, gateSide === 'N' ? gap : [])
  B.seg(x0, z1 - t, x1, z1, 0, H, wallMat, gateSide === 'S' ? gap : [])
  B.seg(x0, z0 + t, x0 + t, z1 - t, 0, H, wallMat, gateSide === 'W' ? gap : [])
  B.seg(x1 - t, z0 + t, x1, z1 - t, 0, H, wallMat, gateSide === 'E' ? gap : [])
  return { x0: x0 + t, z0: z0 + t, x1: x1 - t, z1: z1 - t }
}

/** Open-air park: grass patch, ring of trees, benches and a gazebo. */
export function park(B, x0, z0, x1, z1, o = {}) {
  B.deco(x0, 0.0, z0, x1, 0.05, z1, 'grass')
  B.deco((x0 + x1) / 2 - 1.2, 0.05, z0, (x0 + x1) / 2 + 1.2, 0.07, z1, 'paving')
  B.deco(x0, 0.05, (z0 + z1) / 2 - 1.2, x1, 0.07, (z0 + z1) / 2 + 1.2, 'paving')
  const n = o.trees ?? 14
  for (let i = 0; i < n; i++) {
    const x = B.rng.range(x0 + 3, x1 - 3), z = B.rng.range(z0 + 3, z1 - 3)
    if (Math.abs(x - (x0 + x1) / 2) < 3 || Math.abs(z - (z0 + z1) / 2) < 3) continue
    B.tree(x, z, B.rng.range(0.9, 1.4))
  }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
  B.bench(cx + 4, cz - 2.4, 0); B.bench(cx - 4, cz + 2.4, 0); B.bench(cx + 2.4, cz + 5, PI / 2); B.bench(cx - 2.4, cz - 5, PI / 2)
  // gazebo (decor roof on 4 posts)
  const gx = x0 + (x1 - x0) * 0.22, gz = z0 + (z1 - z0) * 0.22
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) B.box(gx + dx - 0.15, 0, gz + dz - 0.15, gx + dx + 0.15, 2.8, gz + dz + 0.15, 'concrete')
  B.deco(gx - 2.6, 2.8, gz - 2.6, gx + 2.6, 3.1, gz + 2.6, 'roof')
  B.light(gx, 2.6, gz, { color: '#ffd9a0', intensity: 14, distance: 11 })
}

/** Petrol station: canopy on pillars, pumps, kiosk building. */
export function petrolStation(B, x0, z0, x1, z1) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
  const cw = Math.min(16, x1 - x0 - 6), cd = 9
  const ky0 = z0 + 3
  for (const [px, pz] of [[cx - cw / 2, ky0], [cx + cw / 2, ky0], [cx - cw / 2, ky0 + cd], [cx + cw / 2, ky0 + cd]]) B.box(px - 0.25, 0, pz - 0.25, px + 0.25, 5, pz + 0.25, 'concrete')
  B.deco(cx - cw / 2 - 1, 5, ky0 - 1, cx + cw / 2 + 1, 5.4, ky0 + cd + 1, 'metal')
  B.deco(cx - cw / 2 - 1, 5.4, ky0 - 1, cx + cw / 2 + 1, 5.55, ky0 - 0.8, 'paint', { c: 0xd9a82e })
  for (let i = 0; i < 3; i++) {
    const px = cx - cw / 2 + 3 + i * (cw - 6) / 2
    B.box(px - 0.4, 0, ky0 + cd / 2 - 0.3, px + 0.4, 1.5, ky0 + cd / 2 + 0.3, 'metal')
    B.deco(px - 0.45, 0, ky0 + cd / 2 - 0.2, px + 0.45, 0.2, ky0 + cd / 2 + 0.2, 'concrete')
  }
  for (let i = 0; i < 6; i++) B.light(cx - cw / 2 + 1.5 + (i % 3) * (cw - 3) / 2, 4.8, ky0 + 2.5 + Math.floor(i / 3) * 4, { color: '#fff2d0', intensity: 22, distance: 14 })
  const kiosk = B.building({ x0: x1 - 12, z0: z1 - 10, x1: x1 - 2, z1: z1 - 2, floors: 1, mat: 'plaster', layout: 'open', entrance: { side: 'N', at: 5, w: 2.2 }, maxLights: 1, parapet: 0.5 })
  B.sign(x1 - 7, 3.2, z1 - 10 - 0.06, Math.PI, 5.5, 0.9, 'PETROL PUMP\nپیٹرول پمپ', { bg: '#1a6a3a' })
  return { kiosk, canopy: { x: cx, z: ky0 + cd / 2 } }
}

/** Checkpoint: barrier lines with gaps, sandbag walls, tents, floodlights, kiosk. */
export function checkpoint(B, cx, cz, axis = 'x') {
  const k = axis === 'x'
  // two barrier lines with a staggered 6 m gap so vehicles (and the player) weave through
  for (let side = -1; side <= 1; side += 2) {
    const off = side * 9
    for (const sgn of [-1, 1]) {
      const a = sgn * 9
      if (k) B.barrier(cx + off, cz + a, 'z', 7); else B.barrier(cx + a, cz + off, 'x', 7)
    }
  }
  const kiosk = B.building({ x0: cx + (k ? 12 : -14), z0: cz + (k ? -14 : 12), x1: cx + (k ? 20 : -6), z1: cz + (k ? -6 : 20), floors: 1, mat: 'concrete', layout: 'open', entrance: { side: k ? 'S' : 'W', at: 4, w: 2.2 }, maxLights: 1, lightColor: '#e8f4ff' })
  for (const [dx, dz] of [[-14, -16], [14, -16], [-14, 16], [14, 16]]) B.light(cx + dx, 6, cz + dz, { color: '#e8f4ff', intensity: 60, distance: 26 })
  return kiosk
}

/** Tent / market stall decorations (no collision beyond posts). */
export function tent(B, x, z, c = 0x6a7a52, w = 5, d = 4) {
  B.deco(x - w / 2, 2.4, z - d / 2, x + w / 2, 2.55, z + d / 2, 'canvas', { c })
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box(x + dx * (w / 2 - 0.1) - 0.05, 0, z + dz * (d / 2 - 0.1) - 0.05, x + dx * (w / 2 - 0.1) + 0.05, 2.4, z + dz * (d / 2 - 0.1) + 0.05, 'metal', { nohit: true })
}

/** Skyline silhouettes beyond the playable bounds (visual only). */
export function skyline(B, bounds, n = 36) {
  const { x0, z0, x1, z1 } = bounds
  for (let i = 0; i < n; i++) {
    const side = i % 4
    const w = B.rng.range(14, 30), d = B.rng.range(14, 26), h = B.rng.range(24, 80)
    const off = B.rng.range(18, 90)
    let x, z
    if (side === 0) { x = B.rng.range(x0 - 60, x1 + 60); z = z0 - off - d / 2 }
    else if (side === 1) { x = B.rng.range(x0 - 60, x1 + 60); z = z1 + off + d / 2 }
    else if (side === 2) { x = x0 - off - w / 2; z = B.rng.range(z0 - 60, z1 + 60) }
    else { x = x1 + off + w / 2; z = B.rng.range(z0 - 60, z1 + 60) }
    B.deco(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, 'facade', { c: B.rng.pick([0x9a968c, 0x8a8a92, 0xa89a88, 0x7e8890]) })
  }
}
