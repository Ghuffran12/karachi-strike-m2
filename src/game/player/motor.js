// Kinematic body mover shared by the player (headless / fallback), zombies, NPCs, animals and bots.
// Body fields used: x,y,z,vx,vy,vz,r,h,grounded.  Collision = circle vs AABBs, stairs/curbs via STEP_H.
import { STEP_H } from '../engine/math.js'

export const GRAVITY = 22
const _p = { x: 0, z: 0, hit: false }

/**
 * @param wx,wz  desired horizontal velocity (m/s)
 * @returns true if the body was blocked by geometry this step
 */
export function stepBody(map, b, wx, wz, dt, o = {}) {
  const acc = b.grounded ? (o.accel ?? 30) : (o.airAccel ?? 9)
  const dv = acc * dt
  b.vx += Math.max(-dv, Math.min(dv, wx - b.vx))
  b.vz += Math.max(-dv, Math.min(dv, wz - b.vz))

  const dx = b.vx * dt, dz = b.vz * dt
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.2))
  let blocked = false
  for (let i = 0; i < n; i++) {
    _p.x = b.x + dx / n
    _p.z = b.z + dz / n
    map.pushOut(_p, b.y, b.r, b.h)
    if (_p.hit) blocked = true
    b.x = _p.x
    b.z = _p.z
  }

  if (o.jump && b.grounded) { b.vy = o.jumpV ?? 5.6; b.grounded = false }
  if (!b.grounded || b.vy > 0) b.vy -= GRAVITY * dt
  b.y += b.vy * dt
  const g = map.groundHeight(b.x, b.z, b.r * 0.75, b.y + STEP_H)
  if (b.grounded && b.vy <= 0 && b.y - g <= STEP_H) {
    b.y = g // walk up/down stairs and curbs without hopping
  } else if (b.vy <= 0 && b.y <= g + 0.002) {
    const impact = -b.vy
    b.y = g
    b.vy = 0
    if (!b.grounded && impact > 7) b.landed = impact
    b.grounded = true
  } else if (b.y > g + 0.08) {
    b.grounded = false
  }
  if (b.vy > 0) {
    const c = map.ceilingAbove(b.x, b.z, b.r * 0.8, b.y)
    if (c < b.y + b.h) { b.y = c - b.h; b.vy = 0 }
  }
  return blocked
}
