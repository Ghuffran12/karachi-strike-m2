// Interactive props: pickups (never auto-collected), supply crates, terminals/switches, mission waypoint beams.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Batch } from './batch.js'
import { ITEMS } from '../inventory/itemDefs.js'
import { WEAPONS } from '../weapons/weaponDefs.js'

const W = 0xf2f2f2, K = 0x202428, RED = 0xd03a3a
// item model -> boxes [x,y,z,sx,sy,sz,color|null(=item colour)]
const MODELS = {
  ammo: [[0, 0, 0, 0.24, 0.12, 0.15, null], [0, 0.07, 0, 0.26, 0.02, 0.17, K]],
  ammo_big: [[0, 0, 0, 0.38, 0.2, 0.24, null], [0, 0.11, 0, 0.4, 0.03, 0.26, K], [0, 0, 0, 0.1, 0.22, 0.26, K]],
  medkit: [[0, 0, 0, 0.32, 0.2, 0.2, W], [0, 0.0, -0.101, 0.16, 0.05, 0.01, RED], [0, 0.0, -0.101, 0.05, 0.16, 0.01, RED]],
  pack: [[0, 0, 0, 0.24, 0.14, 0.16, null], [0, 0.08, 0, 0.1, 0.02, 0.1, W]],
  can: [[0, 0, 0, 0.1, 0.14, 0.1, null], [0, 0.08, 0, 0.1, 0.02, 0.1, K]],
  bottle: [[0, 0, 0, 0.08, 0.22, 0.08, null], [0, 0.13, 0, 0.04, 0.05, 0.04, W]],
  armor: [[0, 0, 0, 0.34, 0.26, 0.12, null], [0, 0.04, -0.07, 0.26, 0.16, 0.02, 0x8a96a2]],
  battery: [[0, 0, 0, 0.1, 0.2, 0.1, null], [0, 0.12, 0, 0.05, 0.04, 0.05, K]],
  radio: [[0, 0, 0, 0.22, 0.15, 0.08, null], [0.08, 0.14, 0, 0.012, 0.18, 0.012, K], [-0.04, 0.0, -0.045, 0.08, 0.05, 0.01, K]],
  card: [[0, 0, 0, 0.17, 0.012, 0.11, null], [0.05, 0.008, 0, 0.04, 0.006, 0.03, W]],
  key: [[0, 0, 0, 0.05, 0.012, 0.16, null], [0, 0, -0.1, 0.1, 0.012, 0.06, null]],
  disk: [[0, 0, 0, 0.15, 0.02, 0.15, null], [0, 0.015, 0, 0.05, 0.02, 0.05, W]],
  crate: [[0, 0, 0, 0.8, 0.55, 0.55, 0x5a6a46], [0, 0.0, 0, 0.82, 0.08, 0.57, 0x3a4234], [0.3, 0, 0, 0.06, 0.58, 0.58, 0x3a4234], [-0.3, 0, 0, 0.06, 0.58, 0.58, 0x3a4234], [0, 0.285, 0, 0.3, 0.02, 0.12, 0xe0a526]],
}
const KINDS = {
  terminal: { body: [0.7, 1.15, 0.45, 0x2c3038], screen: [0.5, 0.32, 0.03, 0.0, 0.3, -0.24] },
  radio: { body: [0.55, 0.5, 0.4, 0x30363c], screen: [0.34, 0.12, 0.03, 0, 0.12, -0.21], ant: true },
  switch: { body: [0.4, 1.0, 0.25, 0x3a3f46], screen: [0.18, 0.18, 0.03, 0, 0.25, -0.14] },
  generator: { body: [1.3, 1.0, 0.8, 0xc47a22], screen: [0.4, 0.2, 0.03, 0.2, 0.15, -0.41] },
  panel: { body: [0.5, 0.8, 0.12, 0x44484f], screen: [0.28, 0.2, 0.03, 0, 0.15, -0.07] },
  beacon: { body: [0.5, 1.6, 0.5, 0x30363c], screen: [0.3, 0.3, 0.3, 0, 0.9, 0], ant: true },
  gatectl: { body: [0.6, 1.2, 0.35, 0x34383e], screen: [0.4, 0.3, 0.03, 0, 0.3, -0.19] },
}

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), Y = new THREE.Vector3(0, 1, 0)
const ic = (hex) => hex

