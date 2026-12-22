// Declarative mission/scripting actions. Content files describe *what* happens ({do:'say', ...}); this file is the single
// place that knows *how*. Every action may carry `after: seconds` (delay) and `when: flagName` (condition).
import { collectItem } from '../loot/Pickups.js'

const pt = (s, a) => (typeof a === 'string' ? s.map.point(a) : a)
const find = (s, id) => s.interactables.find((i) => i.id === id)

export const ACTIONS = {
  say: (s, a) => s.say({ who: a.who, text: a.text, dur: a.dur, radio: a.radio }),
  toast: (s, a) => s.toast(a.text, a.kind || 'info'),
  wake: (s, a) => s.zombies.wakeGroup(a.group, a.delay ?? 0.2, !!a.alert),
  encounter: (s, a) => s.waves.start(a.id),
  gate: (s, a) => s.setGate(a.id, a.open ?? true, a.quiet),
  enable: (s, a) => { const i = find(s, a.id); if (i) i.enabled = true },
  disable: (s, a) => { const i = find(s, a.id); if (i) i.enabled = false },
  show: (s, a) => { const i = find(s, a.id); if (i) i.visible = true },
  hide: (s, a) => { const i = find(s, a.id); if (i) i.visible = false },
  give: (s, a) => collectItem(s, a.item, a.qty, true),
  spawn: (s, a) => {
    const c = pt(s, a.at)
    for (let k = 0; k < (a.count || 1); k++) {
      const o = a.radius ? s.nav.randomNear(c.x, c.y || 0, c.z, a.radius, s.rng) : -1
      const q = o >= 0 ? s.nav.pos(o, {}) : c
      s.zombies.spawnActive(a.type || 'standard', q.x, q.y || 0, q.z, { state: a.state || 'alerted', cap: false, group: a.group || null })
    }
  },
  music: (s, a) => { s.musicOverride = a.state ? { state: a.state, until: a.dur ? s.time + a.dur : Infinity } : null },
  checkpoint: (s, a) => s.checkpoint(a.name),
  flag: (s, a) => s.setFlag(a.name, a.value ?? true),
  score: (s, a) => s.addScore(a.n, a.why || 'BONUS'),
  sound: (s, a) => { const c = a.at ? pt(s, a.at) : s.player; s.sound(a.id, c.x, c.y || 0, c.z, a.vol ?? 1) },
  shake: (s, a) => s.fx.push({ t: 'shake', a: a.a ?? 0.4 }),
  cinematic: (s, a) => s.emit('cinematic:request', { id: a.id }),
  fail: (s, a) => s.finish('failed', a.text),
  complete: (s) => s.finish('complete'),
  safezone: (s, a) => { s.flags.safeZoneOn = a.on !== false },
  noise: (s, a) => { const c = pt(s, a.at); s.noise(c.x, c.y || 0, c.z, a.r || 30, a.kind || 'alarm') },
  objective: (s, a) => s.mission.jump(a.id),
  blackout: (s, a) => { s.flags.blackout = a.on !== false; s.emit('env:blackout', { on: s.flags.blackout }) },
  light: (s, a) => s.emit('env:lights', a),
}

export function runAction(sim, a) {
  if (!a) return
  if (Array.isArray(a)) { for (const x of a) runAction(sim, x); return }
  if (a.when && !sim.flags[a.when]) return
  if (a.after > 0) { sim.later(a.after, () => runAction(sim, { ...a, after: 0 })); return }
  const f = ACTIONS[a.do]
  if (!f) throw new Error('Unknown action: ' + a.do)
  f(sim, a)
}
