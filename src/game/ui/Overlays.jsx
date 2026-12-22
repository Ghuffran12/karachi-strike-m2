// Full-screen overlays used by the Play screen: loading/briefing, pause, inventory and the mission result.
import { useState } from 'react'
import { DEFAULT_KEYS, KEY_LABELS, keyName } from '../controls/InputController.js'
import { AMMO_TYPES, SLOT_CLASSES } from '../weapons/weaponDefs.js'
import { ITEMS, STORE_LABELS } from '../inventory/itemDefs.js'
import { TIER } from '../characters/characterDefs.js'

const KEY_ITEM_LABEL = Object.fromEntries(Object.values(ITEMS).filter((i) => i.key).map((i) => [i.key, i.label]))
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

// ------------------------------------------------------------------ loading / briefing
export function LoadingScreen({ meta, stage, progress, ready, onBegin, touch, error }) {
  return (
    <div className="overlay loading">
      <div className="loading-inner">
        <div className="load-kicker">{meta.kicker || 'MISSION'}</div>
        <h1 className="load-title">{meta.title}</h1>
        <div className="load-loc">{meta.location}{meta.tier ? <span className={'tier t-' + meta.tier.toLowerCase()}>{meta.tier.toUpperCase()}</span> : null}</div>
        <p className="load-brief">{meta.brief}</p>
        {meta.tips?.length > 0 && (
          <ul className="load-tips">{meta.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
        )}
        {error ? (
          <div className="load-error">Could not load this mission: {String(error.message || error)}</div>
        ) : (
          <>
            <div className="load-bar"><i style={{ width: Math.round(progress * 100) + '%' }} /></div>
            <div className="load-stage">{ready ? 'READY' : stage}</div>
            <button className="btn-primary" disabled={!ready} onClick={onBegin}>{ready ? (touch ? 'TAP TO BEGIN' : 'CLICK TO BEGIN') : 'LOADING…'}</button>
          </>
        )}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ pause
export function PauseMenu({ settings, setSetting, onResume, onCheckpoint, onRestart, onQuit, hasCheckpoint, title, touch }) {
  const [tab, setTab] = useState('main')
  const [confirm, setConfirm] = useState(null)
  const keys = { ...DEFAULT_KEYS, ...(settings.keys || {}) }
  return (
    <div className="overlay pause">
      <div className="panel pause-panel">
        <h2>PAUSED <small>{title}</small></h2>
        <div className="tabs">
          {['main', 'audio', 'controls'].map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => { setTab(t); setConfirm(null) }}>{t.toUpperCase()}</button>)}
        </div>
        {tab === 'main' && (
          <div className="pause-actions">
            <button className="btn-primary" onClick={onResume}>RESUME</button>
            {hasCheckpoint && <button onClick={onCheckpoint}>RESTART FROM CHECKPOINT</button>}
            {confirm === 'restart' ? (
              <div className="confirm">Restart this mission from the beginning? <button className="danger" onClick={onRestart}>YES, RESTART</button><button onClick={() => setConfirm(null)}>CANCEL</button></div>
            ) : <button onClick={() => setConfirm('restart')}>RESTART MISSION</button>}
            {confirm === 'quit' ? (
              <div className="confirm">Leave to the main menu? Progress since the last checkpoint is lost. <button className="danger" onClick={onQuit}>YES, QUIT</button><button onClick={() => setConfirm(null)}>CANCEL</button></div>
            ) : <button onClick={() => setConfirm('quit')}>QUIT TO MAIN MENU</button>}
            <div className="row"><span>Look sensitivity ({settings.sensitivity.toFixed(1)}×)</span><input type="range" min="0.3" max="2.5" step="0.1" value={settings.sensitivity} onChange={(e) => setSetting('sensitivity', +e.target.value)} /></div>
            <div className="row"><span>Subtitles</span><div className="seg"><button className={settings.subtitles ? 'on' : ''} onClick={() => setSetting('subtitles', true)}>ON</button><button className={!settings.subtitles ? 'on' : ''} onClick={() => setSetting('subtitles', false)}>OFF</button></div></div>
          </div>
        )}
        {tab === 'audio' && (
          <div>
            {[['masterVolume', 'Master'], ['musicVolume', 'Music'], ['sfxVolume', 'Effects'], ['ambienceVolume', 'Ambience']].map(([k, l]) => (
              <div className="row" key={k}><span>{l} ({Math.round(settings[k] * 100)}%)</span><input type="range" min="0" max="1" step="0.05" value={settings[k]} onChange={(e) => setSetting(k, +e.target.value)} /></div>
            ))}
          </div>
        )}
        {tab === 'controls' && (
          touch ? <p>Left thumb moves, right thumb looks. FIRE / AIM / RLD / JUMP sit on the right; MED, ARM, LIGHT, BAG and II (pause) are along the top. Hold USE to interact.</p> : (
            <table><tbody>
              {Object.entries(KEY_LABELS).map(([a, l]) => <tr key={a}><td>{l}</td><td><kbd>{keyName(keys[a])}</kbd></td></tr>)}
              <tr><td>Fire / Aim</td><td><kbd>Mouse 1</kbd> / <kbd>Mouse 2</kbd></td></tr>
              <tr><td>Weapon slots / cycle</td><td><kbd>1–5</kbd> / <kbd>Wheel</kbd></td></tr>
            </tbody></table>
          )
        )}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ inventory
export function InventoryScreen({ sim, onClose, touch }) {
  const [, force] = useState(0)
  const p = sim.player
  const inv = p.inv
  const refresh = () => force((n) => n + 1)
  const m = sim.mission.hud()
  const keysHeld = Object.entries(inv.keys).filter(([, n]) => n > 0)
  const acc = sim.stats.shots ? Math.round((sim.stats.hits / sim.stats.shots) * 100) : 0
  const use = (fn) => () => { fn(); refresh() }
  const supplies = [
    ['medkit', 'Heals 55 over a short animation', () => { p.startHeal('medkit'); onClose() }],
    ['medkit_adv', 'Heals 100', () => { p.startHeal('medkit_adv'); onClose() }],
    ['armor_pack', 'Restores 50 armour', use(() => p.useArmorPack())],
    ['food', 'Heals 12', use(() => p.useSupply('food'))],
    ['water', 'Heals 8', use(() => p.useSupply('water'))],
    ['battery', 'Recharges the flashlight', use(() => p.useBattery())],
  ]
  return (
    <div className="overlay inv">
      <div className="panel inv-panel">
        <div className="inv-head"><h2>INVENTORY</h2><button className="x" onClick={onClose}>{touch ? 'CLOSE' : 'CLOSE (I)'}</button></div>
        <div className="inv-grid">
          <section>
            <h3>WEAPONS</h3>
            {p.weapons.map((w, i) => (
              <div key={i} className={'inv-weapon' + (w ? '' : ' empty') + (i === p.slot ? ' act' : '')}>
                <em>{i + 1}</em>
                {w ? (
                  <>
                    <div className="iw-main"><b>{w.def.name}</b><small>{w.def.desc}</small>
                      <div className="stats"><span>DMG {w.def.dmg}{w.def.pellets > 1 ? '×' + w.def.pellets : ''}</span><span>{Math.round(60 / w.def.interval)} RPM</span><span>RANGE {w.def.range}m</span><span>MAG {w.mag}/{w.def.mag}</span></div>
                    </div>
                    <button disabled={i === p.slot} onClick={use(() => p.switchTo(i))}>{i === p.slot ? 'EQUIPPED' : 'EQUIP'}</button>
                  </>
                ) : <span className="dim">empty · {SLOT_CLASSES[i]} slot</span>}
              </div>
            ))}
            <h3>AMMUNITION</h3>
            <div className="ammo-grid">
              {Object.entries(AMMO_TYPES).map(([k, a]) => (
                <div key={k} className="ammo"><span style={{ color: a.color }}>{a.label}</span><div className="bar-track"><i style={{ width: (inv.ammo[k] / a.cap) * 100 + '%', background: a.color }} /></div><b>{inv.ammo[k]}<small>/{a.cap}</small></b></div>
              ))}
            </div>
          </section>
          <section>
            <h3>SUPPLIES</h3>
            {supplies.map(([id, desc, fn]) => (
              <div key={id} className="inv-row"><div><b>{STORE_LABELS[id]}</b> ×{inv.store[id]}<small>{desc}</small></div><button disabled={!inv.store[id]} onClick={fn}>USE</button></div>
            ))}
            <div className="inv-row"><div><b>Flashlight</b> {Math.round(p.flash.battery)}%<small>{p.flash.on ? 'On' : 'Off'}</small></div><button onClick={use(() => { p.flash.on = !p.flash.on })}>{p.flash.on ? 'TURN OFF' : 'TURN ON'}</button></div>
            <h3>MISSION ITEMS</h3>
            {keysHeld.length ? keysHeld.map(([k, n]) => <div key={k} className="inv-row"><div><b>{KEY_ITEM_LABEL[k] || k}</b> {n > 1 ? '×' + n : ''}</div></div>) : <p className="dim">Nothing carried.</p>}
          </section>
          <section>
            <h3>OBJECTIVE</h3>
            <p className="obj-now">{m.text || m.title}{m.total > 1 ? ` (${Math.min(m.value, m.total)}/${m.total})` : ''}</p>
            {m.bonus.length > 0 && <ul className="obj-bonus">{m.bonus.map((b, i) => <li key={i} className={b.done ? 'done' : ''}>{b.done ? '✓' : '○'} {b.text}</li>)}</ul>}
            <h3>THIS RUN</h3>
            <table><tbody>
              <tr><td>Time</td><td>{mmss(sim.time)}</td></tr>
              <tr><td>Score</td><td>{sim.score.toLocaleString()}</td></tr>
              <tr><td>Infected down</td><td>{sim.stats.kills}</td></tr>
              <tr><td>Accuracy</td><td>{acc}%</td></tr>
              <tr><td>Headshots</td><td>{sim.stats.headshots}</td></tr>
              <tr><td>Survivors rescued</td><td>{sim.stats.rescued}</td></tr>
              <tr><td>Items found</td><td>{sim.stats.items}</td></tr>
            </tbody></table>
          </section>
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ result
export function ResultScreen({ sim, meta, summary, onRetry, onCheckpoint, onNext, onMenu, nextLabel, hasCheckpoint }) {
  const r = sim.result
  if (!r) return null
  const win = r.result === 'complete'
  const s = r.stats
  const acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0
  return (
    <div className={'overlay result ' + (win ? 'win' : 'lose')}>
      <div className="panel result-panel">
        <div className="res-kicker">{meta.kicker}</div>
        <h1>{win ? (meta.winTitle || 'MISSION COMPLETE') : r.result === 'failed' ? 'MISSION FAILED' : 'YOU WERE OVERRUN'}</h1>
        <p className="res-sub">{win ? meta.title : r.reason || 'Regroup and try again.'}</p>
        {win && summary?.rank && <div className={'rank r-' + summary.rank}>{summary.rank}</div>}
        <div className="res-grid">
          <div><b>{r.score.toLocaleString()}</b><span>SCORE</span></div>
          <div><b>{mmss(r.time)}</b><span>TIME</span></div>
          <div><b>{s.kills}</b><span>INFECTED DOWN</span></div>
          <div><b>{acc}%</b><span>ACCURACY</span></div>
          <div><b>{s.headshots}</b><span>HEADSHOTS</span></div>
          <div><b>{s.rescued}</b><span>RESCUED</span></div>
        </div>
        {summary?.bonus?.length > 0 && (
          <ul className="obj-bonus">{summary.bonus.map((b, i) => <li key={i} className={b.done ? 'done' : ''}>{b.done ? '✓' : '○'} {b.text}</li>)}</ul>
        )}
        {summary?.record && <p className="res-record">{summary.record}</p>}
        {summary?.achievements?.length > 0 && (
          <div className="ach-list">{summary.achievements.map((a) => <div key={a.id} className="ach"><b>★ {a.name}</b><small>{a.desc}</small></div>)}</div>
        )}
        <div className="res-actions">
          {win && onNext && <button className="btn-primary" onClick={onNext}>{nextLabel || 'CONTINUE'}</button>}
          {!win && hasCheckpoint && <button className="btn-primary" onClick={onCheckpoint}>RETRY FROM CHECKPOINT</button>}
          <button className={!win && !hasCheckpoint ? 'btn-primary' : ''} onClick={onRetry}>{win ? 'REPLAY' : 'RESTART MISSION'}</button>
          <button onClick={onMenu}>MAIN MENU</button>
        </div>
      </div>
    </div>
  )
}

export { TIER }
