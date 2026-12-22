// Renders a BuiltMap: instanced primitives grouped by (shape, material), ground plane, painted signs, and a pooled
// set of real point lights (street lamps / room lights) that fade between the nearest candidates.
import { useMemo, useRef, useLayoutEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getMat, baseColor, MATS } from './materials.js'

const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  sph: new THREE.SphereGeometry(0.5, 14, 10),
  cone: new THREE.ConeGeometry(0.5, 1, 12),
}

function groupInstances(map) {
  const g = new Map()
  for (const it of map.instances) {
    const key = it.k + '|' + it.mat
    let e = g.get(key)
    if (!e) g.set(key, (e = { k: it.k, mat: it.mat, list: [] }))
    e.list.push(it)
  }
  return [...g.values()]
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _y = new THREE.Vector3(0, 1, 0)

function InstGroup({ g, map, shadows, gateRef }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const mesh = ref.current
    g.list.forEach((it, i) => {
      _q.setFromAxisAngle(_y, it.ry || 0)
      _p.set(it.x, it.y, it.z)
      _s.set(it.sx, it.sy, it.sz)
      _m.compose(_p, _q, _s)
      mesh.setMatrixAt(i, _m)
      _c.setHex(it.c != null ? it.c : baseColor(it.mat))
      mesh.setColorAt(i, _c)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true
    if (g.list.some((it) => it.gate)) gateRef.current.push({ mesh, list: g.list })
  }, [g, map, gateRef])
  const lit = g.mat !== 'lampglow'
  return <instancedMesh ref={ref} args={[GEO[g.k], getMat(g.mat), g.list.length]} castShadow={shadows && lit && g.mat !== 'paint'} receiveShadow={shadows} frustumCulled={false} />
}

function Ground({ map, shadows }) {
  const b = map.bounds
  const mat = getMat(MATS[map.groundMat] ? map.groundMat : 'asphalt')
  const w = b.x1 - b.x0 + 400, d = b.z1 - b.z0 + 400
  return (
    <mesh rotation-x={-Math.PI / 2} position={[(b.x0 + b.x1) / 2, -0.001, (b.z0 + b.z1) / 2]} receiveShadow={shadows} material={mat}>
      <planeGeometry args={[w, d]} />
    </mesh>
  )
}

function signTexture(s) {
  const W = Math.max(64, Math.round(s.w * 96)), H = Math.max(32, Math.round(s.h * 96))
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')
  x.fillStyle = s.bg; x.fillRect(0, 0, W, H)
  x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = Math.max(2, H * 0.06); x.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H * 0.9)
  x.fillStyle = s.fg; x.textAlign = 'center'; x.textBaseline = 'middle'
  const lines = String(s.text).split('\n')
  let fs = H / (lines.length + 0.6)
  x.font = `700 ${fs}px "Noto Nastaliq Urdu","Segoe UI",system-ui,sans-serif`
  while (fs > 8 && Math.max(...lines.map((l) => x.measureText(l).width)) > W * 0.92) { fs -= 2; x.font = `700 ${fs}px "Noto Nastaliq Urdu","Segoe UI",system-ui,sans-serif` }
  lines.forEach((l, i) => x.fillText(l, W / 2, (H * (i + 1)) / (lines.length + 1)))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function Signs({ map }) {
  const items = useMemo(() => map.signs.map((s) => ({ s, tex: signTexture(s) })), [map])
  return items.map(({ s, tex }, i) => (
    <mesh key={i} position={[s.x, s.y, s.z]} rotation-y={s.ry || 0}>
      <planeGeometry args={[s.w, s.h]} />
      <meshStandardMaterial map={tex} emissiveMap={tex} emissive={s.glow ? '#ffffff' : '#000000'} emissiveIntensity={s.glow ? 0.9 : 0} roughness={0.7} side={THREE.DoubleSide} />
    </mesh>
  ))
}

function LightPool({ sim }) {
  const map = sim.map
  const n = sim.caps.lights
  const lights = map.lights
  const refs = useRef([])
  const slots = useMemo(() => Array.from({ length: n }, () => ({ idx: -1, pending: -1, k: 0 })), [n])
  const t = useRef(0)
  const flash = useRef()
  useFrame((_, dt) => {
    const p = sim.player
    t.current -= dt
    if (t.current <= 0) {
      t.current = 0.25
      const cand = []
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i]
        const d = Math.hypot(l.x - p.x, l.z - p.z)
        if (d < (l.street ? 55 : 30) && Math.abs(l.y - p.y) < 8) cand.push([d, i])
      }
      cand.sort((a, b) => a[0] - b[0])
      const want = new Set(cand.slice(0, n).map((c) => c[1]))
      const have = new Set(slots.map((s) => s.idx).concat(slots.map((s) => s.pending)))
      for (const s of slots) if (s.idx >= 0 && !want.has(s.idx) && s.pending < 0) s.pending = -2
      for (const i of want) {
        if (have.has(i)) continue
        const s = slots.find((q) => q.idx < 0 && q.pending < 0) || slots.find((q) => q.pending === -2)
        if (s) { s.pending = i }
      }
    }
    const blackout = sim.flags.blackout
    slots.forEach((s, i) => {
      const L = refs.current[i]
      if (!L) return
      if (s.pending !== -1) {
        s.k = Math.max(0, s.k - dt * 7)
        if (s.k <= 0.02) {
          s.idx = s.pending >= 0 ? s.pending : -1
          s.pending = -1
          if (s.idx >= 0) { const d = lights[s.idx]; L.position.set(d.x, d.y, d.z); L.color.set(d.color); L.distance = d.distance }
        }
      } else if (s.idx >= 0) s.k = Math.min(1, s.k + dt * 4)
      const d = s.idx >= 0 ? lights[s.idx] : null
      let f = 1
      if (d && d.flicker) f = 0.55 + 0.45 * Math.abs(Math.sin(sim.time * 17 + s.idx * 3.1)) * (Math.sin(sim.time * 2.3 + s.idx) > -0.3 ? 1 : 0.25)
      L.intensity = d ? d.intensity * s.k * f * (blackout && d.street ? 0.15 : 1) : 0
    })
    // gunfire flash
    if (flash.current) {
      for (const e of sim.fx) if (e.t === 'muzzle') { flash.current.position.set(e.x, e.y, e.z); flash.current.intensity = 55; flash.current.color.set(e.c || '#ffd890') }
      flash.current.intensity = Math.max(0, flash.current.intensity - dt * 900)
    }
  })
  return (
    <>
      {slots.map((_, i) => <pointLight key={i} ref={(r) => (refs.current[i] = r)} intensity={0} decay={2} distance={20} />)}
      <pointLight ref={flash} intensity={0} decay={2} distance={14} />
    </>
  )
}

export default function WorldRenderer({ sim }) {
  const map = sim.map
  const groups = useMemo(() => groupInstances(map), [map])
  const gateRef = useRef([])
  const ver = useRef(-1)
  useFrame(() => {
    const v = map.version || 0
    if (v === ver.current) return
    ver.current = v
    const open = new Set(sim.gates)
    for (const { mesh, list } of gateRef.current) {
      list.forEach((it, i) => {
        if (!it.gate) return
        _q.setFromAxisAngle(_y, it.ry || 0)
        _p.set(it.x, it.y, it.z)
        _s.set(it.sx, it.sy, it.sz).multiplyScalar(open.has(it.gate) ? 0 : 1)
        _m.compose(_p, _q, _s)
        mesh.setMatrixAt(i, _m)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
  })
  const shadows = sim.caps.shadows
  return (
    <group>
      <Ground map={map} shadows={shadows} />
      {groups.map((g) => <InstGroup key={g.k + g.mat} g={g} map={map} shadows={shadows} gateRef={gateRef} />)}
      <Signs map={map} />
      <LightPool sim={sim} />
    </group>
  )
}
