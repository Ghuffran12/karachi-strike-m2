// Sim: the headless game world. Owns every system and the fixed-step loop. No React / three.js imports — it runs in Node
// (tests, auto-play bots) and is rendered by the R3F layer purely from its state.
import { RNG } from './math.js'
import { buildNav } from '../maps/nav.js'
import { GRAPHICS, DIFFICULTY, TIER } from '../characters/characterDefs.js'
import { Player } from '../player/Player.js'
import { PickupSystem } from '../loot/Pickups.js'
import { ZombieSystem } from '../zombies/ZombieSystem.js'
import { WaveManager } from '../zombies/WaveManager.js'
import { NpcSystem } from '../npcs/NpcSystem.js'
import { MissionRunner } from '../missions/MissionRunner.js'
import { runAction } from '../missions/actions.js'

const ONE_SHOT = ['firePressed', 'reload', 'interact', 'jump', 'flashlight', 'slot', 'cycle', 'medkit', 'armor', 'melee', 'lookX', 'lookY']

export class Sim {
  constructor(map, o = {}) {
    this.map = map
    if (!map.nav) buildNav(map)
    this.nav = map.nav
    this.opts = o
    this.mode = o.mode || 'story'
    this.rng = new RNG(o.seed ?? 20240614)
    this.caps = { ...(GRAPHICS[o.graphics] || GRAPHICS.medium) }
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal
    this.tier = TIER[o.tier] || TIER.Normal
    this.time = 0
    this.frame = 0
    this.over = false
    this.result = null
    this.passive = !!o.passive
    this.cinematic = null
    this.noDrops = !!o.noDrops
    this.flags = {}
    this.gates = new Set()
    this.fx = []
    this.sounds = []
    this.toasts = []
    this.feed = []
    this.noiseLog = []
    this.lines = []
    this.line = null
    this.timers = []
    this.triggers = []
    this.interactables = []
    this.targets = []
    this.bots = []
    this.modeCtl = null
    this.motor = null
    this.musicOverride = null
    this.score = 0
    this.lastCheckpoint = null
    this.stats = { shots: 0, hits: 0, headshots: 0, kills: 0, byType: {}, items: 0, crates: 0, healed: 0, damageTaken: 0, rescued: 0 }
    this._ev = {}
    this._carry = {}
    this._cp = null
    this.camera = { x: 0, y: 2, z: 0, fx: 0, fy: 0, fz: -1, fov: 70, yaw: 0, pitch: 0, dist: 3.4, scoped: false, wantDist: 3.4, shoulder: 0.6 }
    this.player = new Player(this, { character: o.character, loadout: o.loadout, startArmor: o.startArmor })
    this.pickups = new PickupSystem(this)
    this.zombies = new ZombieSystem(this)
    this.waves = new WaveManager(this)
    this.npcs = new NpcSystem(this)
    this.mission = new MissionRunner(this)
    this.player.updateCamera(0.5)
  }