export default function Props({ sim }) {
  const B = useMemo(() => ({
    box: new Batch(new THREE.BoxGeometry(1, 1, 1), 1800, new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.2 }), true),
    glow: new Batch(new THREE.BoxGeometry(1, 1, 1), 900, new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }), false),
  }), [])
  const cache = useRef({ t: -9, markers: [] })

  const put = (b, px, py, pz, sx, sy, sz, hex, ry = 0, ox = 0, oy = 0, oz = 0) => {
    // local offset (ox,oy,oz) is rotated by yaw ry around the base point
    const c = Math.cos(ry), s = Math.sin(ry)
    Q.setFromAxisAngle(Y, ry)
    M4.compose(V.set(px + ox * c + oz * s, py + oy, pz - ox * s + oz * c), Q, S.set(sx, sy, sz))
    b.push(M4, hex)
  }

  useFrame((_, dt) => {
    const t = sim.time, p = sim.player
    B.box.reset(); B.glow.reset()
    // ---- pickups
    for (const k of sim.pickups.list) {
      if (k.done) continue
      const d = Math.hypot(k.x - p.x, k.z - p.z)
      if (d > sim.caps.fog) continue
      let model, color, lift = 0.28, spin = true, scale = 1
      if (k.weapon) { const w = WEAPONS[k.item.slice(7)]; model = w.model.map((m) => [m[0] * 1.3, m[2] * 0.0 + m[1] * 1.3, m[2] * 1.3, m[3] * 1.3, m[4] * 1.3, m[5] * 1.3, m[6]]); color = 0xe0a526; lift = 0.5 }
      else if (k.crate) { model = MODELS.crate; color = 0xe0a526; lift = 0.3; spin = false }
      else { const it = ITEMS[k.item]; model = MODELS[it.model] || MODELS.ammo; color = it.color; if (it.cat === 'Mission') scale = 1.5 }
      const y = k.y + lift + (spin ? Math.sin(t * 2 + k.x) * 0.05 : 0)
      const ry = spin ? t * 1.4 + k.x : k.yaw
      for (const m of model) put(B.box, k.x, y, k.z, m[3] * scale, m[4] * scale, m[5] * scale, m[6] == null ? ic(color) : m[6], ry, m[0] * scale, m[1] * scale, m[2] * scale)
      // glow disc + beam for visibility at night
      const pulse = 0.75 + 0.25 * Math.sin(t * 3 + k.z)
      put(B.glow, k.x, k.y + 0.03, k.z, 0.7 * pulse, 0.02, 0.7 * pulse, color)
      const mission = !k.weapon && !k.crate && ITEMS[k.item]?.cat === 'Mission'
      if (mission || k.weapon) put(B.glow, k.x, k.y + 1.5, k.z, 0.05, 3, 0.05, color)
    }
    // ---- interactables
    for (const it of sim.interactables) {
      if (it.visible === false) continue
      const d = Math.hypot(it.x - p.x, it.z - p.z)
      if (d > sim.caps.fog) continue
      const K = KINDS[it.kind] || KINDS.terminal
      const b = K.body
      put(B.box, it.x, it.y + b[1] / 2, it.z, b[0], b[1], b[2], b[3], it.yaw || 0)
      const state = it.done ? 0x555a60 : it.enabled === false ? 0xd03a3a : it.needs && !sim.player.inv.hasKey(it.needs.key, it.needs.count || 1) ? 0xffa030 : 0x3aff9a
      const pulse = it.done ? 0.5 : 0.8 + 0.2 * Math.sin(t * 4)
      const sc = K.screen
      put(B.glow, it.x, it.y + sc[4], it.z, sc[0] * pulse, sc[1] * pulse, sc[2] + 0.01, state, it.yaw || 0, sc[3], 0, sc[5])
      if (K.ant) put(B.box, it.x, it.y + b[1] + 0.6, it.z, 0.04, 1.2, 0.04, 0x202428, 0)
      if (!it.done && it.enabled !== false) put(B.glow, it.x, it.y + 0.03, it.z, 1.0 * pulse, 0.02, 1.0 * pulse, state)
    }
    // ---- mission waypoint beams (refreshed 4x/second)
    const c = cache.current
    if (t - c.t > 0.25) { c.t = t; c.markers = sim.mission.cur ? sim.mission.cur.markers(sim) : [] }
    for (const m of c.markers) {
      const d = Math.hypot(m.x - p.x, m.z - p.z)
      const a = Math.min(1, d / 14)
      const col = m.bonus ? 0xffd34a : 0x3aa0ff
      const h = 40
      put(B.glow, m.x, (m.y || 0) + h / 2, m.z, 0.22 * (0.7 + 0.3 * a), h, 0.22 * (0.7 + 0.3 * a), col)
      if (m.r) put(B.glow, m.x, (m.y || 0) + 0.05, m.z, m.r * 2, 0.03, m.r * 2, col)
      put(B.glow, m.x, (m.y || 0) + 1.6 + Math.sin(t * 2) * 0.15, m.z, 0.5, 0.5, 0.5, col, t)
    }
    B.box.flush(); B.glow.flush()
  })
  return <group><primitive object={B.box.mesh} /><primitive object={B.glow.mesh} /></group>
}
