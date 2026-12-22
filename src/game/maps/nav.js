// Layered 2.5D navigation grid: every XZ cell can hold several walkable surfaces (ground, floors, stair
// landings, roofs). Supports multi-storey buildings. Provides A* (single agent), Dijkstra flow fields
// (one field steers a whole horde) and cheap queries. Pure JS, runs headless.
import { circleBoxOverlap, pointInBoxXZ, STEP_H } from '../engine/math.js'
export { STEP_H }
const EDGE_DY = 0.9 // max height difference between adjacent nav nodes (stairs: up to 0.8 per 1 m cell)
const FLAT_DY = 0.4 // edges steeper than this are validated by simulated walking (_climbOK)
const K = 5 // max walkable layers per column
const DX = [1, -1, 0, 0, 1, 1, -1, -1]
const DZ = [0, 0, 1, -1, 1, -1, 1, -1]

class MinHeap {
  constructor() { this.ids = []; this.keys = [] }
  get size() { return this.ids.length }
  clear() { this.ids.length = 0; this.keys.length = 0 }
  push(id, key) {
    const ids = this.ids, keys = this.keys
    let i = ids.length
    ids.push(id); keys.push(key)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (keys[p] <= key) break
      ids[i] = ids[p]; keys[i] = keys[p]; i = p
    }
    ids[i] = id; keys[i] = key
  }
  pop() {
    const ids = this.ids, keys = this.keys
    const top = ids[0]
    const lid = ids.pop(), lk = keys.pop()
    const n = ids.length
    if (n > 0) {
      let i = 0
      for (;;) {
        let c = i * 2 + 1
        if (c >= n) break
        if (c + 1 < n && keys[c + 1] < keys[c]) c++
        if (keys[c] >= lk) break
        ids[i] = ids[c]; keys[i] = keys[c]; i = c
      }
      ids[i] = lid; keys[i] = lk
    }
    return top
  }
}

export class NavGrid {
  constructor(map, { cell = 1, r = 0.25, h = 1.8 } = {}) {
    this.map = map
    this.cell = cell
    this.r = r
    this.h = h
    const b = map.bounds
    this.x0 = b.x0
    this.z0 = b.z0
    this.gx = Math.ceil((b.x1 - b.x0) / cell)
    this.gz = Math.ceil((b.z1 - b.z0) / cell)
    this.cols = this.gx * this.gz
    this.n = this.cols * K
    this.y = new Float32Array(this.n).fill(NaN)
    this.g = new Float32Array(this.n)
    this.parent = new Int32Array(this.n)
    this.seen = new Int32Array(this.n)
    this.closed = new Int32Array(this.n)
    this.stamp = 0
    this.version = 0
    this._fillId = 0
    this._done = new Int32Array(this.n)
    this.heap = new MinHeap()
    this._list = []
    this._nb = new Int32Array(8)
    this._nc = new Float32Array(8)
    for (let c = 0; c < this.cols; c++) this._buildColumn(c)
    this.walkable = 0
    for (let i = 0; i < this.n; i++) if (this.y[i] === this.y[i]) this.walkable++
  }

