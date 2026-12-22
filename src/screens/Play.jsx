// The in-game screen: loads a mission, hosts the R3F canvas + HUD + overlays, and turns sim events into saves/progress.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGame, rankFor, ORDER } from '../store/gameStore.js'
import { CHAPTERS } from '../game/catalog.js'
import { prepareSim } from '../game/launcher.js'
import { InputController } from '../game/controls/InputController.js'
import TouchControls from '../game/controls/TouchControls.jsx'
import Hud from '../game/ui/Hud.jsx'
import { LoadingScreen, PauseMenu, InventoryScreen, ResultScreen } from '../game/ui/Overlays.jsx'
import { ACHIEVEMENTS, evaluate } from '../game/achievements.js'
import '../styles/hud.css'

const GameCanvas = lazy(() => import('../game/render/GameCanvas.jsx'))

function webglOk() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false }
}
const isCoarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

export default function Play() {
  const nav = useNavigate()
  const launch = useGame((s) => s.launch)
  const settings = useGame((s) => s.settings)
  const setSetting = useGame((s) => s.setSetting)

  const [runKey, setRunKey] = useState(0)
  const [bundle, setBundle] = useState(null)
  const [stage, setStage] = useState({ label: 'Starting', pct: 0 })
  const [error, setError] = useState(null)
  const [began, setBegan] = useState(false)
  const [paused, setPaused] = useState(false)
  const [inv, setInv] = useState(false)
  const [resultOpen, setResultOpen] = useState(false)
  const [summary, setSummary] = useState(null)
  const [locked, setLocked] = useState(false)
  const [snap, setSnap] = useState(null)
  const [gl] = useState(webglOk)

  const touch = settings.touch === 'on' || (settings.touch === 'auto' && isCoarse())
  const rootRef = useRef(null)
  const run = useRef({ paused: true, frames: 0 })
  const st = useRef({})
  const ctl = useMemo(() => new InputController(() => useGame.getState().settings), [])
  st.current = { began, paused, inv, resultOpen, bundle, touch }

  // ---------------------------------------------------------------- load
  useEffect(() => {
    if (!launch) { nav('/', { replace: true }); return undefined }
    let dead = false
    setBundle(null); setError(null); setBegan(false); setPaused(false); setInv(false); setResultOpen(false); setSummary(null)
    run.current.paused = true
    const { settings: s, profile } = useGame.getState()
    prepareSim(launch, { settings: s, profile }, (label, pct) => { if (!dead) setStage({ label, pct }) })
      .then((b) => { if (!dead) setBundle(b) })
      .catch((e) => { console.error(e); if (!dead) setError(e) })
    return () => { dead = true }
  }, [launch, runKey, nav])

  // ---------------------------------------------------------------- input wiring
  useEffect(() => {
    ctl.attach(rootRef.current)
    const onLock = () => setLocked(document.pointerLockElement != null)
    document.addEventListener('pointerlockchange', onLock)
    const onVis = () => { if (document.hidden && st.current.began && !st.current.resultOpen) setPaused(true) }
    document.addEventListener('visibilitychange', onVis)
    return () => { ctl.detach(); document.removeEventListener('pointerlockchange', onLock); document.removeEventListener('visibilitychange', onVis) }
  }, [ctl])

  const softUnlock = useCallback(() => { st.current.softAt = performance.now(); ctl.unlock() }, [ctl])
  const togglePause = useCallback(() => {
    const s = st.current
    if (!s.began || s.resultOpen || s.inv) return
    setPaused((p) => { if (!p) softUnlock(); return !p })
  }, [softUnlock])
  const toggleInv = useCallback(() => {
    const s = st.current
    if (!s.began || s.resultOpen || s.paused) return
    setInv((v) => { if (!v) softUnlock(); else if (!s.touch) ctl.lock(); return !v })
  }, [ctl, softUnlock])

  useEffect(() => {
    ctl.onAction = (a) => {
      const s = st.current
      if (a === 'pauseLost') {
        // the browser released the mouse (Esc): pause, unless we released it ourselves a moment ago
        if (performance.now() - (s.softAt || 0) < 500) return
        st.current.lostAt = performance.now()
        if (s.began && !s.resultOpen && !s.inv) setPaused(true)
      } else if (a === 'pause') {
        if (performance.now() - (s.lostAt || 0) < 300) return
        if (s.inv) toggleInv(); else togglePause()
      } else if (a === 'inventory') toggleInv()
    }
  }, [ctl, togglePause, toggleInv])

  useEffect(() => { run.current.paused = !began || paused || inv }, [began, paused, inv])

  // ---------------------------------------------------------------- sim events -> save / progress
  useEffect(() => {
    if (!bundle) return undefined
    const { sim, meta } = bundle
    const g = useGame.getState
    let timer = 0
    const offCp = sim.on('checkpoint', (cp) => {
      if (launch.kind !== 'chapter') return
      g().writeSave({ kind: 'chapter', id: launch.id, difficulty: sim.opts.difficulty, character: sim.player.charId, snapshot: cp, name: cp.name, playSeconds: Math.round(sim.time) })
    })
    const offEnd = sim.on('mission:end', (r) => {
      const win = r.result === 'complete'
      const bonus = sim.mission.hud().bonus
      const bonusAll = bonus.length > 0 && bonus.every((b) => b.done)
      const prof0 = g().profile
      let rank = null, record = null
      if (win && launch.kind === 'chapter') {
        rank = rankFor(r.score, meta.parScore || bundle.content?.parScore || 6000)
        g().recordChapter(launch.id, { score: r.score, time: r.time, rank, difficulty: sim.opts.difficulty })
        if (launch.id === 'faisal') g().setFlag('freeRoamUnlocked', true)
        const prev = prof0.chapters[launch.id]
        if (prev && r.score > prev.score) record = `New personal best: ${r.score.toLocaleString()} (previous ${prev.score.toLocaleString()})`
      }
      const s = r.stats
      g().addTotals({ kills: s.kills, headshots: s.headshots, shots: s.shots, rescued: s.rescued, time: Math.round(r.time), deaths: win ? 0 : 1, items: s.items, crates: s.crates, missions: win ? 1 : 0 })
      const wave = sim.modeCtl?.wave ?? sim.waves.cur?.wave ?? 0
      const ctx = { win, kind: launch.kind, id: launch.id, stats: s, time: r.time, score: r.score, par: meta.par, bonusAll, wave, difficulty: sim.opts.difficulty, totals: g().profile.totals, done: Object.keys(g().profile.chapters), logs: sim.player.inv.keys.radio_log || 0 }
      const fresh = g().award(evaluate(ctx))
      setSummary({ rank, bonus, record, achievements: fresh.map((id) => ACHIEVEMENTS.find((a) => a.id === id)).filter(Boolean) })
      timer = setTimeout(() => { setResultOpen(true); softUnlock() }, win ? 1400 : 1900)
    })
    return () => { offCp(); offEnd(); clearTimeout(timer) }
  }, [bundle, launch, softUnlock])

  // light snapshot for the touch buttons (prompt / medkit counts)
  useEffect(() => {
    if (!bundle || !touch || !began) return undefined
    const id = setInterval(() => setSnap(bundle.sim.hud()), 150)
    return () => clearInterval(id)
  }, [bundle, touch, began])

  // test hook: lets the Playwright e2e script inspect / steer the running sim (harmless in production)
  useEffect(() => {
    if (!bundle) return undefined
    window.__ks = { sim: bundle.sim, ctl, run, store: useGame }
    return () => { delete window.__ks }
  }, [bundle, ctl])

  // free the simulation when leaving
  useEffect(() => () => { run.current.paused = true }, [])

  // ---------------------------------------------------------------- actions
  const begin = () => { setBegan(true); if (!touch) ctl.lock() }
  const resume = () => { setPaused(false); if (!touch) ctl.lock() }
  const restartMission = () => setRunKey((k) => k + 1)
  const toMenu = () => { useGame.getState().clearLaunch(); nav('/', { replace: true }) }
  const fromCheckpoint = () => {
    const sim = bundle.sim
    if (!sim.lastCheckpoint) return restartMission()
    sim.restore(sim.lastCheckpoint)
    setResultOpen(false); setSummary(null); setPaused(false); setInv(false)
    if (!touch) ctl.lock()
  }
  const meta = bundle?.meta || { kicker: 'MISSION', title: launch?.id?.toUpperCase() || '', location: '', tier: '', brief: '', tips: [] }
  const next = launch?.kind === 'chapter' ? CHAPTERS.find((c) => c.number === (meta.number || 0) + 1) : null
  const goNext = next ? () => { useGame.getState().startGame({ kind: 'chapter', id: next.id, difficulty: launch.difficulty }); setRunKey((k) => k + 1) } : null
  const sim = bundle?.sim

  if (!launch) return null
  if (!gl) return (
    <div className="overlay"><div className="panel"><h2>WebGL is not available</h2><p>Karachi Strike needs WebGL 2 (or WebGL 1) to draw the 3D world. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration enabled.</p><button className="back" onClick={toMenu}>BACK</button></div></div>
  )

  return (
    <div className={"play" + (touch ? " is-coarse" : "")} ref={rootRef}>
      <div className="rotate-hint">ROTATE YOUR DEVICE TO LANDSCAPE</div>
      {sim && (
        <Suspense fallback={null}>
          <GameCanvas sim={sim} ctl={ctl} run={run} />
        </Suspense>
      )}
      {sim && began && <Hud sim={sim} settings={settings} touch={touch} chapterTitle={`${meta.kicker} · ${meta.title}`} />}
      {sim && began && touch && !paused && !inv && !resultOpen && <TouchControls ctl={ctl} hud={snap} onPause={togglePause} onInventory={toggleInv} />}
      {sim && began && !touch && !locked && !paused && !inv && !resultOpen && <div className="lock-hint">CLICK THE GAME TO CAPTURE THE MOUSE</div>}
      {!began && <LoadingScreen meta={meta} stage={stage.label} progress={stage.pct} ready={!!sim} error={error} onBegin={begin} touch={touch} />}
      {began && paused && !resultOpen && (
        <PauseMenu settings={settings} setSetting={setSetting} onResume={resume} onCheckpoint={fromCheckpoint} onRestart={restartMission} onQuit={toMenu} hasCheckpoint={!!sim?.lastCheckpoint} title={meta.title} touch={touch} />
      )}
      {began && inv && sim && <InventoryScreen sim={sim} onClose={toggleInv} touch={touch} />}
      {resultOpen && sim && (
        <ResultScreen sim={sim} meta={meta} summary={summary} hasCheckpoint={!!sim.lastCheckpoint} onRetry={restartMission} onCheckpoint={fromCheckpoint} onNext={goNext || toMenu} nextLabel={goNext ? 'NEXT CHAPTER' : launch.kind === 'chapter' ? 'CONTINUE' : 'MAIN MENU'} onMenu={toMenu} />
      )}
    </div>
  )
}

export { ORDER }
