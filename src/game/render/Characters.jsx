// Crowd renderer: every humanoid/animal in the world is drawn from four InstancedMeshes (box, sphere, cylinder, glow)
// using a procedural rig, so 100+ animated characters cost a handful of draw calls. Looks are data (colours + accessories).
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Batch } from './batch.js'
import { newPose, POSE_KEYS, poseNpc, posePerson, poseZombie, poseAnimal, resetPose } from './rig.js'
import { WEAPONS } from '../weapons/weaponDefs.js'
import { CHARACTERS, FACTIONS } from '../characters/characterDefs.js'

const M4 = () => new THREE.Matrix4()
const T = M4(), R = M4(), S = M4(), A = M4(), base = M4(), upper = M4(), F1 = M4(), F2 = M4(), W = M4(), tmpEnd = M4()
const Y = new THREE.Vector3(0, 1, 0)
const Q = new THREE.Quaternion()
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3()
const FLAGS = { speed: 0, crouching: false, sprinting: false, pitch: 0, aiming: false, reloading: false, healing: false, firing: false, dead: false }

function put(b, parent, px, py, pz, sx, sy, sz, hex, rx = 0, rz = 0) {
  A.copy(parent).multiply(T.makeTranslation(px, py, pz))
  if (rz) A.multiply(R.makeRotationZ(rz))
  if (rx) A.multiply(R.makeRotationX(rx))
  A.multiply(S.makeScale(sx, sy, sz))
  b.push(A, hex)
}

function limb(B, parent, px, py, pz, ax, az, L1, w1, bx, L2, w2, c1, c2, end) {
  F1.copy(parent).multiply(T.makeTranslation(px, py, pz))
  if (az) F1.multiply(R.makeRotationZ(az))
  if (ax) F1.multiply(R.makeRotationX(ax))
  A.copy(F1).multiply(T.makeTranslation(0, -L1 / 2, 0)).multiply(S.makeScale(w1, L1, w1)); B.box.push(A, c1)
  F2.copy(F1).multiply(T.makeTranslation(0, -L1, 0))
  if (bx) F2.multiply(R.makeRotationX(bx))
  A.copy(F2).multiply(T.makeTranslation(0, -L2 / 2, 0)).multiply(S.makeScale(w2, L2, w2)); B.box.push(A, c2)
  if (end) end.copy(F2).multiply(T.makeTranslation(0, -L2, 0))
}

