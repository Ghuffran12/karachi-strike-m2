// R3F canvas for a Sim: drives the simulation each frame, then renders world, characters, props, effects, sky + post.
import { Component, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import Sky from './Sky.jsx'
import WorldRenderer from './WorldRenderer.jsx'
import Characters from './Characters.jsx'
import Props from './Props.jsx'
import Effects from './Effects.jsx'

class Boundary extends Component {
  state = { err: false }
  static getDerivedStateFromError() { return { err: true } }
  render() { return this.state.err ? null : this.props.children }
}

function Loop({ sim, ctl, run }) {
  useFrame((_, dt) => {
    if (run.current.paused) { ctl.clear(); return }
    const inp = ctl.consume(sim.camera.fov / 70)
    if (sim.cinematic) { sim.step(dt, inp); return }
    sim.step(dt, inp)
    run.current.frames++
  }, -10)
  return null
}

function CameraRig({ sim }) {
  const shake = useRef(0)
  useFrame(({ camera }, dt) => {
    dt = Math.min(dt, 0.1)
    const c = sim.camera, p = sim.player
    for (const e of sim.fx) if (e.t === 'shake') shake.current = Math.min(1.2, shake.current + e.a)
    shake.current = Math.max(0, shake.current - dt * 2.2)
    const s = shake.current * 0.06 + (p.hurtT > 0 ? p.hurtT * 0.04 : 0) + (p.sprinting ? 0.004 : 0)
    camera.position.set(c.x + (Math.random() - 0.5) * s, c.y + (Math.random() - 0.5) * s + (p.sprinting ? Math.sin(sim.time * 11) * 0.012 : 0), c.z + (Math.random() - 0.5) * s)
    camera.lookAt(camera.position.x + c.fx, camera.position.y + c.fy, camera.position.z + c.fz)
    if (p.disorient > 0) camera.rotateZ(Math.sin(sim.time * 7) * 0.04 * Math.min(1, p.disorient))
    if (Math.abs(camera.fov - c.fov) > 0.01) { camera.fov = c.fov; camera.updateProjectionMatrix() }
  })
  return null
}

export default function GameCanvas({ sim, ctl, run }) {
  const caps = sim.caps
  return (
    <Canvas
      shadows={caps.shadows}
      dpr={[1, caps.dpr]}
      gl={{ antialias: caps.dpr > 1.1, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
      camera={{ fov: 70, near: 0.05, far: 700 }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Loop sim={sim} ctl={ctl} run={run} />
      <Sky sim={sim} />
      <WorldRenderer sim={sim} />
      <Characters sim={sim} />
      <Props sim={sim} />
      <Effects sim={sim} />
      <CameraRig sim={sim} />
      {caps.post && (
        <Boundary>
          <EffectComposer multisampling={0}>
            <Bloom intensity={0.5} luminanceThreshold={0.92} luminanceSmoothing={0.25} mipmapBlur />
            <Vignette eskil={false} offset={0.25} darkness={0.55} />
          </EffectComposer>
        </Boundary>
      )}
    </Canvas>
  )
}
