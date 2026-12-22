// Stylised, non-graphic effects: dust/spark/spore particles (one Points object), bullet tracers, shockwave rings.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const VS = `attribute float size; attribute float alpha; attribute vec3 color; varying float vA; varying vec3 vC;
void main(){ vA = alpha; vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * 380.0 / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }`
const FS = `varying float vA; varying vec3 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; float a = smoothstep(1.0, 0.2, r) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC, a); }`

const MATC = { metal: 0xffd070, car: 0xffd070, container: 0xffd070, glass: 0xcfe8ff, wood: 0xb08a5a, brick: 0xa8705a, default: 0xb4aca0 }
const tmpC = new THREE.Color()

export default function Effects({ sim }) {
  const N = sim.caps.particles
  const S = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N)
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setAttribute('size', new THREE.BufferAttribute(size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1))
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false })
    const pts = new THREE.Points(g, m)
    pts.frustumCulled = false
    return { g, pts, pos, col, size, alpha, vel: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N), s0: new Float32Array(N), s1: new Float32Array(N), grav: new Float32Array(N), drag: new Float32Array(N), a0: new Float32Array(N), head: 0 }
  }, [N])
  const T = useMemo(() => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 40)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(120), 3)
    mesh.frustumCulled = false; mesh.count = 0
    return { mesh, list: [], d: new THREE.Object3D() }
  }, [])
  const rings = useRef([])
  const ringGroup = useRef()

  const emit = (x, y, z, vx, vy, vz, life, s0, s1, hex, grav = 0, drag = 2, a = 1) => {
    const i = S.head; S.head = (S.head + 1) % N
    S.pos[i * 3] = x; S.pos[i * 3 + 1] = y; S.pos[i * 3 + 2] = z
    S.vel[i * 3] = vx; S.vel[i * 3 + 1] = vy; S.vel[i * 3 + 2] = vz
    S.life[i] = life; S.max[i] = life; S.s0[i] = s0; S.s1[i] = s1; S.grav[i] = grav; S.drag[i] = drag
    tmpC.setHex(hex)
    S.col[i * 3] = tmpC.r; S.col[i * 3 + 1] = tmpC.g; S.col[i * 3 + 2] = tmpC.b
    S.a0[i] = a; S.alpha[i] = a
  }
  const rnd = () => Math.random() - 0.5

  useFrame((_, dt) => {
    dt = Math.min(dt, 0.1)
    for (const e of sim.fx) {
      switch (e.t) {
        case 'impact': {
          const c = MATC[e.mat] ?? MATC.default
          const n = e.mat === 'metal' || e.mat === 'car' ? 8 : 5
          for (let k = 0; k < n; k++) emit(e.x, e.y, e.z, e.nx * 1.5 + rnd() * 2.2, e.ny * 1.5 + rnd() * 2.2 + 0.4, e.nz * 1.5 + rnd() * 2.2, 0.35 + Math.random() * 0.35, 0.14, 0.4, c, 2.2, 1.5, 0.7)
          if (e.mat === 'metal' || e.mat === 'car' || e.mat === 'container') for (let k = 0; k < 4; k++) emit(e.x, e.y, e.z, e.nx * 3 + rnd() * 5, e.ny * 3 + rnd() * 5, e.nz * 3 + rnd() * 5, 0.18 + Math.random() * 0.12, 0.07, 0.03, 0xffe090, 6, 0.8, 1)
          break
        }
        case 'spore': for (let k = 0; k < (e.big ? 10 : 6); k++) emit(e.x, e.y, e.z, e.nx * 1.4 + rnd() * 1.6, e.ny * 1.2 + rnd() * 1.6 + 0.4, e.nz * 1.4 + rnd() * 1.6, 0.5 + Math.random() * 0.4, 0.12, 0.34, e.big ? 0xa8ffe0 : 0x7ad8c0, -0.4, 1.8, 0.8); break
        case 'spark': { tmpC.set(e.c || '#5ac8ff'); const h = tmpC.getHex(); for (let k = 0; k < 10; k++) emit(e.x, e.y, e.z, rnd() * 6, rnd() * 6 + 1.5, rnd() * 6, 0.25 + Math.random() * 0.2, 0.1, 0.03, h, 5, 0.9, 1); break }
        case 'puff': for (let k = 0; k < 14; k++) emit(e.x + rnd(), e.y, e.z + rnd(), rnd() * 4, Math.random() * 1.5, rnd() * 4, 0.7 + Math.random() * 0.5, 0.5, 1.5, 0xa89a82, -0.2, 2.2, 0.55); break
        case 'muzzle': { tmpC.set(e.c || '#ffd890'); const h = tmpC.getHex(); for (let k = 0; k < 3; k++) emit(e.x + rnd() * 0.1, e.y + rnd() * 0.1, e.z + rnd() * 0.1, rnd(), rnd(), rnd(), 0.07, 0.35, 0.1, h, 0, 0, 1); emit(e.x, e.y, e.z, rnd() * 0.5, 0.5, rnd() * 0.5, 0.6, 0.1, 0.45, 0x888888, -0.3, 2, 0.35); break }
        case 'glow': emit(e.x, e.y, e.z, 0, 0.3, 0, 0.25, 0.6, 1.2, 0xff8a3a, 0, 0, 0.6); break
        case 'tracer': { if (T.list.length < 40) T.list.push({ ...e, age: 0 }); break }
        case 'ring': { if (rings.current.length < 8) rings.current.push({ ...e, age: 0 }); break }
      }
    }
    // particles
    let any = false
    for (let i = 0; i < N; i++) {
      if (S.life[i] <= 0) { if (S.alpha[i] !== 0) { S.alpha[i] = 0; any = true } continue }
      any = true
      S.life[i] -= dt
      const k = S.life[i] / S.max[i]
      const dr = Math.max(0, 1 - S.drag[i] * dt)
      S.vel[i * 3] *= dr; S.vel[i * 3 + 1] = S.vel[i * 3 + 1] * dr - S.grav[i] * dt; S.vel[i * 3 + 2] *= dr
      S.pos[i * 3] += S.vel[i * 3] * dt; S.pos[i * 3 + 1] += S.vel[i * 3 + 1] * dt; S.pos[i * 3 + 2] += S.vel[i * 3 + 2] * dt
      S.size[i] = S.s1[i] + (S.s0[i] - S.s1[i]) * k
      if (S.life[i] <= 0) S.alpha[i] = 0
      else S.alpha[i] = Math.min(1, k * 2.2) * S.a0[i]
    }
    if (any) { for (const a of ['position', 'color', 'size', 'alpha']) S.g.attributes[a].needsUpdate = true }
    // tracers
    const d = T.d
    let n = 0
    for (let i = T.list.length - 1; i >= 0; i--) {
      const q = T.list[i]
      q.age += dt
      if (q.age > 0.14) { T.list.splice(i, 1); continue }
    }
    for (const q of T.list) {
      const dx = q.x1 - q.x0, dy = q.y1 - q.y0, dz = q.z1 - q.z0
      const L = Math.hypot(dx, dy, dz) || 1
      const head = Math.min(L, (q.age / 0.07) * L + 0.5), tail = Math.max(0, head - 9)
      if (head - tail < 0.05) continue
      const mid = (head + tail) / 2 / L
      d.position.set(q.x0 + dx * mid, q.y0 + dy * mid, q.z0 + dz * mid)
      d.lookAt(q.x1, q.y1, q.z1)
      d.scale.set(0.022, 0.022, head - tail)
      d.updateMatrix()
      T.mesh.setMatrixAt(n, d.matrix)
      tmpC.set(q.c || '#ffe0a0').multiplyScalar(Math.max(0, 1 - q.age / 0.14) * 1.6)
      T.mesh.instanceColor.setXYZ(n, tmpC.r, tmpC.g, tmpC.b)
      n++
    }
    T.mesh.count = n
    T.mesh.instanceMatrix.needsUpdate = true; T.mesh.instanceColor.needsUpdate = true
    // rings
    const g = ringGroup.current
    if (g) {
      for (let i = rings.current.length - 1; i >= 0; i--) { rings.current[i].age += dt; if (rings.current[i].age > rings.current[i].dur) rings.current.splice(i, 1) }
      g.children.forEach((m, i) => {
        const r = rings.current[i]
        m.visible = !!r
        if (!r) return
        const u = Math.min(1, r.age / Math.max(0.1, r.dur))
        m.position.set(r.x, r.y + 0.1, r.z)
        const s = Math.max(0.2, r.r * (0.15 + u * 0.85))
        m.scale.set(s, s, s)
        m.material.color.set(r.c); m.material.opacity = (1 - u) * 0.85
      })
    }
  })
  return (
    <group>
      <primitive object={S.pts} />
      <primitive object={T.mesh} />
      <group ref={ringGroup}>
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} rotation-x={-Math.PI / 2} visible={false}>
            <ringGeometry args={[0.9, 1, 56]} />
            <meshBasicMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