/** One humanoid. e: {x,y,z,yaw}. L: look. P: smoothed pose. o: {armed, weapon, wide, eye, glow, armor, scale} */
function human(B, e, L, P, o = {}) {
  const sc = (L.scale || 1) * (o.scale || 1) * (P.sc || 1)
  const wide = o.wide || 1
  Q.setFromAxisAngle(Y, e.yaw)
  base.compose(V1.set(e.x, e.y + P.bodyY * sc, e.z), Q, V2.set(sc * wide, sc, sc * (1 + (wide - 1) * 0.5)))
  if (P.pitch) base.multiply(R.makeRotationX(P.pitch))
  // upper body pivots at the hips
  upper.copy(base).multiply(T.makeTranslation(0, 0.93, 0))
  if (P.lean) upper.multiply(R.makeRotationX(P.lean))
  if (P.twist) upper.multiply(R.makeRotationY(P.twist))
  if (P.roll) upper.multiply(R.makeRotationZ(P.roll))
  upper.multiply(T.makeTranslation(0, -0.93, 0))
  const skin = L.skin, top = L.top, bot = L.bottom, shoe = L.shoes ?? 0x222222
  // legs
  limb(B, base, -0.1, 0.93, 0, P.hl, 0, 0.45, 0.17, -P.kl, 0.43, 0.14, bot, bot, tmpEnd)
  put(B.box, tmpEnd, 0, -0.02, -0.05, 0.13, 0.08, 0.27, shoe)
  limb(B, base, 0.1, 0.93, 0, P.hr, 0, 0.45, 0.17, -P.kr, 0.43, 0.14, bot, bot, tmpEnd)
  put(B.box, tmpEnd, 0, -0.02, -0.05, 0.13, 0.08, 0.27, shoe)
  put(B.box, base, 0, 0.97, 0, 0.36, 0.17, 0.22, bot)
  // torso + head
  put(B.box, upper, 0, 1.28, 0, 0.43, 0.56, 0.24, top)
  put(B.box, upper, 0, 1.585, 0, 0.09, 0.09, 0.09, skin)
  // head (with look + pitch)
  F1.copy(upper).multiply(T.makeTranslation(0, 1.6, 0))
  if (P.hy) F1.multiply(R.makeRotationY(P.hy))
  if (P.hp) F1.multiply(R.makeRotationX(P.hp))
  put(B.sph, F1, 0, 0.13, 0, 0.25, 0.27, 0.25, skin)
  if (L.helmet != null) put(B.sph, F1, 0, 0.17, 0.0, 0.31, 0.27, 0.31, L.helmet)
  else if (L.hat != null) { put(B.box, F1, 0, 0.28, 0, 0.29, 0.09, 0.29, L.hat); put(B.box, F1, 0, 0.24, -0.16, 0.22, 0.02, 0.1, 0x151515) }
  else if (L.cap != null) { put(B.box, F1, 0, 0.26, 0, 0.27, 0.06, 0.28, L.cap); put(B.box, F1, 0, 0.23, -0.16, 0.2, 0.02, 0.09, L.cap) }
  else if (!L.scarf || !L.female) { put(B.box, F1, 0, 0.245, 0.01, 0.26, 0.09, 0.27, L.hair ?? 0x15110e) }
  if (L.female && L.helmet == null && L.hat == null) put(B.box, F1, 0, 0.0, 0.1, 0.25, 0.38, 0.07, L.hair ?? 0x15110e)
  if (L.beard) put(B.box, F1, 0, 0.03, -0.1, 0.15, 0.1, 0.06, L.hair ?? 0x15110e)
  if (o.eye != null) { put(B.glow, F1, -0.055, 0.15, -0.115, 0.04, 0.03, 0.03, o.eye); put(B.glow, F1, 0.055, 0.15, -0.115, 0.04, 0.03, 0.03, o.eye) }
  // clothing details
  if (L.kameez) put(B.box, upper, 0, 0.84, 0, 0.45, 0.55, 0.29, top)
  if (L.vest != null) put(B.box, upper, 0, 1.3, 0, 0.47, 0.4, 0.29, L.vest)
  if (L.coat != null) put(B.box, upper, 0, 1.15, 0, 0.47, 0.82, 0.29, L.coat)
  if (L.apron != null) put(B.box, upper, 0, 1.12, -0.135, 0.34, 0.5, 0.02, L.apron)
  if (L.tie != null) put(B.box, upper, 0, 1.4, -0.125, 0.05, 0.28, 0.02, L.tie)
  if (L.scarf != null) { put(B.box, upper, 0, 1.53, 0, 0.5, 0.07, 0.31, L.scarf); put(B.box, upper, 0.1, 1.2, 0.15, 0.3, 0.55, 0.05, L.scarf, 0, 0.05) }
  if (L.bag != null) put(B.box, upper, 0, 1.25, 0.2, 0.3, 0.34, 0.16, L.bag)
  if (o.armor != null) { put(B.box, upper, -0.28, 1.52, 0, 0.17, 0.09, 0.22, o.armor); put(B.box, upper, 0.28, 1.52, 0, 0.17, 0.09, 0.22, o.armor); put(B.box, upper, 0, 1.3, -0.13, 0.4, 0.34, 0.05, o.armor) }
  if (o.glow != null) put(B.glow, upper, 0, 1.3, -0.13, 0.1 + Math.sin(o.t * 4) * 0.02, 0.1, 0.1, o.glow)
  // arms
  const sleeve = top
  limb(B, upper, -0.26, 1.5, 0, P.sl, P.al, 0.3, 0.1, P.el, 0.27, 0.09, sleeve, skin, tmpEnd)
  put(B.sph, tmpEnd, 0, 0, 0, 0.09, 0.09, 0.09, skin)
  limb(B, upper, 0.26, 1.5, 0, P.sr, P.ar, 0.3, 0.1, P.er, 0.27, 0.09, sleeve, skin, tmpEnd)
  put(B.sph, tmpEnd, 0, 0, 0, 0.09, 0.09, 0.09, skin)
  if (L.cane) put(B.box, upper, 0.31, 0.5, -0.15, 0.03, 1.0, 0.03, 0x5a4020)
  // weapon (held in front of the chest, pitched with the aim)
  if (o.weapon) {
    const w = WEAPONS[o.weapon]
    if (w) {
      W.copy(upper).multiply(T.makeTranslation(0.15, 1.29, -0.12)).multiply(R.makeRotationX(o.aimPitch || 0))
      for (const m of w.model) put(B.box, W, m[0], m[1], m[2], m[3], m[4], m[5], m[6])
    }
  }
}

