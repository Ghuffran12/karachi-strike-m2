// Multi-storey building generator with a real, walkable interior.
// Works in a LOCAL frame (u = long axis, v = short axis) and maps to world, so one code path serves both
// orientations. Guarantees: every floor (and optionally the roof) is reachable from the entrance by stairs
// whose bottom landing and top landing are free space, and every room door is >= 1.6 m wide.
//
// o: { x0,z0,x1,z1, floors=1, fh=3.2, t=0.3, mat, inner, floorMat, roofMat, entrance:{side,at,w}|null,
//      extraDoors:[{side,at,w}], layout:'corridor'|'open', roofAccess, parapet, maxLights, lightColor, winSpacing }
// returns { rooms:[{x,z,y,floor}], stairs:[...], floors, fh, doors, box, stairBottom:[{x,z,y}] }

const TREAD = 0.3
const RISE = 0.2

export function addBuilding(B, o) {
  const { x0, z0, x1, z1 } = o
  const floors = o.floors || 1
  const fh = o.fh || 3.2
  const t = o.t || 0.3
  const mat = o.mat || 'brick'
  const inner = o.inner || 'plaster'
  const w = x1 - x0, d = z1 - z0
  const alongX = w >= d
  const u0 = alongX ? x0 : z0, u1 = alongX ? x1 : z1
  const v0 = alongX ? z0 : x0, v1 = alongX ? z1 : x1
  const L = u1 - u0, D = v1 - v0
  const needStairs = floors > 1 || !!o.roofAccess
  const layout = o.layout === 'open' || (needStairs && D < 12) || L < 12 ? 'open' : 'corridor'
  const rect = (a, b, c, e) => (alongX ? [a, b, c, e] : [b, a, e, c])
  const SEG = (a, b, c, e, y, H, m, gaps, op) => B.seg(...rect(a, b, c, e), y, H, m, gaps, op)
  const wx = (u, v) => (alongX ? u : v)
  const wz = (u, v) => (alongX ? v : u)
  const DIR = alongX ? { N: 'N', S: 'S', E: 'E', W: 'W' } : { N: 'W', S: 'E', E: 'S', W: 'N' }
  const info = { rooms: [], stairs: [], floors, fh, doors: [], stairBottom: [], layout }

  // which local wall does a world side map to
  const WALL = alongX ? { N: 'minV', S: 'maxV', W: 'minU', E: 'maxU' } : { N: 'minU', S: 'maxU', W: 'minV', E: 'maxV' }
  const doorsBy = { minU: [], maxU: [], minV: [], maxV: [] }
  const defaultSide = alongX ? 'E' : 'S'
  const ent = o.entrance === undefined ? { side: defaultSide } : o.entrance
  const wallOffset = (wall) => (wall === 'minU' || wall === 'maxU' ? t : 0) // wall rect starts t after building min for U-walls
  const addDoor = (door) => {
    const wall = WALL[door.side]
    const worldMinOfWall = wall === 'minV' || wall === 'maxV' ? u0 : v0
    const lenAlong = wall === 'minV' || wall === 'maxV' ? L : D
    const at = (door.at ?? lenAlong / 2) - wallOffset(wall)
    doorsBy[wall].push({ at, w: door.w || 2, h: 2.5 })
    info.doors.push({ side: door.side, x: 0, z: 0, at: door.at ?? lenAlong / 2 })
    void worldMinOfWall
  }
  if (ent) addDoor(ent)
  for (const e of o.extraDoors || []) addDoor(e)

  const windows = (len, doors) => {
    const sp = o.winSpacing || 4
    const gs = []
    for (let p = sp / 2 + 0.4; p < len - 1; p += sp) if (!doors.some((q) => Math.abs(q.at - p) < 1.9)) gs.push({ at: p, w: 1.5, sill: 1.0, h: 1.3 })
    return gs
  }

  // ---- stairs geometry (local) ----
  const n = Math.round(fh / RISE)
  const run = n * TREAD
  const sw = 1.8
  // Consecutive flights alternate between two columns so they never stack (headroom!).
  const nFlights = (floors - 1) + (o.roofAccess ? 1 : 0)
  const cols = nFlights >= 2 ? 2 : 1
  const stairGeo = (f) => {
    const col = f % 2
    if (layout === 'corridor') {
      const cv = (v0 + v1) / 2
      const us = u0 + t + 1.3 + col * 2.4
      const vb = cv - 0.6
      return { dir: 'N', u: us, v: vb, hole: [us - sw / 2 - 0.05, vb - run + TREAD, us + sw / 2 + 0.05, vb + 0.05], bottom: [us, vb + 0.7] }
    }
    const vs = col === 0 ? v0 + t + 0.2 + sw / 2 : v1 - t - 0.2 - sw / 2
    const ub = u0 + t + 0.5 + run // bottom at the east end (free floor), flight climbs west, exits sideways onto the slab
    return { dir: 'W', u: ub, v: vs, hole: [ub - run + TREAD, vs - sw / 2 - 0.05, ub + 0.05, vs + sw / 2 + 0.05], bottom: [ub + 0.8, vs] }
  }
  const S = needStairs ? stairGeo(0) : null // (kept for callers that only need to know stairs exist)

  const HW = 5.8 + (cols - 1) * 2.4 // hall length reserved for the staircase(s) (corridor layout)
  for (let f = 0; f < floors; f++) {
    const y = f * fh
    const gMinV = windows(L, doorsBy.minV), gMaxV = windows(L, doorsBy.maxV)
    const gMinU = windows(D - 2 * t, doorsBy.minU), gMaxU = windows(D - 2 * t, doorsBy.maxU)
    const withDoors = (ws, ds) => (f === 0 ? [...ws.filter((q) => !ds.some((e) => Math.abs(e.at - q.at) < 2.2)), ...ds] : ws)
    SEG(u0, v0, u1, v0 + t, y, fh, mat, withDoors(gMinV, doorsBy.minV), o.wallOpts)
    SEG(u0, v1 - t, u1, v1, y, fh, mat, withDoors(gMaxV, doorsBy.maxV), o.wallOpts)
    SEG(u0, v0 + t, u0 + t, v1 - t, y, fh, mat, withDoors(gMinU, doorsBy.minU), o.wallOpts)
    SEG(u1 - t, v0 + t, u1, v1 - t, y, fh, mat, withDoors(gMaxU, doorsBy.maxU), o.wallOpts)

    // upper floor slab with stairwell hole
    if (f > 0) {
      const holes = S ? [rect(...stairGeo(f - 1).hole)] : []
      B.slab(...rect(u0 + t, v0 + t, u1 - t, v1 - t), y - 0.25, y, o.floorMat || 'concrete', holes)
    }
    // stairs up from this floor
    if (S && (f < floors - 1 || o.roofAccess)) {
      const G = stairGeo(f)
      B.stairs(wx(G.u, G.v), wz(G.u, G.v), DIR[G.dir], sw, y, y + fh, o.stairMat || 'concrete', { tread: TREAD, rise: RISE })
      info.stairs.push({ floor: f, hole: rect(...G.hole) })
      info.stairBottom.push({ x: wx(G.bottom[0], G.bottom[1]), z: wz(G.bottom[0], G.bottom[1]), y })
    }

    // interior layout
    if (layout === 'corridor') {
      const cv = (v0 + v1) / 2, cw = 2.2
      const vN = cv - cw / 2, vS = cv + cw / 2
      const ur0 = needStairs ? u0 + t + HW : u0 + t + 0.2
      const nRooms = Math.max(1, Math.floor((u1 - t - ur0) / 4.6))
      const cell = (u1 - t - ur0) / nRooms
      const doorN = [], doorS = []
      for (let i = 0; i < nRooms; i++) {
        const mid = ur0 + cell * (i + 0.5)
        doorN.push({ at: mid - ur0, w: 1.7, h: 2.3 })
        doorS.push({ at: mid - ur0, w: 1.7, h: 2.3 })
      }
      SEG(ur0, vN - 0.12, u1 - t, vN, y, fh, inner, doorN)
      SEG(ur0, vS, u1 - t, vS + 0.12, y, fh, inner, doorS)
      for (let i = 0; i < nRooms; i++) {
        const a = ur0 + cell * i, b = a + cell
        if (i < nRooms - 1) {
          SEG(b - 0.06, v0 + t, b + 0.06, vN - 0.12, y, fh, inner, [])
          SEG(b - 0.06, vS + 0.12, b + 0.06, v1 - t, y, fh, inner, [])
        }
        info.rooms.push({ x: wx((a + b) / 2, (v0 + vN) / 2), z: wz((a + b) / 2, (v0 + vN) / 2), y, floor: f })
        info.rooms.push({ x: wx((a + b) / 2, (vS + v1) / 2), z: wz((a + b) / 2, (vS + v1) / 2), y, floor: f })
      }
      if (needStairs) {
        // close the hall's dead corners so the plan reads as a stair hall
        SEG(u0 + t, v0 + t, ur0 + 0.12, vN - 0.12 + 0.0, y, 0.0001, inner, []) // no-op placeholder keeps symmetry
        info.rooms.push({ x: wx(ur0 - 2.2, cv + 1.6), z: wz(ur0 - 2.2, cv + 1.6), y, floor: f })
        SEG(ur0 - 0.06, v0 + t, ur0 + 0.06, vN - 0.12, y, fh, inner, [])
        SEG(ur0 - 0.06, vS + 0.12, ur0 + 0.06, v1 - t, y, fh, inner, [])
      }
      info.corridor = { u0: u0 + t, u1: u1 - t, v0: vN, v1: vS }
    } else {
      const pu = u0 + Math.max(L * 0.6, needStairs ? run + 6 : 0)
      if (pu < u1 - 4) {
        SEG(pu - 0.06, v0 + t, pu + 0.06, v1 - t, y, fh, inner, [{ at: (D - 2 * t) * 0.5, w: 1.8, h: 2.3 }])
        info.rooms.push({ x: wx((pu + u1) / 2, (v0 + v1) / 2), z: wz((pu + u1) / 2, (v0 + v1) / 2), y, floor: f })
        info.rooms.push({ x: wx((u0 + pu) / 2 + 2, (v0 + v1) / 2 + 1.5), z: wz((u0 + pu) / 2 + 2, (v0 + v1) / 2 + 1.5), y, floor: f })
      } else {
        info.rooms.push({ x: wx((u0 + u1) / 2, (v0 + v1) / 2 + 1.5), z: wz((u0 + u1) / 2, (v0 + v1) / 2 + 1.5), y, floor: f })
      }
    }
    for (const r of info.rooms.filter((q) => q.floor === f).slice(0, o.maxLights ?? 2)) {
      B.light(r.x, y + fh - 0.5, r.z, { color: o.lightColor || '#ffd9a0', intensity: 9, distance: 10, flicker: B.rng.chance(0.3) })
    }
  }

  // roof
  const yt = floors * fh
  const holes = o.roofAccess && S ? [rect(...stairGeo(floors - 1).hole)] : []
  B.slab(x0, z0, x1, z1, yt, yt + 0.3, o.roofMat || 'roof', holes, { ceiling: true })
  if (o.parapet !== false) {
    const ph = typeof o.parapet === 'number' ? o.parapet : 0.9
    const yb = yt + 0.3
    B.box(x0, yb, z0, x1, yb + ph, z0 + 0.25, o.roofMat || 'roof')
    B.box(x0, yb, z1 - 0.25, x1, yb + ph, z1, o.roofMat || 'roof')
    B.box(x0, yb, z0 + 0.25, x0 + 0.25, yb + ph, z1 - 0.25, o.roofMat || 'roof')
    B.box(x1 - 0.25, yb, z0 + 0.25, x1, yb + ph, z1 - 0.25, o.roofMat || 'roof')
  }
  info.box = { x0, z0, x1, z1, top: yt + 0.3 }
  info.opts = { floors, roofAccess: !!o.roofAccess }
  ;(B.meta.buildings ||= []).push(info)
  // world entry point (outside the main door) for convenience
  if (ent) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
    const at = ent.at ?? (ent.side === 'E' || ent.side === 'W' ? d / 2 : w / 2)
    info.entry =
      ent.side === 'E' ? { x: x1 + 1.5, z: z0 + at } :
      ent.side === 'W' ? { x: x0 - 1.5, z: z0 + at } :
      ent.side === 'N' ? { x: x0 + at, z: z0 - 1.5 } :
                         { x: x0 + at, z: z1 + 1.5 }
    void cx; void cz
  }
  return info
}
