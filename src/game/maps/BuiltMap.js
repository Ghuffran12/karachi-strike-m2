// BuiltMap: immutable-ish result of MapBuilder.build(). Holds geometry + a spatial hash for fast queries.
// Everything gameplay-relevant (AI, hitscan, player collision) uses these AABB queries, so it runs headless.
import { rayBox, circleBoxOverlap, pointInBoxXZ, STEP_H } from '../engine/math.js'

const CELL = 4

export class BuiltMap {
  constructor(data) {
    Object.assign(this, data)
    this._buildIndex()
    this.nav = null // set by buildNav(map)
    this._tmpOut = { nx: 0, ny: 0, nz: 0 }
  }

  _buildIndex() {
    const { x0, z0, x1, z1 } = this.bounds
    this.gx = Math.max(1, Math.ceil((x1 - x0) / CELL))
    this.gz = Math.max(1, Math.ceil((z1 - z0) / CELL))
    this.grid = Array.from({ length: this.gx * this.gz }, () => [])
    this.stamp = new Int32Array(this.boxes.length)
    this.stampN = 0
    this.boxes.forEach((b, i) => {
      b.i = i
      const [ix0, iz0] = this._cell(b.x0, b.z0)
      const [ix1, iz1] = this._cell(b.x1, b.z1)
      for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) this.grid[iz * this.gx + ix].push(i)
    })
  }

  _cell(x, z) {
    const { x0, z0 } = this.bounds
    let ix = Math.floor((x - x0) / CELL)
    let iz = Math.floor((z - z0) / CELL)
    ix = ix < 0 ? 0 : ix >= this.gx ? this.gx - 1 : ix
    iz = iz < 0 ? 0 : iz >= this.gz ? this.gz - 1 : iz
    return [ix, iz]
  }

  /** Fill `out` with live (not removed) boxes whose XZ footprint overlaps the rectangle. */
  collect(ax0, az0, ax1, az1, out) {
    out.length = 0
    const [ix0, iz0] = this._cell(ax0, az0)
    const [ix1, iz1] = this._cell(ax1, az1)
    const n = ++this.stampN
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const cell = this.grid[iz * this.gx + ix]
        for (let k = 0; k < cell.length; k++) {
          const i = cell[k]
          if (this.stamp[i] === n) continue
          this.stamp[i] = n
          const b = this.boxes[i]
          if (b.removed) continue
          if (b.x1 < ax0 || b.x0 > ax1 || b.z1 < az0 || b.z0 > az1) continue
          out.push(b)
        }
      }
    }
    return out
  }

  /**
   * Closest solid hit along a ray (dir must be normalised). Returns {t, box, nx,ny,nz} or null.
   * Uses a 2D grid DDA so long shots stay cheap.
   */
  raycast(ox, oy, oz, dx, dy, dz, maxT = 100, hit = {}) {
    const { x0, z0 } = this.bounds
    let ix = Math.floor((ox - x0) / CELL)
    let iz = Math.floor((oz - z0) / CELL)
    const stepX = dx > 0 ? 1 : -1
    const stepZ = dz > 0 ? 1 : -1
    const tDeltaX = Math.abs(dx) < 1e-9 ? Infinity : CELL / Math.abs(dx)
    const tDeltaZ = Math.abs(dz) < 1e-9 ? Infinity : CELL / Math.abs(dz)
    const nextX = x0 + (ix + (stepX > 0 ? 1 : 0)) * CELL
    const nextZ = z0 + (iz + (stepZ > 0 ? 1 : 0)) * CELL
    let tMaxX = Math.abs(dx) < 1e-9 ? Infinity : (nextX - ox) / dx
    let tMaxZ = Math.abs(dz) < 1e-9 ? Infinity : (nextZ - oz) / dz
    let bestT = maxT
    let best = null
    const n = ++this.stampN
    const out = this._tmpOut
    let guard = 0
    while (guard++ < 400) {
      if (ix >= 0 && ix < this.gx && iz >= 0 && iz < this.gz) {
        const cell = this.grid[iz * this.gx + ix]
        for (let k = 0; k < cell.length; k++) {
          const i = cell[k]
          if (this.stamp[i] === n) continue
          this.stamp[i] = n
          const b = this.boxes[i]
          if (b.removed || b.nohit) continue
          const t = rayBox(ox, oy, oz, dx, dy, dz, b, bestT, out)
          if (t >= 0 && t < bestT) {
            bestT = t
            best = b
            hit.nx = out.nx; hit.ny = out.ny; hit.nz = out.nz
          }
        }
      } else if ((ix < 0 && stepX < 0) || (ix >= this.gx && stepX > 0) || (iz < 0 && stepZ < 0) || (iz >= this.gz && stepZ > 0)) {
        break
      }
      const tNext = Math.min(tMaxX, tMaxZ)
      if (best && bestT <= tNext) break
      if (tNext > bestT) break
      if (tMaxX < tMaxZ) { ix += stepX; tMaxX += tDeltaX } else { iz += stepZ; tMaxZ += tDeltaZ }
      if (tNext === Infinity) break
    }
    if (!best) return null
    hit.t = bestT
    hit.box = best
    return hit
  }

  /** True if the straight segment a->b is free of solids (used for line of sight). */
  lineClear(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az
    const len = Math.hypot(dx, dy, dz)
    if (len < 1e-4) return true
    return !this.raycast(ax, ay, az, dx / len, dy / len, dz / len, len - 0.05, {})
  }

  /** Highest standable surface under a circle (r may be 0) not higher than yMax. Ground is y=0. */
  groundHeight(x, z, r, yMax) {
    let g = 0
    const list = (this._gl ||= [])
    this.collect(x - r, z - r, x + r, z + r, list)
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      if (b.y1 > yMax || b.y1 <= g) continue
      if (r > 0 ? circleBoxOverlap(x, z, r, b) : pointInBoxXZ(x, z, b)) g = b.y1
    }
    return g
  }

  /** Material of the surface under a point (used for footstep sounds). */
  surfaceMat(x, y, z) {
    const list = (this._sl ||= [])
    this.collect(x - 0.1, z - 0.1, x + 0.1, z + 0.1, list)
    let best = null, top = -1
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      if (b.y1 <= y + 0.5 && b.y1 > top && pointInBoxXZ(x, z, b)) { top = b.y1; best = b }
    }
    return best ? best.mat : this.groundMat || 'ground'
  }

  /** Does a vertical cylinder (feet y, height h) overlap any solid? */
  overlapsSolid(x, y, z, r, h, yClear = 0.02) {
    const list = (this._ol ||= [])
    this.collect(x - r, z - r, x + r, z + r, list)
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      if (b.y1 > y + yClear && b.y0 < y + h && circleBoxOverlap(x, z, r, b)) return true
    }
    return false
  }

  /**
   * Push a circle out of solids that block between (y+stepH) and (y+h). Mutates and returns `p` ({x,z}).
   * Returns p.hit = true when a correction was applied.
   */
  pushOut(p, y, r, h, stepH = STEP_H) {
    const list = (this._pl ||= [])
    p.hit = false
    for (let iter = 0; iter < 3; iter++) {
      this.collect(p.x - r, p.z - r, p.x + r, p.z + r, list)
      let moved = false
      for (let i = 0; i < list.length; i++) {
        const b = list[i]
        if (b.y1 <= y + stepH || b.y0 >= y + h) continue
        const qx = p.x < b.x0 ? b.x0 : p.x > b.x1 ? b.x1 : p.x
        const qz = p.z < b.z0 ? b.z0 : p.z > b.z1 ? b.z1 : p.z
        let dx = p.x - qx, dz = p.z - qz
        const d2 = dx * dx + dz * dz
        if (d2 >= r * r) continue
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2)
          p.x += (dx / d) * (r - d)
          p.z += (dz / d) * (r - d)
        } else {
          // centre inside the box: escape through the nearest face
          const l = p.x - b.x0, rr = b.x1 - p.x, t = p.z - b.z0, bt = b.z1 - p.z
          const m = Math.min(l, rr, t, bt)
          if (m === l) p.x = b.x0 - r
          else if (m === rr) p.x = b.x1 + r
          else if (m === t) p.z = b.z0 - r
          else p.z = b.z1 + r
        }
        moved = true
        p.hit = true
      }
      if (!moved) break
    }
    return p
  }

  /** Lowest ceiling-ish box bottom above head level (y0 >= y+0.9) overlapping the circle, else Infinity. */
  ceilingAbove(x, z, r, y) {
    const list = (this._cl ||= [])
    this.collect(x - r, z - r, x + r, z + r, list)
    let c = Infinity
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      if (b.y0 >= y + 0.9 && b.y0 < c && circleBoxOverlap(x, z, r, b)) c = b.y0
    }
    return c
  }

  pointList(prefix) {
    const out = []
    for (const k of Object.keys(this.points)) if (k.startsWith(prefix)) out.push(this.points[k])
    return out
  }

  inZone(name, x, z, y = 0) {
    const q = this.zones[name]
    return !!q && x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && y >= q.y0 - 0.5 && y <= q.y1
  }

  /** True if something solid is directly overhead (roof/ceiling within 14m). */
  isIndoors(x, y, z) {
    return !!this.raycast(x, y + 1.7, z, 0, 1, 0, 14, {})
  }

  setGateOpen(id, open) {
    let n = 0
    for (const b of this.boxes) if (b.gate === id) { b.removed = open; n++ }
    this.version = (this.version || 0) + 1
    return n
  }

  point(name) {
    const p = this.points[name]
    if (!p) throw new Error(`Map "${this.name}" has no point "${name}"`)
    return p
  }
}
