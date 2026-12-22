// Wave / encounter manager. Tracks wave number, active enemies, distribution, difficulty, spawn limits,
// remaining enemies, completion state and reward. Spawns only at controlled points, never unlimited.
import { ZTYPES } from './zombieDefs.js'

/** Procedural wave composition for endless Survival (n starts at 1). Boss every 5th wave. */
export function genWave(n) {
  if (n % 5 === 0) {
    const bossType = n % 10 === 0 ? 'conductor' : 'warden'
    return { [bossType]: 1, standard: 4 + n, fast: Math.floor(n / 2) }
  }
  const w = { standard: 4 + Math.floor(n * 1.8) }
  if (n >= 3) w.fast = Math.floor((n - 1) * 1.2)
  if (n >= 4) w.heavy = Math.floor(n / 4)
  if (n >= 4 && n % 3 === 1) w.leaper = 1 + Math.floor(n / 8)
  if (n >= 6 && n % 3 === 0) w.howler = 1
  return w
}

export class WaveManager {
  constructor(sim) {
    this.sim = sim
    this.defs = new Map()
    this.cur = null
    this.done = new Set()
    sim.on('zombie:killed', (e) => { if (this.cur && e.group === 'enc:' + this.cur.def.id) this.cur.killed++ })
  }

  define(def) { this.defs.set(def.id, def) }

  start(id) {
    const def = typeof id === 'string' ? this.defs.get(id) : id
    if (!def) throw new Error('Unknown encounter ' + id)
    if (this.cur && !this.cur.finished) return false
    this.cur = { def, wave: 0, state: 'intro', t: 2.2, queue: [], total: 0, killed: 0, spawnT: 0, finished: false, reward: 0, noDamage: true, startHp: this.sim.player.hp }
    this.sim.emit('encounter:start', { id: def.id })
    return true
  }

  get active() { return !!this.cur && !this.cur.finished }
  get id() { return this.cur?.def.id || null }

  _compose(c, n) {
    const def = c.def
    const comp = def.waves ? def.waves[Math.min(n - 1, def.waves.length - 1)] : def.gen ? def.gen(n) : null
    return comp
  }

