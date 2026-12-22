// MapBuilder: fluent, data-driven level construction. Produces a BuiltMap (see BuiltMap.js).
// Units are metres, ground is y=0, +Z is south. Everything gameplay relevant is an AABB, so all
// maps are queryable headless (hitscan, AI line of sight, navigation) with zero rendering code.
import { BuiltMap } from './BuiltMap.js'
import { RNG } from '../engine/math.js'
import { addBuilding } from './buildings.js'

const ENV_DEFAULT = 'night'

export class MapBuilder {
  constructor({ name, x0 = -60, z0 = -60, x1 = 60, z1 = 60, seed = 1, env = ENV_DEFAULT, ground = 'asphalt', theme = {} }) {
    this.name = name
    this.bounds = { x0, z0, x1, z1 }
    this.rng = new RNG(seed)
    this.env = env
    this.groundMat = ground
    this.theme = theme
    this.boxes = []
    this.inst = []
    this.lights = []
    this.signs = []
    this.points = {}
    this.zones = {}
    this.meta = {}
    this._lampCount = 0
  }

  // ---------------------------------------------------------------- primitives
  /** Solid axis-aligned box: collision + visual. */
  box(x0, y0, z0, x1, y1, z1, mat = 'concrete', o = {}) {
    if (x1 < x0) [x0, x1] = [x1, x0]
    if (y1 < y0) [y0, y1] = [y1, y0]
    if (z1 < z0) [z0, z1] = [z1, z0]
    const b = { x0, y0, z0, x1, y1, z1, mat }
    if (o.gate) b.gate = o.gate
    if (o.nohit) b.nohit = true
    if (o.ceiling) b.ceiling = true
    if (o.tag) b.tag = o.tag
    this.boxes.push(b)
    if (!o.invisible) {
      this.inst.push({ k: 'box', mat, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, sx: x1 - x0, sy: y1 - y0, sz: z1 - z0, ry: 0, c: o.c ?? null, gate: o.gate || null })
    }
    return b
  }
  boxC(cx, cz, w, d, h, mat = 'concrete', o = {}) {
    const y0 = o.y0 ?? 0
    return this.box(cx - w / 2, y0, cz - d / 2, cx + w / 2, y0 + h, cz + d / 2, mat, o)
  }
  /** Collision only (invisible): boundary fences, trigger blockers. */
  solid(x0, y0, z0, x1, y1, z1, o = {}) {
    return this.box(x0, y0, z0, x1, y1, z1, 'none', { ...o, invisible: true })
  }
  /** Visual only box (no collision). */
  deco(x0, y0, z0, x1, y1, z1, mat = 'concrete', o = {}) {
    if (x1 < x0) [x0, x1] = [x1, x0]
    if (y1 < y0) [y0, y1] = [y1, y0]
    if (z1 < z0) [z0, z1] = [z1, z0]
    this.inst.push({ k: 'box', mat, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, sx: x1 - x0, sy: y1 - y0, sz: z1 - z0, ry: o.ry || 0, c: o.c ?? null, gate: null })
  }
  /** Visual primitive centred at (x,y,z): k = 'box' | 'cyl' | 'sph' | 'cone'. */
  prim(k, x, y, z, sx, sy, sz, mat, o = {}) {
    this.inst.push({ k, mat, x, y, z, sx, sy, sz, ry: o.ry || 0, c: o.c ?? null, gate: null })
  }

  // ---------------------------------------------------------------- walls / rooms / floors
  /** Thin wall rectangle with gaps (doors/windows). gaps: [{at (centre offset along wall), w, h=2.4, sill=0}] */
  seg(x0, z0, x1, z1, y0, H, mat, gaps = [], o = {}) {
    const alongX = x1 - x0 >= z1 - z0
    const lo = alongX ? x0 : z0
    const hi = alongX ? x1 : z1
    const gs = gaps
      .map((g) => ({ a: lo + g.at - g.w / 2, b: lo + g.at + g.w / 2, sill: y0 + (g.sill || 0), top: y0 + (g.sill || 0) + (g.h ?? 2.4) }))
      .sort((p, q) => p.a - q.a)
    let cur = lo
    const put = (a, b, ya, yb) => {
      if (b - a < 0.02 || yb - ya < 0.02) return
      if (alongX) this.box(a, ya, z0, b, yb, z1, mat, o)
      else this.box(x0, ya, a, x1, yb, b, mat, o)
    }
    for (const g of gs) {
      put(cur, Math.max(cur, g.a), y0, y0 + H)
      if (g.sill > y0 + 0.01) put(g.a, g.b, y0, g.sill)
      if (g.top < y0 + H - 0.01) put(g.a, g.b, g.top, y0 + H)
      cur = Math.max(cur, g.b)
    }
    put(cur, hi, y0, y0 + H)
  }

