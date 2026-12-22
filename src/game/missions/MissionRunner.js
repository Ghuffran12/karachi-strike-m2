// Mission runner: a sequence of objectives (+ optional parallel bonus objectives). Each objective type is data-driven.
//   reach{at,r} zone{zone} interact{id} collect{key,count,marks} rescue{count} clear{groups} kill{count,ztype}
//   encounter{id} survive{time} hold{zone,time} flag{flag} wait{time} custom{test}
import { runAction } from './actions.js'

const P = (sim, a) => (typeof a === 'string' ? sim.map.point(a) : a)

class Obj {
  constructor(def, bonus = false) { this.def = def; this.bonus = bonus; this.done = false; this.t = 0; this.n = 0; this.off = []; this.started = false }
  get id() { return this.def.id }

  begin(sim) {
    const d = this.def
    this.started = true
    this.t = 0
    this.n = 0
    const on = (ev, fn) => this.off.push(sim.on(ev, fn))
    switch (d.type) {
      case 'interact': on('interact:done', (e) => { if (e.id === d.id || e.id === d.target) this.n = 1 }); break
      case 'rescue': this.base = sim.stats.rescued; break
      case 'kill': this.base = sim.stats.kills; on('zombie:killed', (e) => { if (!d.ztype || e.type === d.ztype) this.n++ }); break
      case 'encounter': { const eid = d.encounter || d.id; on('encounter:complete', (e) => { if (e.id === eid) this.n = 1 }); if (!sim.waves.defs.has(eid)) throw new Error('Unknown encounter ' + eid); break }
      case 'flag': on('flag:' + d.flag, () => { this.n = 1 }); if (sim.flags[d.flag]) this.n = 1; break
    }
    if (d.onStart) runAction(sim, d.onStart)
  }

  end() { for (const f of this.off) f(); this.off = [] }

  total(sim) {
    const d = this.def
    switch (d.type) {
      case 'collect': case 'rescue': case 'kill': return d.count || 1
      case 'clear': return (d.groups || [d.group]).reduce((s, g) => s + sim.zombies.groupTotal(g), 0)
      case 'survive': case 'hold': case 'wait': return Math.ceil(d.time)
      case 'encounter': { const e = sim.waves.defs.get(d.encounter || d.id); return e?.waves ? e.waves.length : e?.totalWaves || 0 }
      default: return 0
    }
  }

  /** current progress value (0..total) for HUD */
  value(sim) {
    const d = this.def
    switch (d.type) {
      case 'collect': return Math.min(this.total(sim), sim.player.inv.keys[d.key] || 0)
      case 'rescue': return Math.min(this.total(sim), sim.stats.rescued - this.base)
      case 'kill': return Math.min(this.total(sim), this.n)
      case 'clear': return this.total(sim) - (d.groups || [d.group]).reduce((s, g) => s + sim.zombies.groupAlive(g), 0)
      case 'survive': case 'hold': case 'wait': return Math.min(this.total(sim), Math.floor(this.t))
      case 'encounter': return Math.max(0, (sim.waves.cur?.def.id === (d.encounter || d.id) ? sim.waves.cur.wave - (sim.waves.cur.state === 'active' ? 1 : 0) : 0))
      default: return this.n
    }
  }

  check(sim, dt) {
    const d = this.def
    const p = sim.player
    switch (d.type) {
      case 'reach': { const q = P(sim, d.at); return Math.hypot(q.x - p.x, q.z - p.z) < (d.r || 3.5) && Math.abs((q.y || 0) - p.y) < (d.dy || 2.6) }
      case 'zone': return sim.map.inZone(d.zone, p.x, p.z, p.y)
      case 'interact': case 'flag': case 'encounter': return this.n > 0
      case 'collect': return (p.inv.keys[d.key] || 0) >= (d.count || 1)
      case 'rescue': return sim.stats.rescued - this.base >= (d.count || 1)
      case 'kill': return this.n >= (d.count || 1)
      case 'clear': return (d.groups || [d.group]).every((g) => sim.zombies.groupAlive(g) === 0)
      case 'survive': this.t += dt; return this.t >= d.time
      case 'wait': this.t += dt; return this.t >= d.time
      case 'hold': if (sim.map.inZone(d.zone, p.x, p.z, p.y)) this.t += dt; return this.t >= d.time
      case 'custom': return !!d.test(sim, this)
    }
    return false
  }

