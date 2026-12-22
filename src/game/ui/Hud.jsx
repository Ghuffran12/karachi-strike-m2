// In-game HUD. DOM overlay driven by sim.hud() snapshots (~15 Hz) + two canvases (compass, minimap) that read the sim directly.
import { useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_KEYS, keyName } from '../controls/InputController.js'
import { AMMO_TYPES, SLOT_CLASSES } from '../weapons/weaponDefs.js'
import { STORE_LABELS } from '../inventory/itemDefs.js'
import { angleDiff } from '../engine/math.js'

const pct = (v, m) => Math.max(0, Math.min(100, (v / Math.max(1, m)) * 100))
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const CLS_ICON = { pistol: 'PST', rifle: 'RFL', precision: 'PRC', heavy: 'HVY', nonlethal: 'STN' }

// ------------------------------------------------------------------ compass strip
function Compass({ sim, markers }) {
  const ref = useRef(null)
  const mk = useRef(markers)
  mk.current = markers
  useEffect(() => {
    const c = ref.current
    const ctx = c.getContext('2d')
    let raf, last = 0
    const W = 560, H = 40
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = W * dpr; c.height = H * dpr
    const SPAN = Math.PI * 0.9 // visible bearing range
    const draw = (t) => {
      raf = requestAnimationFrame(draw)
      if (t - last < 33) return
      last = t
      const p = sim.player
      const bearing = -p.yaw
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      const toX = (b) => W / 2 + (angleDiff(b, bearing) / (SPAN / 2)) * (W / 2)
      ctx.font = '600 13px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (let d = 0; d < 360; d += 15) {
        const b = (d * Math.PI) / 180
        const x = toX(b)
        if (x < 6 || x > W - 6) continue
        const card = d % 90 === 0
        const a = 1 - Math.abs(x - W / 2) / (W / 2)
        ctx.fillStyle = `rgba(232,236,241,${0.25 + a * 0.6})`
        if (card) { ctx.fillStyle = d === 0 ? `rgba(224,165,38,${0.4 + a * 0.6})` : ctx.fillStyle; ctx.fillText(['N', 'E', 'S', 'W'][d / 90], x, 12) }
        else ctx.fillRect(x - 0.5, d % 45 === 0 ? 8 : 12, 1, d % 45 === 0 ? 9 : 5)
      }
      for (const m of mk.current) {
        const dx = m.x - p.x, dz = m.z - p.z
        const b = Math.atan2(dx, -dz)
        let x = toX(b)
        const edge = x < 12 || x > W - 12
        x = Math.max(12, Math.min(W - 12, x))
        const d = Math.hypot(dx, dz)
        ctx.fillStyle = m.bonus ? '#ffd34a' : '#3aa0ff'
        ctx.globalAlpha = edge ? 0.55 : 1
        ctx.beginPath(); ctx.moveTo(x, 22); ctx.lineTo(x - 6, 31); ctx.lineTo(x + 6, 31); ctx.closePath(); ctx.fill()
        ctx.globalAlpha = 1
        ctx.font = '600 10px system-ui, sans-serif'
        ctx.fillStyle = '#dfe8f5'
        ctx.fillText(`${Math.round(d)}m`, x, 37)
      }
      ctx.fillStyle = '#e0a526'
      ctx.fillRect(W / 2 - 1, 0, 2, 5)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [sim])
  return <canvas ref={ref} className="compass" />
}

// ------------------------------------------------------------------ minimap
const MM = 168 // css px
const RANGE = 52 // metres visible from centre to edge
function useStaticMap(sim) {
  return useMemo(() => {
    const b = sim.map.bounds
    const S = 2 // px per metre
    const w = Math.ceil((b.x1 - b.x0) * S), h = Math.ceil((b.z1 - b.z0) * S)
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const x = c.getContext('2d')
    x.fillStyle = '#10161d'; x.fillRect(0, 0, w, h)
    const rect = (bx, color) => { x.fillStyle = color; x.fillRect((bx.x0 - b.x0) * S, (bx.z0 - b.z0) * S, Math.max(1, (bx.x1 - bx.x0) * S), Math.max(1, (bx.z1 - bx.z0) * S)) }
    // low solids first, then tall structures so roofs read on top
    for (const bx of sim.map.boxes) if (!bx.removed && bx.mat !== 'none' && bx.y1 - bx.y0 > 0.4 && bx.y1 <= 2.4 && !bx.gate) rect(bx, '#26313d')
    for (const bx of sim.map.boxes) if (!bx.removed && bx.mat !== 'none' && bx.y1 > 2.4 && !bx.ceiling && !bx.gate) rect(bx, '#46566a')
    for (const bx of sim.map.boxes) if (!bx.removed && bx.gate) rect(bx, '#e0a526')
    for (const [k, z] of Object.entries(sim.map.zones || {})) {
      if (k !== 'safe' && k !== 'evac') continue
      x.strokeStyle = k === 'safe' ? 'rgba(80,220,140,.8)' : 'rgba(58,160,255,.8)'; x.lineWidth = 2; x.setLineDash([6, 4])
      x.strokeRect((z.x0 - b.x0) * S, (z.z0 - b.z0) * S, (z.x1 - z.x0) * S, (z.z1 - z.z0) * S)
    }
    return { c, S, b, ver: sim.map.version || 0 }
  }, [sim, sim.map.version]) // eslint-disable-line react-hooks/exhaustive-deps
}

function Minimap({ sim, markers }) {
  const ref = useRef(null)
  const st = useStaticMap(sim)
  const mk = useRef(markers)
  mk.current = markers
  useEffect(() => {
    const c = ref.current
    const ctx = c.getContext('2d')
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = MM * dpr; c.height = MM * dpr
    let raf, last = 0
    const k = MM / 2 / RANGE // px per metre
    const draw = (t) => {
      raf = requestAnimationFrame(draw)
      if (t - last < 50) return
      last = t
      const p = sim.player
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, MM, MM)
      ctx.save()
      ctx.beginPath(); ctx.arc(MM / 2, MM / 2, MM / 2 - 1, 0, Math.PI * 2); ctx.clip()
      ctx.fillStyle = '#0b1016'; ctx.fillRect(0, 0, MM, MM)
      ctx.translate(MM / 2, MM / 2)
      ctx.rotate(p.yaw)
      ctx.scale(k, k)
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(st.c, 0, 0, st.c.width, st.c.height, st.b.x0 - p.x, st.b.z0 - p.z, st.c.width / st.S, st.c.height / st.S)
      // dots
      const dot = (x, z, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x - p.x, z - p.z, r / k, 0, Math.PI * 2); ctx.fill() }
      for (const n of sim.npcs.list) {
        if (!n.active || n.hostile) continue
        if (n.rescue && !n.rescued) dot(n.x, n.z, 3.4, '#4cf08c')
        else if (Math.hypot(n.x - p.x, n.z - p.z) < 26) dot(n.x, n.z, 1.8, 'rgba(180,200,220,.55)')
      }
      for (const z of sim.zombies.active) {
        if (z.state === 'defeated' || z.state === 'dormant') continue
        const d = Math.hypot(z.x - p.x, z.z - p.z)
        if (d < 42 && (z.state === 'pursuing' || z.state === 'attacking' || z.state === 'alerted' || d < 18)) dot(z.x, z.z, z.boss ? 5 : 2.8, z.boss ? '#ff3030' : '#ff5a4a')
      }
      for (const b of sim.bots) if (b.alive) dot(b.x, b.z, 3, b.team === 'aegis' ? '#3aa0ff' : '#ff5a4a')
      for (const m of mk.current) {
        const dx = m.x - p.x, dz = m.z - p.z
        let d = Math.hypot(dx, dz)
        const lim = RANGE * 0.92
        let x = m.x, z = m.z
        if (d > lim) { x = p.x + (dx / d) * lim; z = p.z + (dz / d) * lim }
        ctx.save(); ctx.translate(x - p.x, z - p.z); ctx.rotate(-p.yaw); ctx.scale(1 / k, 1 / k)
        ctx.fillStyle = m.bonus ? '#ffd34a' : '#3aa0ff'; ctx.strokeStyle = '#06101c'; ctx.lineWidth = 1.5
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(6, 0); ctx.lineTo(0, 7); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
        ctx.restore()
      }
      ctx.restore()
      // player arrow + view cone
      ctx.save(); ctx.translate(MM / 2, MM / 2)
      ctx.fillStyle = 'rgba(224,165,38,.14)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, MM / 2 - 4, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#e0a526'; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill()
      ctx.restore()
      ctx.fillStyle = 'rgba(224,165,38,.9)'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'
      ctx.fillText('N', MM / 2 + Math.sin(p.yaw) * (MM / 2 - 9), MM / 2 - Math.cos(p.yaw) * (MM / 2 - 9) + 4)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [sim, st])
  return <canvas ref={ref} className="minimap" style={{ width: MM, height: MM }} />
}

// ------------------------------------------------------------------ pieces
function Bar({ label, value, max, cls, text }) {
  return (
    <div className={'bar ' + cls}>
      <span className="bar-label">{label}</span>
      <div className="bar-track"><i style={{ width: pct(value, max) + '%' }} /></div>
      <span className="bar-val">{text ?? Math.ceil(value)}</span>
    </div>
  )
}

function Crosshair({ h, sim }) {
  if (h.scoped) return null
  const fov = sim.camera.fov || 70
  const gap = Math.max(5, Math.tan((h.spread * Math.PI) / 180) / Math.tan((fov * Math.PI) / 360) * (window.innerHeight / 2) * 0.55)
  const hm = h.hitMarker
  return (
    <div className="xhair" style={{ '--gap': gap + 'px' }}>
      <i className="xh t" /><i className="xh b" /><i className="xh l" /><i className="xh r" /><b className="xdot" />
      {hm && <div className={'hitm' + (hm.head ? ' head' : '')}><i /><i /><i /><i /></div>}
    </div>
  )
}

function ScopeOverlay() {
  return <div className="scope"><div className="scope-ring" /><i className="sh h" /><i className="sh v" /></div>
}

export default function Hud({ sim, settings, touch, chapterTitle }) {
  const [h, setH] = useState(() => sim.hud())
  const [fps, setFps] = useState(0)
  useEffect(() => { const id = setInterval(() => setH(sim.hud()), 66); return () => clearInterval(id) }, [sim])
  useEffect(() => {
    if (!settings.showFps) return
    let n = 0, t0 = performance.now(), raf
    const loop = (t) => { n++; if (t - t0 >= 500) { setFps(Math.round((n * 1000) / (t - t0))); n = 0; t0 = t }; raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [settings.showFps])

  const keys = { ...DEFAULT_KEYS, ...(settings.keys || {}) }
  const m = h.mission
  const p = sim.player
  const markers = m.markers.filter((k) => !k.bonus || Math.hypot(k.x - p.x, k.z - p.z) < 70)
  const w = h.weapon
  const medkits = h.store.medkit + h.store.medkit_adv
  const low = h.hp / h.maxHp < 0.3
  const hurtA = Math.min(1, h.hurt / 0.5)
  const key = (a) => (touch ? '' : `[${keyName(keys[a])}] `)

  return (
    <div className={'hud' + (touch ? ' is-touch' : '')}>
      {h.scoped && <ScopeOverlay />}
      <div className="vignette hurt" style={{ opacity: hurtA * 0.9 }} />
      {low && h.alive && <div className="vignette low" />}
      {h.disorient > 0 && <div className="vignette dizzy" style={{ opacity: Math.min(1, h.disorient) }} />}
      {h.hurt > 0 && <div className="hurt-dir" style={{ transform: `translate(-50%,-50%) rotate(${(-h.hurtDir * 180) / Math.PI}deg)`, opacity: hurtA }}><i /></div>}

      <Compass sim={sim} markers={markers} />
      <Minimap sim={sim} markers={markers} />

      <div className="obj-panel">
        <div className="obj-loc">{chapterTitle}</div>
        <div className={'obj-title' + (m.flash ? ' flash' : '')}>{m.text || m.title}</div>
        {m.total > 1 && <div className="obj-prog"><i style={{ width: pct(m.value, m.total) + '%' }} /><span>{Math.min(m.value, m.total)} / {m.total}</span></div>}
        {m.timer != null && <div className="obj-timer">{mmss(m.timer)}</div>}
        {m.bonus.length > 0 && (
          <ul className="obj-bonus">{m.bonus.map((b, i) => <li key={i} className={b.done ? 'done' : ''}>{b.done ? '✓' : '○'} {b.text}</li>)}</ul>
        )}
      </div>

      <div className="top-center">
        {h.boss && (
          <div className="boss">
            <span>{h.boss.name}</span>
            <div className="boss-track"><i style={{ width: pct(h.boss.hp, 1) + '%' }} /></div>
          </div>
        )}
        {h.wave && h.wave.state !== 'complete' && (
          <div className="wave-chip">
            {h.wave.state === 'intro' ? 'INCOMING' : h.wave.state === 'intermission' ? `NEXT WAVE IN ${Math.ceil(h.wave.countdown || 0)}` : `WAVE ${h.wave.wave}${h.wave.total ? ' / ' + h.wave.total : ''}`}
            {h.wave.state === 'active' && <b> · {h.wave.enemies} LEFT</b>}
          </div>
        )}
      </div>

      <div className="toasts">
        {h.toasts.map((t) => <div key={t.id} className={'toast ' + t.kind} style={{ opacity: Math.min(1, t.t * 2) }}>{t.text}</div>)}
      </div>

      <div className="score-box">
        <div className="score">{h.score.toLocaleString()}</div>
        <div className="feed">{h.feed.map((f, i) => <div key={i} style={{ opacity: Math.min(1, f.t) }}>+{f.n} <span>{f.why}</span></div>)}</div>
      </div>

      <Crosshair h={h} sim={sim} />

      {h.prompt && (
        <div className={'prompt' + (h.prompt.enabled === false ? ' off' : '')}>
          <div className="prompt-main">
            {!touch && <kbd>{keyName(keys.interact)}</kbd>}
            <span>{h.prompt.text}</span>
          </div>
          {h.prompt.needsHold && h.prompt.enabled !== false && <div className="hold"><i style={{ width: pct(h.prompt.hold, 1) + '%' }} /><small>{touch ? 'HOLD' : 'HOLD ' + keyName(keys.interact)}</small></div>}
        </div>
      )}

      {h.healing > 0 && <div className="healing"><span>HEALING</span><div><i style={{ width: pct(h.healing, 1) + '%' }} /></div></div>}

      {h.line && settings.subtitles && (
        <div className={'subtitle s-' + settings.subtitleSize + (h.line.radio ? ' radio' : '')}>
          {h.line.who && <b>{h.line.who}{h.line.radio ? ' (RADIO)' : ''}</b>}
          <span>{h.line.text}</span>
        </div>
      )}

      <div className="bl">
        <Bar label="HEALTH" value={h.hp} max={h.maxHp} cls={'hp' + (low ? ' low' : '')} text={`${Math.ceil(h.hp)}`} />
        <Bar label="ARMOUR" value={h.armor} max={h.maxArmor} cls="ar" text={`${Math.ceil(h.armor)}`} />
        <div className="chips">
          <span className={medkits ? '' : 'zero'} title={STORE_LABELS.medkit}>{key('medkit')}MEDKIT ×{medkits}</span>
          <span className={h.store.armor_pack ? '' : 'zero'}>{key('armor')}ARMOUR ×{h.store.armor_pack}</span>
          <span className={h.flash.on ? 'lit' : ''}>{key('flashlight')}LIGHT {Math.round(h.flash.battery)}%{h.store.battery ? ` · ${h.store.battery} spare` : ''}</span>
          {h.crouch && <span className="lit">CROUCHED</span>}
          {h.sprint && <span className="lit">SPRINTING</span>}
        </div>
      </div>

      <div className="status">
        <div className={'meter noise' + (h.noise > 0.8 ? ' hot' : '')} title="Noise"><span>NOISE</span><div><i style={{ width: pct(h.noise, 1) + '%' }} /></div></div>
        <div className={'threat' + (h.threat > 0 ? ' on' : h.nearAwake > 0 ? ' warn' : '')}>{h.threat > 0 ? `HOSTILES ×${h.threat}` : h.nearAwake > 0 ? 'INFECTED NEAR' : 'CLEAR'}</div>
      </div>

      <div className="br">
        {w && (
          <>
            <div className="w-name">{w.name}<small>{w.cls.toUpperCase()}{w.auto ? ' · AUTO' : w.burst ? ' · BURST' : ' · SEMI'}</small></div>
            <div className={'w-ammo' + (w.mag === 0 ? ' empty' : w.mag <= Math.ceil(w.magSize * 0.25) ? ' lowmag' : '')}>
              <b>{w.mag}</b><span>/ {w.reserve}</span>
            </div>
            <div className="w-type" style={{ color: AMMO_TYPES[w.ammo]?.color }}>{AMMO_TYPES[w.ammo]?.label}</div>
            {w.reloading && <div className="reload"><i style={{ width: pct(w.reload, 1) + '%' }} /><small>RELOADING</small></div>}
            {!w.reloading && w.mag === 0 && w.reserve > 0 && <div className="reload-hint">{key('reload')}RELOAD</div>}
            {!w.reloading && w.mag === 0 && w.reserve === 0 && <div className="reload-hint red">NO AMMO</div>}
          </>
        )}
        <div className="slots">
          {h.slots.map((s, i) => (
            <div key={i} className={'slot' + (s ? '' : ' empty') + (s && s.active ? ' act' : '')} title={s ? s.name : SLOT_CLASSES[i]}>
              <em>{i + 1}</em><span>{s ? CLS_ICON[s.cls] : '—'}</span>
            </div>
          ))}
        </div>
      </div>

      {settings.showFps && <div className="fps">{fps} FPS</div>}
    </div>
  )
}
