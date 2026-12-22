// Sky dome (gradient + stars + moon), fog, hemisphere + sun/moon light with a shadow rig that follows the player.
import { useRef, useMemo, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { envOf } from './env.js'
import { SHARED } from './materials.js'

const SKY_V = `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.9999; }`
const SKY_F = `
varying vec3 vD; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uGnd; uniform float uStars; uniform vec3 uMoon; uniform float uMoonOn;
float h31(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
void main(){
  float y = vD.y;
  vec3 c = y > 0.0 ? mix(uHor, uMid, smoothstep(0.0, 0.25, y)) : mix(uHor, uGnd, smoothstep(0.0, -0.2, y));
  c = y > 0.25 ? mix(uMid, uTop, smoothstep(0.25, 0.9, y)) : c;
  vec3 sp = floor(vD * 460.0); float s = step(0.9982, h31(sp)) * step(0.02, y);
  c += s * uStars * (0.35 + 0.65 * h31(sp + 3.0)) * 0.8;
  float md = dot(normalize(vD), normalize(uMoon)); c += uMoonOn * (smoothstep(0.9993, 0.9998, md) * vec3(0.95,0.97,1.0) + smoothstep(0.985, 1.0, md) * 0.06 * vec3(0.6,0.7,1.0));
  gl_FragColor = vec4(c, 1.0);
}`

const col = (h) => new THREE.Color(h)

export default function Sky({ sim }) {
  const { scene, gl, camera } = useThree()
  const dome = useRef()
  const hemi = useRef()
  const sun = useRef()
  const cur = useRef(null)
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: col(0) }, uMid: { value: col(0) }, uHor: { value: col(0) }, uGnd: { value: col(0) }, uStars: { value: 1 }, uMoon: { value: new THREE.Vector3(0, 1, 0) }, uMoonOn: { value: 1 } },
  }), [])
  const shadows = sim.caps.shadows
  useEffect(() => {
    gl.shadowMap.enabled = shadows
    gl.shadowMap.type = THREE.PCFSoftShadowMap
    gl.toneMapping = THREE.ACESFilmicToneMapping
    scene.fog = new THREE.Fog(0x000000, 10, sim.caps.fog)
    return () => { scene.fog = null }
  }, [gl, scene, shadows, sim])
  useFrame((_, dt) => {
    const e = envOf(sim)
    const k = Math.min(1, dt * 2)
    const c = cur.current || (cur.current = { top: col(e.top), mid: col(e.mid), hor: col(e.hor), gnd: col(e.ground), fog: col(e.fog), hs: col(e.hemiSky), hg: col(e.hemiGround), sun: col(e.sun), hemiI: e.hemiI, sunI: e.sunI, stars: e.stars, night: e.night, exp: e.exposure, fogNear: e.fogNear })
    c.top.lerp(col(e.top), k); c.mid.lerp(col(e.mid), k); c.hor.lerp(col(e.hor), k); c.gnd.lerp(col(e.ground), k); c.fog.lerp(col(e.fog), k)
    c.hs.lerp(col(e.hemiSky), k); c.hg.lerp(col(e.hemiGround), k); c.sun.lerp(col(e.sun), k)
    c.hemiI += (e.hemiI - c.hemiI) * k; c.sunI += (e.sunI - c.sunI) * k; c.stars += (e.stars - c.stars) * k; c.night += (e.night - c.night) * k; c.exp += (e.exposure - c.exp) * k; c.fogNear += (e.fogNear - c.fogNear) * k
    const u = mat.uniforms
    u.uTop.value.copy(c.top); u.uMid.value.copy(c.mid); u.uHor.value.copy(c.hor); u.uGnd.value.copy(c.gnd); u.uStars.value = c.stars
    u.uMoon.value.set(...e.sunDir); u.uMoonOn.value = e.moon
    scene.fog.color.copy(c.fog); scene.fog.near = c.fogNear; scene.fog.far = sim.caps.fog
    scene.background = c.fog
    gl.toneMappingExposure = c.exp
    SHARED.uNight.value = c.night; SHARED.uTime.value = sim.time; SHARED.uBlackout.value = sim.flags.blackout ? 1 : 0
    if (hemi.current) { hemi.current.color.copy(c.hs); hemi.current.groundColor.copy(c.hg); hemi.current.intensity = c.hemiI * (sim.flags.blackout ? 0.7 : 1) }
    if (sun.current) {
      const p = sim.player
      const d = e.sunDir
      sun.current.position.set(p.x + d[0] * 60, p.y + d[1] * 60, p.z + d[2] * 60)
      sun.current.target.position.set(p.x, p.y, p.z)
      sun.current.target.updateMatrixWorld()
      sun.current.color.copy(c.sun); sun.current.intensity = c.sunI
    }
    if (dome.current) dome.current.position.copy(camera.position)
  })
  return (
    <>
      <mesh ref={dome} material={mat} renderOrder={-10} frustumCulled={false}><sphereGeometry args={[400, 24, 16]} /></mesh>
      <hemisphereLight ref={hemi} intensity={1} />
      <directionalLight ref={sun} castShadow={shadows} shadow-mapSize={[sim.caps.shadowMap || 1536, sim.caps.shadowMap || 1536]} shadow-camera-left={-42} shadow-camera-right={42} shadow-camera-top={42} shadow-camera-bottom={-42} shadow-camera-near={1} shadow-camera-far={160} shadow-bias={-0.0006} shadow-normalBias={0.05} />
    </>
  )
}