  markers(sim) {
    const d = this.def
    const out = []
    const add = (q, label, extra) => { if (q) out.push({ x: q.x, y: q.y || 0, z: q.z, label, ...extra }) }
    switch (d.type) {
      case 'reach': add(P(sim, d.at), d.label || 'OBJECTIVE'); break
      case 'zone': case 'hold': { const q = sim.map.zones[d.zone]; if (q) add({ x: (q.x0 + q.x1) / 2, y: q.y0, z: (q.z0 + q.z1) / 2 }, d.label || 'OBJECTIVE', { r: Math.max(q.x1 - q.x0, q.z1 - q.z0) / 2 }); break }
      case 'interact': { const it = sim.interactables.find((i) => i.id === (d.id || d.target)); if (it && !it.done) add(it, d.label || it.label); break }
      case 'collect': for (const id of d.marks || []) { const pk = sim.pickups.byId.get(id); if (pk && !pk.done) add(pk, d.label || 'ITEM') } if (d.at) add(P(sim, d.at), d.label || 'AREA', { r: 8 }); break
      case 'rescue': for (const n of sim.npcs.list) if (n.rescue && !n.rescued && (!d.ids || d.ids.includes(n.id))) add(n, d.label || 'SURVIVOR'); if (d.to) add(P(sim, d.to), 'SAFE ZONE'); break
      case 'clear': if (d.at) add(P(sim, d.at), d.label || 'CLEAR', { r: d.radius || 10 }); break
      case 'encounter': if (d.at) add(P(sim, d.at), d.label || 'DEFEND'); break
      case 'survive': if (d.at) add(P(sim, d.at), d.label || 'HOLD'); break
      case 'custom': if (d.at) add(P(sim, d.at), d.label || 'OBJECTIVE'); break
    }
    return out
  }

  text(sim) {
    const d = this.def
    let s = typeof d.text === 'function' ? d.text(sim, this) : d.text
    const tot = this.total(sim)
    return s.replace('{n}', this.value(sim)).replace('{total}', tot).replace('{t}', Math.max(0, Math.ceil((d.time || 0) - this.t)))
  }
}

export class MissionRunner {
  constructor(sim) {
    this.sim = sim
    this.def = null
    this.list = []
    this.bonus = []
    this.i = -1
    this.flash = 0
    this.title = ''
  }

  load(def) {
    this.def = def
    this.title = def.title || ''
    this.list = def.objectives.map((o) => new Obj(o))
    this.bonus = (def.bonus || []).map((o) => new Obj(o, true))
    this.i = -1
  }

  get cur() { return this.list[this.i] || null }
  get total() { return this.list.length }

  start() {
    if (this.i >= 0) return
    const sim = this.sim
    if (this.def.onStart) runAction(sim, this.def.onStart)
    this.i = 0
    this.cur.begin(sim)
    for (const b of this.bonus) b.begin(sim)
    sim.emit('objective:start', { id: this.cur.id, index: 0 })
  }

  /** jump forward to an objective by id (scripted). */
  jump(id) {
    const k = this.list.findIndex((o) => o.id === id)
    if (k < 0) return
    this.cur?.end()
    this.i = k
    this.cur.begin(this.sim)
  }

  update(dt) {
    if (this.i < 0 || this.sim.over) return
    this.flash = Math.max(0, this.flash - dt)
    const sim = this.sim
    for (const b of this.bonus) {
      if (b.done) continue
      if (b.check(sim, dt)) {
        b.done = true; b.end()
        sim.addScore(b.def.score || 400, 'BONUS OBJECTIVE')
        sim.toast('BONUS: ' + b.def.text.replace(/\{.*?\}/g, '').trim(), 'good')
        sim.sound('ui_objective', sim.player.x, sim.player.y, sim.player.z, 0.8)
        if (b.def.onComplete) runAction(sim, b.def.onComplete)
      }
    }
    const o = this.cur
    if (!o) return
    if (!o.check(sim, dt)) return
    this.complete(o)
  }

  complete(o) {
    const sim = this.sim
    o.done = true
    o.end()
    sim.addScore(o.def.score ?? 250, 'OBJECTIVE COMPLETE')
    sim.toast('OBJECTIVE COMPLETE', 'good')
    sim.sound('ui_objective', sim.player.x, sim.player.y, sim.player.z, 0.9)
    this.flash = 2.2
    sim.emit('objective:complete', { id: o.id, index: this.i })
    if (o.def.onComplete) runAction(sim, o.def.onComplete)
    if (sim.over) return
    this.i++
    if (this.i >= this.list.length) { this.def.onComplete && runAction(sim, this.def.onComplete); this.i = this.list.length; sim.finish('complete'); return }
    this.cur.begin(sim)
    sim.emit('objective:start', { id: this.cur.id, index: this.i })
  }

  hud() {
    const o = this.cur
    const sim = this.sim
    const markers = []
    let text = '', value = 0, total = 0
    if (o) { text = o.text(sim); total = o.total(sim); value = o.value(sim); markers.push(...o.markers(sim)) }
    for (const b of this.bonus) if (!b.done) for (const m of b.markers(sim)) markers.push({ ...m, bonus: true })
    return {
      title: this.title, text, value, total, index: Math.max(0, this.i), count: this.list.length, flash: this.flash, markers,
      bonus: this.bonus.map((b) => ({ text: b.text(sim), done: b.done })),
      timer: o && (o.def.type === 'survive' || o.def.type === 'hold') ? Math.max(0, o.def.time - o.t) : null,
    }
  }

  snapshot() { return { i: this.i, bonus: this.bonus.map((b) => b.done), t: this.cur?.t || 0 } }
  restore(s) {
    if (!s) return
    this.cur?.end()
    this.i = Math.min(s.i, this.list.length - 1)
    this.list.forEach((o, k) => { o.done = k < this.i })
    s.bonus.forEach((d, k) => { if (this.bonus[k]) this.bonus[k].done = d })
    this.cur.begin(this.sim)
    this.cur.t = s.t || 0
  }
}
