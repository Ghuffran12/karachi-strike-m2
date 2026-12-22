// Multi-touch controls: floating move stick, drag-to-look area and an action cluster. Every control uses pointer events
// with capture so move + look + shoot work simultaneously. Writes into InputController.touch.
import { useRef, useState } from 'react'

export default function TouchControls({ ctl, hud, onPause, onInventory }) {
  const T = ctl.touch
  const stick = useRef(null)
  const look = useRef(null)
  const [vis, setVis] = useState(null) // {bx,by,kx,ky}
  const [tog, setTog] = useState({ aim: false, crouch: false, sprint: false })
  const R = 56

  const onStickDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    stick.current = { id: e.pointerId, cx: e.clientX, cy: e.clientY }
    setVis({ bx: e.clientX, by: e.clientY, kx: e.clientX, ky: e.clientY })
  }
  const onStickMove = (e) => {
    const s = stick.current
    if (!s || s.id !== e.pointerId) return
    let dx = e.clientX - s.cx, dy = e.clientY - s.cy
    const l = Math.hypot(dx, dy)
    if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R }
    T.mx = dx / R; T.mz = -dy / R
    T.sprint = tog.sprint || l > R * 1.55
    setVis({ bx: s.cx, by: s.cy, kx: s.cx + dx, ky: s.cy + dy })
  }
  const onStickUp = (e) => {
    if (stick.current?.id !== e.pointerId) return
    stick.current = null; T.mx = T.mz = 0; T.sprint = tog.sprint; setVis(null)
  }
  const onLookDown = (e) => { e.currentTarget.setPointerCapture(e.pointerId); look.current = { id: e.pointerId, x: e.clientX, y: e.clientY } }
  const onLookMove = (e) => {
    const s = look.current
    if (!s || s.id !== e.pointerId) return
    T.lookX += (e.clientX - s.x) * 0.0042; T.lookY += (e.clientY - s.y) * 0.0042
    s.x = e.clientX; s.y = e.clientY
  }
  const onLookUp = (e) => { if (look.current?.id === e.pointerId) look.current = null }

  const hold = (name, extra) => ({
    onPointerDown: (e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); T[name] = true; if (extra) T.once.add(extra) },
    onPointerUp: () => { T[name] = false }, onPointerCancel: () => { T[name] = false },
  })
  const tap = (name, fn) => ({ onPointerDown: (e) => { e.stopPropagation(); if (fn) fn(); else T.once.add(name) } })
  const toggle = (k, flag) => ({ onPointerDown: (e) => { e.stopPropagation(); const v = !tog[k]; setTog({ ...tog, [k]: v }); T[flag || k] = v } })
  const prompt = hud?.prompt

  return (
    <div className="touch-layer">
      <div className="touch-stick-zone" onPointerDown={onStickDown} onPointerMove={onStickMove} onPointerUp={onStickUp} onPointerCancel={onStickUp} />
      <div className="touch-look-zone" onPointerDown={onLookDown} onPointerMove={onLookMove} onPointerUp={onLookUp} onPointerCancel={onLookUp} />
      {vis && (<>
        <div className="stick-base" style={{ left: vis.bx - R, top: vis.by - R, width: R * 2, height: R * 2 }} />
        <div className="stick-knob" style={{ left: vis.kx - 26, top: vis.ky - 26 }} />
      </>)}
      <div className="touch-top">
        <button className="tbtn small" {...tap('pause', onPause)}>II</button>
        <button className="tbtn small" {...tap('inv', onInventory)}>BAG</button>
        <button className="tbtn small" {...tap('flashlight')}>LIGHT</button>
        <button className="tbtn small" {...tap('medkit')}>MED{hud ? ' ' + (hud.store.medkit + hud.store.medkit_adv) : ''}</button>
        <button className="tbtn small" {...tap('armor')}>ARM</button>
      </div>
      <div className="touch-cluster">
        <button className="tbtn fire" {...hold('fire', 'fire')}>FIRE</button>
        <button className={'tbtn t-aim' + (tog.aim ? ' on' : '')} {...toggle('aim')}>AIM</button>
        <button className="tbtn t-rld" {...tap('reload')}>RLD</button>
        <button className="tbtn t-jump" {...tap('jump')}>JUMP</button>
        <button className={'tbtn small t-crch' + (tog.crouch ? ' on' : '')} {...toggle('crouch')}>CRCH</button>
        <button className="tbtn small t-gun" {...tap('cycle', () => { T.cycle = 1 })}>GUN</button>
        <button className="tbtn small t-bat" {...tap('melee')}>BAT</button>
        {prompt && <button className="tbtn act" {...hold('interactHeld', 'interact')}>{prompt.enabled === false ? 'LOCKED' : 'USE'}</button>}
      </div>
    </div>
  )
}
