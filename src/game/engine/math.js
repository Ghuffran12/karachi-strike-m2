// Core math helpers. Pure JS (no three.js) so the whole engine runs headless in Node tests.
//
// CONVENTIONS (used everywhere):
//   +X = east, +Z = south, +Y = up.  "North" = -Z.
//   yaw 0 faces -Z (north). forward(yaw) = (-sin yaw, -cos yaw). Positive yaw turns left (counter-clockwise from above).
//   Humanoid models face local -Z, so three.js rotation.y = yaw works directly.

export const TAU = Math.PI * 2
export const STEP_H = 0.45 // max single step any agent climbs (stairs rise 0.2, curbs 0.16); jumping clears ~1.1 m
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const lerp = (a, b, t) => a + (b - a) * t
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt))
export const smoothstep = (t) => t * t * (3 - 2 * t)
export const saturate = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)

export function wrapAngle(a) {
  a = (a + Math.PI) % TAU
  if (a < 0) a += TAU
  return a - Math.PI
}
export const angleDiff = (from, to) => wrapAngle(to - from)
export const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * t
export const fwdX = (yaw) => -Math.sin(yaw)
export const fwdZ = (yaw) => -Math.cos(yaw)
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz)
export const dist2D = (ax, az, bx, bz) => Math.hypot(bx - ax, bz - az)
export const dist3D = (ax, ay, az, bx, by, bz) => Math.hypot(bx - ax, by - ay, bz - az)

export function hashString(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class RNG {
  constructor(seed = 1) {
    this.f = mulberry32(seed)
  }
  next() { return this.f() }
  range(a, b) { return a + (b - a) * this.f() }
  int(a, b) { return Math.floor(this.range(a, b + 1)) }
  chance(p) { return this.f() < p }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)] }
  sign() { return this.f() < 0.5 ? -1 : 1 }
}

// ---------- Ray / shape intersection (all return distance t >= 0, or -1 for a miss) ----------

/** Ray vs axis-aligned box {x0,y0,z0,x1,y1,z1}. Optional out={nx,ny,nz} receives the hit normal. */
export function rayBox(ox, oy, oz, dx, dy, dz, b, maxT = Infinity, out = null) {
  let tmin = 0
  let tmax = maxT
  let nx = 0, ny = 0, nz = 0
  // X slab
  if (Math.abs(dx) < 1e-9) {
    if (ox < b.x0 || ox > b.x1) return -1
  } else {
    let t1 = (b.x0 - ox) / dx, t2 = (b.x1 - ox) / dx, s = -1
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; s = 1 }
    if (t1 > tmin) { tmin = t1; nx = s; ny = 0; nz = 0 }
    if (t2 < tmax) tmax = t2
    if (tmin > tmax) return -1
  }
  if (Math.abs(dy) < 1e-9) {
    if (oy < b.y0 || oy > b.y1) return -1
  } else {
    let t1 = (b.y0 - oy) / dy, t2 = (b.y1 - oy) / dy, s = -1
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; s = 1 }
    if (t1 > tmin) { tmin = t1; nx = 0; ny = s; nz = 0 }
    if (t2 < tmax) tmax = t2
    if (tmin > tmax) return -1
  }
  if (Math.abs(dz) < 1e-9) {
    if (oz < b.z0 || oz > b.z1) return -1
  } else {
    let t1 = (b.z0 - oz) / dz, t2 = (b.z1 - oz) / dz, s = -1
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; s = 1 }
    if (t1 > tmin) { tmin = t1; nx = 0; ny = 0; nz = s }
    if (t2 < tmax) tmax = t2
    if (tmin > tmax) return -1
  }
  if (out) { out.nx = nx; out.ny = ny; out.nz = nz }
  return tmin
}

export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r, maxT = Infinity) {
  const px = ox - cx, py = oy - cy, pz = oz - cz
  const b = px * dx + py * dy + pz * dz
  const c = px * px + py * py + pz * pz - r * r
  if (c > 0 && b > 0) return -1
  const disc = b * b - c
  if (disc < 0) return -1
  const t = Math.max(0, -b - Math.sqrt(disc))
  return t <= maxT ? t : -1
}

/** Ray vs vertical cylinder (axis = +Y) centred (cx,cz), spanning y0..y1, radius r. */
export function rayVCyl(ox, oy, oz, dx, dy, dz, cx, cz, y0, y1, r, maxT = Infinity) {
  const px = ox - cx, pz = oz - cz
  const a = dx * dx + dz * dz
  let tEnter, tExit
  if (a < 1e-9) {
    if (px * px + pz * pz > r * r) return -1
    tEnter = -Infinity
    tExit = Infinity
  } else {
    const b = px * dx + pz * dz
    const c = px * px + pz * pz - r * r
    const disc = b * b - a * c
    if (disc < 0) return -1
    const s = Math.sqrt(disc)
    tEnter = (-b - s) / a
    tExit = (-b + s) / a
  }
  if (Math.abs(dy) < 1e-9) {
    if (oy < y0 || oy > y1) return -1
  } else {
    let t1 = (y0 - oy) / dy, t2 = (y1 - oy) / dy
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t }
    if (t1 > tEnter) tEnter = t1
    if (t2 < tExit) tExit = t2
  }
  if (tEnter > tExit || tExit < 0) return -1
  const t = Math.max(0, tEnter)
  return t <= maxT ? t : -1
}

export function circleBoxOverlap(cx, cz, r, b) {
  const qx = cx < b.x0 ? b.x0 : cx > b.x1 ? b.x1 : cx
  const qz = cz < b.z0 ? b.z0 : cz > b.z1 ? b.z1 : cz
  const dx = cx - qx, dz = cz - qz
  return dx * dx + dz * dz < r * r
}

export function pointInBoxXZ(x, z, b) {
  return x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1
}