  // ------------------------------------------------------------------ events / queues
  on(name, fn) { (this._ev[name] ||= []).push(fn); return () => this.off(name, fn) }
  off(name, fn) { const l = this._ev[name]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1) } }
  emit(name, data) {
    const l = this._ev[name]
    if (l) for (const fn of l.slice()) fn(data)
    const w = this._ev['*']
    if (w) for (const fn of w.slice()) fn(name, data)
  }
  later(sec, fn) { this.timers.push({ t: sec, fn }) }
  runAction(a) { runAction(this, a) }
  sound(id, x, y, z, vol = 1) { if (this.sounds.length < 96) this.sounds.push({ id, x, y, z, vol }) }
  toast(text, kind = 'info') {
    const last = this.toasts[this.toasts.length - 1]
    if (last && last.text === text && last.t > 1.2) { last.t = 3.2; return }
    this.toasts.push({ text, kind, t: 3.2, id: ++this._tid || (this._tid = 1) })
    if (this.toasts.length > 5) this.toasts.shift()
  }
  say({ who = '', text, dur, radio = false }) {
    const d = dur || Math.max(2.4, text.length * 0.055)
    this.lines.push({ who, text, dur: d, t: 0, radio })
    if (this.lines.length > 4) this.lines.shift()
  }
  addScore(n, why = '') {
    this.score += n
    this.feed.push({ n, why, t: 2.4 })
    if (this.feed.length > 5) this.feed.shift()
  }
  setFlag(name, v = true) { this.flags[name] = v; this.emit('flag:' + name, v) }

  /** Everything audible/visible: shots, footsteps, alarms. Wakes infected, scares civilians. */
  noise(x, y, z, radius, kind = 'step') {
    this.noiseLog.push({ x, y, z, r: radius, kind, t: this.time })
    if (this.noiseLog.length > 40) this.noiseLog.shift()
    this.zombies.hearNoise(x, y, z, radius, kind)
    this.modeCtl?.hearNoise?.(x, y, z, radius, kind)
  }

  // ------------------------------------------------------------------ content helpers
  addInteractable(spec) {
    const c = typeof spec.at === 'string' ? this.map.point(spec.at) : spec.at
    const it = { enabled: true, visible: true, once: true, hold: 0, r: 2.4, kind: 'terminal', snd: 'terminal_ok', ...spec, x: c.x, y: c.y ?? this.map.groundHeight(c.x, c.z, 0.1, 99), z: c.z, yaw: c.yaw ?? spec.yaw ?? 0, done: false, uses: 0 }
    this.interactables.push(it)
    return it
  }
  addTrigger(t) {
    const tr = { ...t, fired: false }
    this.triggers.push(tr)
    if (t.on) { const off = this.on(t.on, (e) => { if (tr.fired && t.once !== false) return; if (t.when && !this.flags[t.when]) return; if (t.filter) for (const k in t.filter) if (!e || e[k] !== t.filter[k]) return; tr.fired = true; runAction(this, t.do) }); tr.off = off }
  }
  setGate(id, open = true, quiet = false) {
    const n = this.map.setGateOpen(id, open)
    if (open) this.gates.add(id); else this.gates.delete(id)
    let r = null
    for (const b of this.map.boxes) if (b.gate === id) r = r ? [Math.min(r[0], b.x0), Math.min(r[1], b.z0), Math.max(r[2], b.x1), Math.max(r[3], b.z1)] : [b.x0, b.z0, b.x1, b.z1]
    if (r) this.nav.refresh(r[0] - 1.5, r[1] - 1.5, r[2] + 1.5, r[3] + 1.5)
    this.zombies.flowT = 0
    this.npcs.flows.clear()
    if (!quiet) { this.sound(open ? 'gate_open' : 'gate_close', (r?.[0] ?? 0), 1, (r?.[1] ?? 0), 1); this.toast(open ? 'PATH OPENED' : 'PATH CLOSED', 'info') }
    this.emit('gate', { id, open })
    return n
  }
  finishInteract(it) {
    const inv = this.player.inv
    if (it.needs?.consume) inv.takeKey(it.needs.key, it.needs.count || 1)
    this.sound(it.snd, it.x, it.y, it.z, 0.9)
    it.uses++
    if (it.once) it.done = true
    this.emit('interact:done', { id: it.id })
    if (it.actions) runAction(this, it.actions)
  }
  finish(result, reason = '') {
    if (this.over) return
    this.over = true
    this.result = { result, reason, time: this.time, score: this.score, stats: JSON.parse(JSON.stringify(this.stats)) }
    if (result === 'complete') this.passive = true
    this.emit('mission:end', this.result)
  }

  // ------------------------------------------------------------------ checkpoints
  /** Queues a checkpoint; it is written at the end of the tick so objective progress triggered by the same event is included. */
  checkpoint(name = '') { this._cp = name }
  _writeCheckpoint() {
    const name = this._cp
    this._cp = null
    if (this.over || !this.player.alive) return
    this.lastCheckpoint = this.snapshot()
    this.lastCheckpoint.name = name
    this.toast('CHECKPOINT SAVED', 'info')
    this.sound('ui_checkpoint', this.player.x, this.player.y, this.player.z, 0.7)
    this.emit('checkpoint', this.lastCheckpoint)
  }

  snapshot() {
    const p = this.player
    return {
      v: 1, t: this.time, score: this.score, stats: JSON.parse(JSON.stringify(this.stats)),
      player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, hp: p.hp, armor: p.armor, maxArmor: p.maxArmor, flash: { ...p.flash }, inv: p.inv.snapshot(), weapons: p.weapons.map((w) => (w ? { id: w.id, mag: w.mag } : null)), slot: p.slot },
      killed: this.zombies.killedIds(), picked: this.pickups.snapshot(), rescued: this.npcs.snapshot(), flags: { ...this.flags }, gates: [...this.gates],
      ints: this.interactables.map((i) => ({ id: i.id, e: i.enabled, v: i.visible, d: i.done })), waves: [...this.waves.done], mission: this.mission.snapshot(),
    }
  }

  restore(s) {
    if (!s || s.v !== 1) return false
    const p = this.player
    this.waves.stop(); this.waves.cur = null
    this.zombies.reset()
    this.fx.length = 0; this.toasts.length = 0; this.lines.length = 0; this.line = null; this.noiseLog.length = 0
    this.time = s.t; this.score = s.score; this.stats = JSON.parse(JSON.stringify(s.stats))
    Object.assign(p, { x: s.player.x, y: s.player.y, z: s.player.z, yaw: s.player.yaw, hp: s.player.hp, armor: s.player.armor, maxArmor: s.player.maxArmor, alive: true })
    p.bodyYaw = p.yaw
    p.flash = { ...s.player.flash }
    p.inv.restore(s.player.inv)
    p.weapons = [null, null, null, null, null]
    for (const w of s.player.weapons) if (w) { p.giveWeapon(w.id, true); p.weapons[p.weapons.findIndex((q) => q && q.id === w.id)].mag = w.mag }
    p.slot = s.player.slot
    this.flags = { ...s.flags }
    for (const g of s.gates) this.setGate(g, true, true)
    for (const q of s.ints) { const i = this.interactables.find((x) => x.id === q.id); if (i) { i.enabled = q.e; i.visible = q.v; i.done = q.d } }
    this.zombies.restoreKilled(s.killed)
    this.pickups.restore(s.picked)
    this.npcs.restoreRescued(s.rescued)
    for (const w of s.waves) this.waves.done.add(w)
    this.mission.restore(s.mission)
    this.over = false; this.result = null; this.passive = false
    return true
  }

  // ------------------------------------------------------------------ loop
  /** Advance the world. `inp` is the Player input object (see emptyInput). Queues fx/sounds are valid until the next step. */
  step(dt, inp) {
    if (dt > 0.1) dt = 0.1
    this.fx.length = 0
    this.sounds.length = 0
    const n = Math.max(1, Math.ceil(dt / 0.034))
    const h = dt / n
    for (let i = 0; i < n; i++) {
      if (i === 0) this._tick(h, inp)
      else {
        const c = this._carry
        Object.assign(c, inp)
        for (const k of ONE_SHOT) c[k] = typeof inp[k] === 'number' ? 0 : false
        this._tick(h, c)
      }
    }
    this.frame++
  }

  _tick(h, inp) {
    this.time += h
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; if ((t.t -= h) <= 0) { this.timers.splice(i, 1); t.fn() } }
    if (this.cinematic) { this._feeds(h); return }
    if (this.mission.i < 0 && this.mission.def && this.opts.autoStart !== false) this.mission.start()
    this.player.update(h, this.over && this.result?.result === 'complete' ? { ...inp, fire: false, firePressed: false } : inp)
    this.zombies.update(h)
    this.waves.update(h)
    this.npcs.update(h)
    this.pickups.update(h)
    this.mission.update(h)
    this.modeCtl?.update?.(h)
    this._triggers(h)
    this._feeds(h)
    if (this._cp != null) this._writeCheckpoint()
  }

  _triggerT = 0
  _triggers(h) {
    this._triggerT -= h
    if (this._triggerT > 0) return
    this._triggerT = 0.1
    const p = this.player
    for (const t of this.triggers) {
      if (t.on || (t.fired && t.once !== false)) continue
      if (t.when && !this.flags[t.when]) continue
      let inside = false
      if (t.zone) inside = this.map.inZone(t.zone, p.x, p.z, p.y)
      else if (t.at) { const q = typeof t.at === 'string' ? this.map.point(t.at) : t.at; inside = Math.hypot(q.x - p.x, q.z - p.z) < (t.r || 4) && Math.abs((q.y || 0) - p.y) < (t.dy || 3) }
      if (inside && !t._in) { t.fired = true; runAction(this, t.do) }
      t._in = inside
    }
  }

  _feeds(h) {
    for (let i = this.toasts.length - 1; i >= 0; i--) if ((this.toasts[i].t -= h) <= 0) this.toasts.splice(i, 1)
    for (let i = this.feed.length - 1; i >= 0; i--) if ((this.feed[i].t -= h) <= 0) this.feed.splice(i, 1)
    if (this.line) { this.line.t += h; if (this.line.t >= this.line.dur) this.line = null }
    if (!this.line && this.lines.length) this.line = this.lines.shift()
  }

  // ------------------------------------------------------------------ presentation helpers
  musicState() {
    const o = this.musicOverride
    if (o && this.time < o.until) return o.state
    if (this.over) return this.result?.result === 'complete' ? 'victory' : 'defeat'
    const z = this.zombies
    if (z.boss && z.boss.state !== 'defeated' && z.boss.dist < 70) return 'boss'
    if (z.threat > 0 || (this.waves.cur && this.waves.cur.state === 'active')) return 'combat'
    if (this.bots.some((b) => b.alive && b.alert)) return 'combat'
    if (z.nearAwake > 0) return 'tension'
    if (this.mode === 'freeroam') return 'calm'
    if (this.flags.safeZoneOn && this.map.inZone('safe', this.player.x, this.player.z, this.player.y)) return 'safe'
    return 'explore'
  }

  /** Plain-object snapshot for the HUD (cheap; called ~12x/second). */
  hud() {
    const p = this.player
    const w = p.weapon
    const m = this.mission.hud()
    const z = this.zombies
    const b = z.boss && z.boss.state !== 'defeated' ? { name: z.boss.def.name, hp: z.boss.hp / z.boss.maxHp, phase: z.boss.phase || 0 } : null
    return {
      hp: p.hp, maxHp: p.maxHp, armor: p.armor, maxArmor: p.maxArmor, alive: p.alive,
      weapon: w ? { id: w.id, name: w.def.name, cls: w.def.cls, mag: w.mag, magSize: w.def.mag, reserve: p.inv.ammo[w.def.ammo], reloading: w.reloading, reload: w.reloading && p.reloadTotal ? 1 - Math.max(0, w.reloadT) / p.reloadTotal : 0, ammo: w.def.ammo, auto: !!w.def.auto, burst: w.def.burst || 0 } : null,
      slots: p.weapons.map((q, i) => (q ? { id: q.id, name: q.def.name, cls: q.def.cls, active: i === p.slot } : null)),
      store: p.inv.store, keys: p.inv.keys, ammoAll: p.inv.ammo,
      flash: { on: p.flash.on, battery: p.flash.battery },
      score: this.score, time: this.time, mission: m, prompt: p.prompt ? { text: p.prompt.text, enabled: p.prompt.enabled, hold: p.holding ? p.holding.t / Math.max(0.01, p.holding.target.hold) : 0, needsHold: !!(p.prompt.e && p.prompt.e.hold) } : null,
      wave: this.waves.hud(), boss: b, threat: z.threat, nearAwake: z.nearAwake, noise: p.noiseLevel, crouch: p.crouching, sprint: p.sprinting, aiming: p.aiming, scoped: p.scoped,
      hitMarker: p.hitMarker, hurt: p.hurtT, hurtDir: p.hurtDir, healing: p.healing ? p.healing.t / p.healing.dur : 0, disorient: p.disorient,
      line: this.line, toasts: this.toasts, feed: this.feed, over: this.over, result: this.result, music: this.musicState(),
      spread: w ? p.currentSpread(w) : 0, stats: this.stats, checkpointT: this.lastCheckpoint ? this.lastCheckpoint.t : null,
    }
  }
}