  _buildColumn(c) {
    const ix = c % this.gx
    const iz = (c / this.gx) | 0
    const x = this.x0 + (ix + 0.5) * this.cell
    const z = this.z0 + (iz + 0.5) * this.cell
    const r = this.r
    const list = this._list
    const map = this.map
    // gates that are closed count as solid (they are in map.boxes with removed=false)
    map.collect(x - r, z - r, x + r, z + r, list)
    const cands = [0]
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      if (b.y1 > 0.05 && b.y1 < 60 && pointInBoxXZ(x, z, b)) cands.push(b.y1)
    }
    cands.sort((a, b) => a - b)
    const base = c * K
    for (let k = 0; k < K; k++) this.y[base + k] = NaN
    let m = 0
    let last = -9
    for (const y of cands) {
      if (y - last < 0.05) continue
      last = y
      let ok = true
      for (let i = 0; i < list.length && ok; i++) {
        const b = list[i]
        // buried inside a box?
        if (b.y0 < y - 0.02 && b.y1 > y + 0.02 && pointInBoxXZ(x, z, b)) ok = false
        // blocked by something taller than a step, below head height
        else if (b.y1 > y + STEP_H && b.y0 < y + this.h && circleBoxOverlap(x, z, r, b)) ok = false
      }
      if (ok && m < K) this.y[base + m++] = y
    }
  }

  /** Recompute columns touching an XZ rectangle (after a gate opens/closes). */
  refresh(x0, z0, x1, z1) {
    const ix0 = Math.max(0, Math.floor((x0 - this.x0) / this.cell) - 1)
    const ix1 = Math.min(this.gx - 1, Math.floor((x1 - this.x0) / this.cell) + 1)
    const iz0 = Math.max(0, Math.floor((z0 - this.z0) / this.cell) - 1)
    const iz1 = Math.min(this.gz - 1, Math.floor((z1 - this.z0) / this.cell) + 1)
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) this._buildColumn(iz * this.gx + ix)
    this.version++
  }

  // ------------------------------------------------------------------ lookup
  colOf(x, z) {
    let ix = Math.floor((x - this.x0) / this.cell)
    let iz = Math.floor((z - this.z0) / this.cell)
    ix = ix < 0 ? 0 : ix >= this.gx ? this.gx - 1 : ix
    iz = iz < 0 ? 0 : iz >= this.gz ? this.gz - 1 : iz
    return iz * this.gx + ix
  }

  /** Nearest walkable node to a position (prefers same height). Returns -1 if nothing within 3 cells. */
  nodeAt(x, y, z) {
    const ixc = Math.floor((x - this.x0) / this.cell)
    const izc = Math.floor((z - this.z0) / this.cell)
    let best = -1
    let bestScore = 1e9
    for (let rad = 0; rad <= 3; rad++) {
      for (let dz = -rad; dz <= rad; dz++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue
          const ix = ixc + dx, iz = izc + dz
          if (ix < 0 || iz < 0 || ix >= this.gx || iz >= this.gz) continue
          const c = iz * this.gx + ix
          for (let l = 0; l < K; l++) {
            const ny = this.y[c * K + l]
            if (ny !== ny) continue
            const score = Math.abs(ny - y) * 1.2 + rad * 0.9
            if (score < bestScore) { bestScore = score; best = c * K + l }
          }
        }
      }
      if (best >= 0 && bestScore < rad + 0.8) break
    }
    return best
  }

  pos(id, out = {}) {
    const c = (id / K) | 0
    out.x = this.x0 + ((c % this.gx) + 0.5) * this.cell
    out.z = this.z0 + (((c / this.gx) | 0) + 0.5) * this.cell
    out.y = this.y[id]
    return out
  }

  randomNear(x, y, z, radius, rng) {
    for (let t = 0; t < 10; t++) {
      const a = rng.next() * Math.PI * 2
      const d = Math.sqrt(rng.next()) * radius
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      const c = this.colOf(px, pz)
      for (let l = 0; l < K; l++) {
        const ny = this.y[c * K + l]
        if (ny === ny && Math.abs(ny - y) < 1.2) return c * K + l
      }
    }
    return -1
  }

  /** Does the column at (ix,iz) have a node within EDGE_DY of y? */
  _has(ix, iz, y) {
    if (ix < 0 || iz < 0 || ix >= this.gx || iz >= this.gz) return false
    const base = (iz * this.gx + ix) * K
    for (let l = 0; l < K; l++) {
      const ny = this.y[base + l]
      if (ny === ny && Math.abs(ny - y) <= EDGE_DY) return true
    }
    return false
  }

  /** Simulate walking from node a to node b in 0.15 m samples using the real step rule. */
  _climbOK(a, b) {
    const ca = (a / K) | 0, cb = (b / K) | 0
    const ax = this.x0 + ((ca % this.gx) + 0.5) * this.cell, az = this.z0 + (((ca / this.gx) | 0) + 0.5) * this.cell
    const bx = this.x0 + ((cb % this.gx) + 0.5) * this.cell, bz = this.z0 + (((cb / this.gx) | 0) + 0.5) * this.cell
    const ya = this.y[a], yb = this.y[b]
    const len = Math.hypot(bx - ax, bz - az)
    const n = Math.max(2, Math.ceil(len / 0.15))
    let cy = ya
    for (let i = 1; i <= n; i++) {
      const px = ax + ((bx - ax) * i) / n, pz = az + ((bz - az) * i) / n
      const g = this.map.groundHeight(px, pz, 0.12, cy + STEP_H + 0.01)
      if (g - cy > STEP_H) return false
      cy = g
    }
    return Math.abs(cy - yb) < 0.25
  }

  /** Fill this._nb / this._nc with neighbour ids and step costs; returns count. */
  _nbrs(id) {
    const c = (id / K) | 0
    const ix = c % this.gx
    const iz = (c / this.gx) | 0
    const y = this.y[id]
    let m = 0
    for (let d = 0; d < 8; d++) {
      const nx = ix + DX[d], nz = iz + DZ[d]
      if (nx < 0 || nz < 0 || nx >= this.gx || nz >= this.gz) continue
      const base = (nz * this.gx + nx) * K
      let best = -1, bestDy = 1e9
      for (let l = 0; l < K; l++) {
        const ny = this.y[base + l]
        if (ny !== ny) continue
        const dy = Math.abs(ny - y)
        if (dy <= EDGE_DY && dy < bestDy) { best = base + l; bestDy = dy }
      }
      if (best < 0) continue
      if (bestDy > FLAT_DY && !this._climbOK(id, best)) continue
      if (d >= 4 && (!this._has(ix + DX[d], iz, y) || !this._has(ix, iz + DZ[d], y))) continue
      this._nb[m] = best
      this._nc[m] = (d < 4 ? 1 : 1.4142) + bestDy * 0.6
      m++
    }
    return m
  }

  // ------------------------------------------------------------------ A*
  /** Returns an array of node ids from `from` to `to` (inclusive) or null. */
  path(from, to, maxExpand = 12000) {
    if (from < 0 || to < 0) return null
    if (from === to) return [from]
    const st = ++this.stamp
    const { heap, g, parent, seen, closed } = this
    heap.clear()
    const tx = this.pos(to, {})
    const hx = (id) => {
      const c = (id / K) | 0
      const dx = Math.abs(this.x0 + ((c % this.gx) + 0.5) * this.cell - tx.x)
      const dz = Math.abs(this.z0 + (((c / this.gx) | 0) + 0.5) * this.cell - tx.z)
      return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz) + Math.abs(this.y[id] - tx.y) * 0.6
    }
    g[from] = 0; parent[from] = -1; seen[from] = st
    heap.push(from, hx(from))
    let expanded = 0
    while (heap.size && expanded++ < maxExpand) {
      const cur = heap.pop()
      if (closed[cur] === st) continue
      closed[cur] = st
      if (cur === to) {
        const out = []
        for (let n = cur; n >= 0; n = parent[n]) out.push(n)
        return out.reverse()
      }
      const m = this._nbrs(cur)
      for (let i = 0; i < m; i++) {
        const nb = this._nb[i]
        if (closed[nb] === st) continue
        const ng = g[cur] + this._nc[i]
        if (seen[nb] !== st || ng < g[nb]) {
          seen[nb] = st; g[nb] = ng; parent[nb] = cur
          heap.push(nb, ng + hx(nb))
        }
      }
    }
    return null
  }

  /** Straight walk between two points follows nav surfaces? (samples every 0.5 m) */
  lineWalkable(ax, ay, az, bx, bz) {
    const dx = bx - ax, dz = bz - az
    const len = Math.hypot(dx, dz)
    const n = Math.max(1, Math.ceil(len / 0.5))
    let cy = ay
    for (let i = 1; i <= n; i++) {
      const px = ax + (dx * i) / n, pz = az + (dz * i) / n
      const c = this.colOf(px, pz)
      let by = NaN, bd = 1e9
      for (let l = 0; l < K; l++) {
        const ny = this.y[c * K + l]
        if (ny !== ny) continue
        const dd = Math.abs(ny - cy)
        if (dd <= EDGE_DY && dd < bd) { bd = dd; by = ny }
      }
      if (by !== by) return false
      cy = by
    }
    return true
  }

  /** Convert node path to smoothed waypoints [{x,y,z}] */
  smooth(ids) {
    if (!ids) return null
    const pts = ids.map((id) => this.pos(id, {}))
    if (pts.length <= 2) return pts
    const out = [pts[0]]
    let i = 0
    while (i < pts.length - 1) {
      let j = pts.length - 1
      while (j > i + 1 && !this.lineWalkable(pts[i].x, pts[i].y, pts[i].z, pts[j].x, pts[j].z)) j--
      out.push(pts[j])
      i = j
    }
    return out
  }

  findPath(ax, ay, az, bx, by, bz) {
    return this.smooth(this.path(this.nodeAt(ax, ay, az), this.nodeAt(bx, by, bz)))
  }

  // ------------------------------------------------------------------ flow field
  newFlow() { return { cost: new Float32Array(this.n), stamp: new Int32Array(this.n), cur: 0, target: -1, version: -1 } }

  /** Dijkstra outwards from `target` up to maxCost. One field steers any number of agents. */
  fillFlow(f, target, maxCost = 60) {
    f.cur++
    f.target = target
    f.version = this.version
    if (target < 0) return f
    const { heap } = this
    const done = this._done
    const id = ++this._fillId // one scratch array serves every flow: each fill gets a fresh stamp
    heap.clear()
    f.cost[target] = 0
    f.stamp[target] = f.cur
    heap.push(target, 0)
    while (heap.size) {
      const cur = heap.pop()
      if (done[cur] === id) continue
      done[cur] = id
      const cc = f.cost[cur]
      if (cc > maxCost) continue
      const m = this._nbrs(cur)
      for (let i = 0; i < m; i++) {
        const nb = this._nb[i]
        const nc = cc + this._nc[i]
        if (f.stamp[nb] !== f.cur || nc < f.cost[nb]) {
          f.stamp[nb] = f.cur
          f.cost[nb] = nc
          heap.push(nb, nc)
        }
      }
    }
    return f
  }

  /**
   * A random node covered by flow field `f` whose cost lies in [lo, hi] and that passes `ok(x,y,z,cost)`.
   * Used to place wave spawns a fixed walking distance from the player instead of at far map edges.
   */
  sampleFlow(f, lo, hi, rng, ok = null, tries = 120) {
    if (f.target < 0) return null
    const q = this._q || (this._q = {})
    const t = this.pos(f.target, {})
    for (let k = 0; k < tries; k++) {
      // probe an annulus around the target, then test every layer of that column against the field
      const a = rng.next() * Math.PI * 2, r = lo * 0.45 + rng.next() * (hi - lo * 0.45)
      const c = this.colOf(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r)
      const l0 = Math.floor(rng.next() * K)
      for (let j = 0; j < K; j++) {
        const id = c * K + ((l0 + j) % K)
        if (this.y[id] !== this.y[id] || f.stamp[id] !== f.cur) continue
        const cost = f.cost[id]
        if (cost < lo || cost > hi) continue
        this.pos(id, q)
        if (ok && !ok(q.x, q.y, q.z, cost)) continue
        return { id, x: q.x, y: q.y, z: q.z, cost }
      }
    }
    return null
  }

  /** Best next node (lowest cost) from `id`, or -1 if the field does not cover it. */
  flowNext(f, id) {
    if (id < 0 || f.stamp[id] !== f.cur) return -1
    let best = -1, bc = f.cost[id]
    const m = this._nbrs(id)
    const nb = this._nb.slice(0, m)
    for (let i = 0; i < m; i++) {
      const n = nb[i]
      if (f.stamp[n] === f.cur && f.cost[n] < bc) { bc = f.cost[n]; best = n }
    }
    return best
  }
  flowCost(f, id) { return id >= 0 && f.stamp[id] === f.cur ? f.cost[id] : Infinity }

  /** BFS reachability set from a node (for map validation). */
  reachable(from, maxExpand = 1e9) {
    const seen = new Uint8Array(this.n)
    const q = [from]
    seen[from] = 1
    let h = 0
    while (h < q.length && h < maxExpand) {
      const cur = q[h++]
      const m = this._nbrs(cur)
      for (let i = 0; i < m; i++) { const nb = this._nb[i]; if (!seen[nb]) { seen[nb] = 1; q.push(nb) } }
    }
    return seen
  }
}

export function buildNav(map, opts) {
  map.nav = new NavGrid(map, opts)
  return map.nav
}