  /** Floor/ceiling slab with rectangular holes (stairwells). */
  slab(x0, z0, x1, z1, y0, y1, mat, holes = [], o = {}) {
    // sweep along X: cut the slab into strips around holes
    const xs = [x0, x1]
    for (const h of holes) xs.push(Math.max(x0, h[0]), Math.min(x1, h[2]))
    xs.sort((a, b) => a - b)
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1]
      if (b - a < 0.02) continue
      const mid = (a + b) / 2
      const hs = holes.filter((h) => mid > h[0] && mid < h[2]).sort((p, q) => p[1] - q[1])
      let cz = z0
      for (const h of hs) {
        if (h[1] > cz) this.box(a, y0, cz, b, y1, Math.min(h[1], z1), mat, o)
        cz = Math.max(cz, h[3])
      }
      if (cz < z1) this.box(a, y0, cz, b, y1, z1, mat, o)
    }
  }

  /** Staircase. dir = direction of ascent ('N' = -z, 'S' = +z, 'E' = +x, 'W' = -x). Origin is the bottom-centre. */
  stairs(x, z, dir, width, yFrom, yTo, mat = 'concrete', { tread = 0.3, rise = 0.2 } = {}) {
    const n = Math.max(2, Math.round((yTo - yFrom) / rise))
    const r = (yTo - yFrom) / n
    for (let i = 0; i < n; i++) {
      const top = yFrom + r * (i + 1)
      const a = i * tread, b = (i + 1) * tread
      if (dir === 'N') this.box(x - width / 2, yFrom, z - b, x + width / 2, top, z - a, mat)
      else if (dir === 'S') this.box(x - width / 2, yFrom, z + a, x + width / 2, top, z + b, mat)
      else if (dir === 'E') this.box(x + a, yFrom, z - width / 2, x + b, top, z + width / 2, mat)
      else this.box(x - b, yFrom, z - width / 2, x - a, top, z + width / 2, mat)
    }
    const len = n * tread
    const rect =
      dir === 'N' ? [x - width / 2, z - len, x + width / 2, z] :
      dir === 'S' ? [x - width / 2, z, x + width / 2, z + len] :
      dir === 'E' ? [x, z - width / 2, x + len, z + width / 2] :
                    [x - len, z - width / 2, x, z + width / 2]
    return { rect, len, n, top: dir === 'N' ? [x, z - len] : dir === 'S' ? [x, z + len] : dir === 'E' ? [x + len, z] : [x - len, z] }
  }

  /** Multi-storey building with real interior (see buildings.js). */
  building(o) { return addBuilding(this, o) }

  /** Solid facade tower (no interior): painted lit windows come from the 'facade' material shader. */
  tower(x0, z0, x1, z1, h, mat = 'facade', o = {}) {
    this.box(x0, 0, z0, x1, h, z1, mat, o)
    if (o.antenna) this.prim('cyl', (x0 + x1) / 2, h + 3, (z0 + z1) / 2, 0.15, 6, 0.15, 'metal')
  }

  // ---------------------------------------------------------------- props
  car(x, z, rot = 0, c = null) {
    const ry = rot
    const col = c ?? this.rng.pick([0x3b4a5c, 0x6b2c2c, 0x8a8a82, 0x2f3e30, 0x5a5a66, 0x7a6a3a])
    const along = Math.abs(Math.cos(ry)) < 0.7 // car long axis along X when rotated ~90deg
    const L = 4.3, W = 1.8
    const ex = along ? L : W, ez = along ? W : L
    this.box(x - ex / 2, 0.25, z - ez / 2, x + ex / 2, 1.0, z + ez / 2, 'car', { c: col })
    const cabX = along ? 2.2 : 1.6, cabZ = along ? 1.6 : 2.2
    this.box(x - cabX / 2, 1.0, z - cabZ / 2, x + cabX / 2, 1.5, z + cabZ / 2, 'glass', { nohit: false })
    this.deco(x - ex / 2, 0.0, z - ez / 2 + 0.1, x + ex / 2, 0.3, z + ez / 2 - 0.1, 'rubber')
  }
  van(x, z, rot = 0, c = null) {
    const col = c ?? this.rng.pick([0xe8e4d8, 0x2f5a8a, 0x8a2f2f, 0xd9a82e])
    const along = Math.abs(Math.cos(rot)) < 0.7
    const L = 5, W = 2
    const ex = along ? L : W, ez = along ? W : L
    this.box(x - ex / 2, 0.3, z - ez / 2, x + ex / 2, 2.3, z + ez / 2, 'car', { c: col })
    this.deco(x - ex / 2, 0.0, z - ez / 2 + 0.1, x + ex / 2, 0.35, z + ez / 2 - 0.1, 'rubber')
  }
  bus(x, z, rot = 0) {
    const along = Math.abs(Math.cos(rot)) < 0.7
    const L = 10, W = 2.5
    const ex = along ? L : W, ez = along ? W : L
    const col = this.rng.pick([0xd24a2a, 0x2a7ad2, 0xe0b020, 0x2aa24a])
    this.box(x - ex / 2, 0.4, z - ez / 2, x + ex / 2, 3.2, z + ez / 2, 'truckart', { c: col })
    this.deco(x - ex / 2, 0.0, z - ez / 2 + 0.1, x + ex / 2, 0.45, z + ez / 2 - 0.1, 'rubber')
    this.deco(x - ex / 2, 3.2, z - ez / 2, x + ex / 2, 3.35, z + ez / 2, 'metal')
  }
  rickshaw(x, z, rot = 0) {
    const along = Math.abs(Math.cos(rot)) < 0.7
    const L = 2.8, W = 1.3
    const ex = along ? L : W, ez = along ? W : L
    this.box(x - ex / 2, 0.2, z - ez / 2, x + ex / 2, 1.2, z + ez / 2, 'rickshaw')
    this.deco(x - ex / 2 + 0.05, 1.2, z - ez / 2 + 0.05, x + ex / 2 - 0.05, 1.5, z + ez / 2 - 0.05, 'canvas')
  }
  bike(x, z, rot = 0) {
    const along = Math.abs(Math.cos(rot)) < 0.7
    const ex = along ? 1.9 : 0.6, ez = along ? 0.6 : 1.9
    this.box(x - ex / 2, 0.15, z - ez / 2, x + ex / 2, 1.0, z + ez / 2, 'bike', { c: this.rng.pick([0x222222, 0x8a1f1f, 0x1f3a8a]) })
  }
  barrel(x, z, c = null) {
    this.prim('cyl', x, 0.5, z, 0.6, 1.0, 0.6, 'barrel', { c })
    this.solid(x - 0.3, 0, z - 0.3, x + 0.3, 1.0, z + 0.3)
  }
  crate(x, z, s = 1, y0 = 0) {
    this.box(x - s / 2, y0, z - s / 2, x + s / 2, y0 + s, z + s / 2, 'wood')
  }
  container(x, z, rot = 0, y0 = 0) {
    const along = Math.abs(Math.cos(rot)) > 0.7
    const L = 6, W = 2.4
    const ex = along ? L : W, ez = along ? W : L
    this.box(x - ex / 2, y0, z - ez / 2, x + ex / 2, y0 + 2.6, z + ez / 2, 'container', { c: this.rng.pick([0x9a3b2a, 0x2a5f9a, 0x3a7a4a, 0xb8892a, 0x6a6a6a]) })
  }
  tree(x, z, s = 1) {
    this.prim('cyl', x, 1.2 * s, z, 0.35 * s, 2.4 * s, 0.35 * s, 'wood')
    this.prim('sph', x, 3.4 * s, z, 2.6 * s, 2.2 * s, 2.6 * s, 'foliage')
    this.prim('sph', x + 0.5 * s, 4.0 * s, z - 0.3 * s, 1.8 * s, 1.6 * s, 1.8 * s, 'foliage')
    this.solid(x - 0.2 * s, 0, z - 0.2 * s, x + 0.2 * s, 3, z + 0.2 * s)
  }
  bench(x, z, rot = 0) {
    const along = Math.abs(Math.cos(rot)) > 0.7
    const ex = along ? 1.8 : 0.5, ez = along ? 0.5 : 1.8
    this.box(x - ex / 2, 0.0, z - ez / 2, x + ex / 2, 0.5, z + ez / 2, 'wood')
  }
  barrier(x, z, along = 'x', len = 3) {
    if (along === 'x') this.box(x - len / 2, 0, z - 0.3, x + len / 2, 1.0, z + 0.3, 'barrier')
    else this.box(x - 0.3, 0, z - len / 2, x + 0.3, 1.0, z + len / 2, 'barrier')
  }
  /** Street lamp: pole + emissive head + light entry (the light rig activates the nearest few). */
  lamp(x, z, { h = 5.2, color = '#ffc977', flicker = null, dir = 0 } = {}) {
    this.prim('cyl', x, h / 2, z, 0.16, h, 0.16, 'metal')
    this.prim('box', x + Math.sin(dir) * 0.5, h, z + Math.cos(dir) * 0.5, 0.9, 0.14, 0.34, 'lampglow')
    this.solid(x - 0.1, 0, z - 0.1, x + 0.1, h, z + 0.1)
    this.light(x + Math.sin(dir) * 0.5, h - 0.2, z + Math.cos(dir) * 0.5, { color, intensity: 38, distance: 24, flicker: flicker ?? this.rng.chance(0.35), street: true })
    this._lampCount++
  }
  light(x, y, z, { color = '#ffd9a0', intensity = 10, distance = 12, flicker = false, street = false } = {}) {
    this.lights.push({ x, y, z, color, intensity, distance, flicker, street })
  }
  sign(x, y, z, ry, w, h, text, { bg = '#1a6a3a', fg = '#ffffff', glow = true } = {}) {
    this.signs.push({ x, y, z, ry, w, h, text, bg, fg, glow })
  }
  /** Rolled-down shop shutter / awning decoration on a wall face. */
  shopfront(x0, z0, x1, z1, dir = 'S', { shutter = true, awning = 0xc0392b } = {}) {
    // decorative only, placed flush against the wall facing `dir`
    const alongX = dir === 'N' || dir === 'S'
    const zf = dir === 'S' ? z1 : z0
    const xf = dir === 'E' ? x1 : x0
    if (alongX) {
      this.deco(x0 + 0.4, 0, zf + (dir === 'S' ? 0.02 : -0.12), x1 - 0.4, 2.3, zf + (dir === 'S' ? 0.12 : -0.02), shutter ? 'shutter' : 'metal')
      this.deco(x0 + 0.2, 2.5, zf + (dir === 'S' ? 0 : -1.0), x1 - 0.2, 2.65, zf + (dir === 'S' ? 1.0 : 0), 'canvas', { c: awning })
    } else {
      this.deco(xf + (dir === 'E' ? 0.02 : -0.12), 0, z0 + 0.4, xf + (dir === 'E' ? 0.12 : -0.02), 2.3, z1 - 0.4, shutter ? 'shutter' : 'metal')
      this.deco(xf + (dir === 'E' ? 0 : -1.0), 2.5, z0 + 0.2, xf + (dir === 'E' ? 1.0 : 0), 2.65, z1 - 0.2, 'canvas', { c: awning })
    }
  }
  /** Road strip (visual) with optional centre line. */
  road(x0, z0, x1, z1, { mat = 'asphalt', line = true } = {}) {
    this.deco(x0, 0.0, z0, x1, 0.04, z1, mat)
    if (line) {
      if (x1 - x0 < z1 - z0) {
        const cx = (x0 + x1) / 2
        for (let z = z0 + 2; z < z1 - 3; z += 6) this.deco(cx - 0.08, 0.04, z, cx + 0.08, 0.06, z + 3, 'paint', { c: 0xe8d44a })
      } else {
        const cz = (z0 + z1) / 2
        for (let x = x0 + 2; x < x1 - 3; x += 6) this.deco(x, 0.04, cz - 0.08, x + 3, 0.06, cz + 0.08, 'paint', { c: 0xe8d44a })
      }
    }
  }
  sidewalk(x0, z0, x1, z1) { this.box(x0, 0, z0, x1, 0.16, z1, 'paving') }
  fence(x0, z0, x1, z1, h = 1.8, mat = 'fence') {
    this.box(x0, 0, z0, x1, h, z1, mat, { nohit: false })
  }

  // ---------------------------------------------------------------- metadata
  point(name, x, y, z, yaw = 0) { this.points[name] = { x, y, z, yaw }; return this.points[name] }
  zone(name, x0, z0, x1, z1, y0 = -1, y1 = 99) { this.zones[name] = { x0, z0, x1, z1, y0, y1 }; return this.zones[name] }

  /** Invisible perimeter so nothing leaves the playable area. */
  _perimeter() {
    const { x0, z0, x1, z1 } = this.bounds
    const h = 30, t = 2
    this.solid(x0 - t, 0, z0 - t, x1 + t, h, z0)
    this.solid(x0 - t, 0, z1, x1 + t, h, z1 + t)
    this.solid(x0 - t, 0, z0, x0, h, z1)
    this.solid(x1, 0, z0, x1 + t, h, z1)
    // visible low boundary wall so the edge reads as a wall rather than void
    this.deco(x0, 0, z0 - 0.4, x1, 3, z0, 'barrier')
    this.deco(x0, 0, z1, x1, 3, z1 + 0.4, 'barrier')
    this.deco(x0 - 0.4, 0, z0, x0, 3, z1, 'barrier')
    this.deco(x1, 0, z0, x1 + 0.4, 3, z1, 'barrier')
  }

  build() {
    this._perimeter()
    return new BuiltMap({
      name: this.name,
      bounds: this.bounds,
      boxes: this.boxes,
      instances: this.inst,
      lights: this.lights,
      signs: this.signs,
      points: this.points,
      zones: this.zones,
      env: this.env,
      groundMat: this.groundMat,
      theme: this.theme,
      meta: this.meta,
    })
  }
}