  _beginWave(c) {
    const sim = this.sim
    c.wave++
    const comp = this._compose(c, c.wave)
    const q = []
    for (const [t, cnt] of Object.entries(comp)) {
      const boss = ZTYPES[t]?.boss
      const k = boss ? cnt : Math.max(1, Math.round(cnt * (c.def.fixed ? 1 : sim.diff.zCount)))
      for (let i = 0; i < k; i++) q.push(t)
    }
    // shuffle, bosses first so the player sees the warning
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(sim.rng.next() * (i + 1)); [q[i], q[j]] = [q[j], q[i]] }
    q.sort((a, b) => (ZTYPES[b].boss ? 1 : 0) - (ZTYPES[a].boss ? 1 : 0))
    c.queue = q
    c.total = q.length
    c.killed = 0
    c.state = 'active'
    c.spawnT = 0.6
    c.startHp = sim.player.hp
    c.noDamage = true
    const total = c.def.waves ? c.def.waves.length : c.def.totalWaves || 0
    const hasBoss = q.some((t) => ZTYPES[t].boss)
    sim.toast(hasBoss ? 'WARNING: BOSS ENCOUNTER' : `NEW WAVE STARTED${total ? ` — ${c.wave}/${total}` : ` — ${c.wave}`}`, hasBoss ? 'alert' : 'wave')
    sim.sound(hasBoss ? 'ui_boss_warning' : 'ui_wave_start', sim.player.x, sim.player.y, sim.player.z, 0.9)
    sim.emit('wave:start', { id: c.def.id, wave: c.wave, total: c.total, boss: hasBoss })
  }

  /**
   * Where the next enemy arrives. Named spawn points are used when the player's chase field reaches them
   * (so every arrival can actually walk to the player); otherwise a hidden spot a fixed walking distance
   * away is sampled from the field itself. Never inside line of sight, never closer than 14 m.
   */
  _spawnPoint(c) {
    const sim = this.sim, p = sim.player, nav = sim.nav
    const flow = sim.zombies.flow
    const covered = flow.target >= 0 && sim.zombies.flowNode >= 0
    const lo = c.def.spawnMin || 34, hi = c.def.spawnMax || 78
    const hidden = (x, y, z) => Math.hypot(x - p.x, z - p.z) >= 14 && !sim.map.lineClear(x, y + 1.5, z, p.x, p.y + 1.4, p.z)
    const pts = (c.def.spawns || []).map((n) => sim.map.point(n)).filter(Boolean)
    let best = null
    for (let k = 0; k < 10 && pts.length; k++) {
      const q = pts[Math.floor(sim.rng.next() * pts.length)]
      const d = Math.hypot(q.x - p.x, q.z - p.z)
      if (d < 14) continue
      if (covered && nav.flowCost(flow, nav.nodeAt(q.x, q.y || 0, q.z)) > hi) continue // too far to ever arrive
      if (d >= 60 || hidden(q.x, q.y || 0, q.z)) return q
      best = best || q
    }
    const s = covered ? nav.sampleFlow(flow, lo, hi, sim.rng, hidden) || nav.sampleFlow(flow, lo * 0.6, hi, sim.rng) : null
    return s || best || pts[0] || null
  }

  update(dt) {
    const c = this.cur
    if (!c || c.finished) return
    const sim = this.sim
    if (sim.player.hp < c.startHp - 0.5) c.noDamage = false
    if (c.state === 'intro') { c.t -= dt; if (c.t <= 0) this._beginWave(c); return }
    if (c.state === 'intermission') {
      c.t -= dt
      if (c.t <= 0) this._beginWave(c)
      return
    }
    if (c.state !== 'active') return
    const alive = sim.zombies.active.filter((z) => z.group === 'enc:' + c.def.id && z.state !== 'defeated').length
    const cap = Math.min(c.def.cap || 12, sim.zombies.cap)
    c.spawnT -= dt
    if (c.queue.length && c.spawnT <= 0 && alive < cap) {
      const t = c.queue[0]
      const boss = ZTYPES[t].boss
      const sp = boss && c.def.bossAt ? sim.map.point(c.def.bossAt) : this._spawnPoint(c)
      if (sp) {
        const z = sim.zombies.spawnActive(t, sp.x, sp.y || 0, sp.z, { state: 'alerted', cap: !boss, group: 'enc:' + c.def.id })
        if (z) { c.queue.shift(); c.spawnT = 0.5 + sim.rng.next() * 0.6 } else c.spawnT = 0.5
      } else c.queue.shift()
    }
    if (!c.queue.length && alive === 0) this._clear(c)
  }

  _clear(c) {
    const sim = this.sim
    const n = c.wave
    const reward = Math.round((220 * n + (c.noDamage ? 150 * n : 0)) * sim.diff.score)
    c.reward += reward
    sim.addScore(reward, 'WAVE REWARD')
    sim.toast(`WAVE ${n} COMPLETED`, 'good')
    sim.sound('ui_wave_clear', sim.player.x, sim.player.y, sim.player.z, 0.9)
    const where = c.def.drop ? sim.map.point(c.def.drop) : sim.player
    const d = (item) => sim.pickups.add({ item, x: where.x + (sim.rng.next() - 0.5) * 3, z: where.z + (sim.rng.next() - 0.5) * 3, ttl: 0 })
    d('ammo_mixed')
    if (n % 2 === 0) d('medkit')
    if (n % 3 === 0) d('armor_pack')
    sim.emit('wave:clear', { id: c.def.id, wave: n, reward, noDamage: c.noDamage })
    const total = c.def.waves ? c.def.waves.length : c.def.totalWaves || 0
    if (total && n >= total) {
      c.finished = true
      c.state = 'complete'
      this.done.add(c.def.id)
      sim.emit('encounter:complete', { id: c.def.id, waves: n, reward: c.reward })
    } else {
      c.state = 'intermission'
      c.t = c.def.intermission ?? 7
    }
  }

  /** Abort without completing (e.g. mode ended). */
  stop() { if (this.cur) this.cur.finished = true }

  hud() {
    const c = this.cur
    if (!c || c.finished && c.state !== 'complete') return null
    const alive = this.sim.zombies.active.filter((z) => z.group === 'enc:' + c.def.id && z.state !== 'defeated').length
    return {
      id: c.def.id, wave: c.wave, total: c.def.waves ? c.def.waves.length : c.def.totalWaves || 0, state: c.state,
      remaining: c.state === 'active' ? c.queue.length + alive : 0, enemies: alive, countdown: c.state === 'intermission' || c.state === 'intro' ? Math.max(0, c.t) : 0,
    }
  }
}