function animal(B, a, P, t) {
  const sc = a.scale || 1
  Q.setFromAxisAngle(Y, a.yaw)
  base.compose(V1.set(a.x, a.y + P.bodyY * sc, a.z), Q, V2.set(sc, sc, sc))
  const c = a.color
  const dark = (c >> 1) & 0x7f7f7f
  put(B.box, base, 0, 0.52, 0, 0.26, 0.28, 0.7, c)
  F1.copy(base).multiply(T.makeTranslation(0, 0.66, -0.36)); if (P.hy) F1.multiply(R.makeRotationY(P.hy))
  put(B.box, F1, 0, 0.06, -0.06, 0.2, 0.2, 0.24, c)
  put(B.box, F1, 0, 0.0, -0.2, 0.1, 0.09, 0.14, dark)
  put(B.box, F1, -0.07, 0.2, -0.02, 0.05, 0.09, 0.04, dark); put(B.box, F1, 0.07, 0.2, -0.02, 0.05, 0.09, 0.04, dark)
  put(B.box, base, 0, 0.62, 0.4, 0.06, 0.06, 0.34, c, a.state === 'sit' ? -0.2 : 0.5 + Math.sin(t * 6 + a.x) * (a.moving ? 0.2 : 0.05))
  const lg = (x, z, ang) => { F1.copy(base).multiply(T.makeTranslation(x, 0.4, z)); if (ang) F1.multiply(R.makeRotationX(ang)); A.copy(F1).multiply(T.makeTranslation(0, -0.19, 0)).multiply(S.makeScale(0.07, 0.38, 0.07)); B.box.push(A, dark) }
  lg(-0.1, -0.27, P.sl); lg(0.1, -0.27, P.sr); lg(-0.1, 0.27, P.hl); lg(0.1, 0.27, P.hr)
}

const tmpP = newPose()
function smooth(e, key, k) {
  const P = e._pose || (e._pose = newPose())
  for (const q of POSE_KEYS) P[q] += (tmpP[q] - P[q]) * k
  return P
}

const ZV = (z) => { const h = (z.id * 2654435761) >>> 0; return 0.85 + ((h & 255) / 255) * 0.3 }
const tint = (hex, f) => { const r = Math.min(255, ((hex >> 16) & 255) * f) | 0, g = Math.min(255, ((hex >> 8) & 255) * f) | 0, b = Math.min(255, (hex & 255) * f) | 0; return (r << 16) | (g << 8) | b }

export default function Characters({ sim }) {
  const B = useMemo(() => {
    const std = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.04 })
    const glow = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false })
    return {
      box: new Batch(new THREE.BoxGeometry(1, 1, 1), 5200, std),
      sph: new Batch(new THREE.SphereGeometry(0.5, 10, 8), 1200, std),
      glow: new Batch(new THREE.SphereGeometry(0.5, 6, 5), 800, glow, false),
    }
  }, [])
  const lookZ = useMemo(() => new Map(), [])
  useFrame((state, dt) => {
    dt = Math.min(dt, 0.1)
    const t = sim.time
    const fog = sim.caps.fog + 6
    const k = Math.min(1, dt * 11)
    for (const b of Object.values(B)) b.reset()
    const p = sim.player
    // ---- infected
    for (const z of sim.zombies.active) {
      if (z.dist > fog) continue
      const d = z.def
      z._ph = (z._ph || 0) + Math.hypot(z.vx, z.vz) * dt * (z.state === 'pursuing' ? 2.4 : 3.2)
      resetPose(tmpP)
      poseZombie(tmpP, z, t, z._ph)
      const P = smooth(z, 'z', z.state === 'defeated' ? Math.min(1, dt * 7) : k)
      const f = ZV(z)
      let L = lookZ.get(z.id)
      if (!L) { L = { skin: tint(d.skin, f), top: tint(d.shirt, f), bottom: tint(d.pants, f), shoes: 0x1a1a1a, hair: tint(0x1a1410, f), kameez: z.id % 5 === 0, scale: 1 }; lookZ.set(z.id, L); if (lookZ.size > 400) lookZ.delete(lookZ.keys().next().value) }
      L.scale = d.scale * (d.long ? 1 : 1)
      human(B, z, L, P, { eye: z.state === 'dormant' && z.posture === 'lie' ? null : d.eye, glow: d.glow, armor: d.armor, wide: d.wide ? 1 + (d.wide - 1) * 0.6 : 1, t })
      if (z.flash > 0) put(B.glow, base, 0, 1.0, 0, 0.9, 1.8, 0.9, 0xffffff)
    }
    // ---- civilians
    for (const n of sim.npcs.list) {
      if (!n.active || n.dist > fog) continue
      n._ph = (n._ph || 0) + n.speedNow * dt * 3.0
      resetPose(tmpP)
      poseNpc(tmpP, n, t, n._ph)
      const P = smooth(n, 'n', k)
      human(B, n, n.look, P, { scale: n.kid ? 1 : 1 })
    }
    // ---- animals
    for (const a of sim.npcs.animals) {
      if (!a.active || a.dist > fog) continue
      a._ph = (a._ph || 0) + (a.moving ? 7 : 0) * dt * (a.state === 'flee' ? 1.8 : 1)
      resetPose(tmpP)
      poseAnimal(tmpP, a, t, a._ph)
      const P = smooth(a, 'a', k)
      animal(B, a, P, t)
    }
    // ---- bots (team mode)
    for (const b of sim.bots) {
      if (!b.alive && b.deadT > 5) continue
      b._ph = (b._ph || 0) + Math.hypot(b.vx || 0, b.vz || 0) * dt * 2.6
      resetPose(tmpP)
      Object.assign(FLAGS, { speed: Math.min(1.2, Math.hypot(b.vx || 0, b.vz || 0) / 5.9), crouching: !!b.crouching, sprinting: false, pitch: b.pitch || 0, aiming: !!b.aim, reloading: false, healing: false, firing: t - (b.lastFire || -9) < 0.6, dead: !b.alive })
      posePerson(tmpP, FLAGS, t, b._ph, true)
      const P = smooth(b, 'b', k)
      const f = FACTIONS[b.faction] || FACTIONS.raven
      human(B, b, f.looks[(b.look || 0) % f.looks.length], P, { weapon: b.weapon || 'carbine', aimPitch: b.pitch || 0 })
    }
    // ---- player (hidden in scope view)
    if (!sim.camera.scoped && sim.camera.dist > 0.6) {
      p._ph = (p._ph || 0) + Math.hypot(p.vx, p.vz) * dt * 2.7
      resetPose(tmpP)
      Object.assign(FLAGS, { speed: Math.min(1.2, p.speed01), crouching: p.crouching, sprinting: p.sprinting, pitch: p.pitch, aiming: p.aiming, reloading: !!p.weapon?.reloading, healing: !!p.healing, firing: t - p.lastFireT < 0.9, dead: false })
      posePerson(tmpP, FLAGS, t, p._ph, true)
      if (!p.alive) { tmpP.pitch = Math.PI / 2; tmpP.bodyY = -0.7; tmpP.sl = 0.3; tmpP.sr = -0.3 }
      const P = smooth(p, 'p', k)
      const L = { ...CHARACTERS[p.charId].look, shoes: 0x1c1c1c, scale: 1 }
      human(B, { x: p.x, y: p.y, z: p.z, yaw: p.bodyYaw }, L, P, { weapon: p.weapon?.id, aimPitch: Math.max(-0.7, Math.min(0.7, p.pitch)) })
    }
    for (const b of Object.values(B)) b.flush()
  })
  return (<group>{Object.values(B).map((b, i) => <primitive key={i} object={b.mesh} />)}</group>)
}
