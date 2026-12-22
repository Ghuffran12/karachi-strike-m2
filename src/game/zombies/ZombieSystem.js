// Infected AI: pooled entities, virtualised dormant groups, full state machine, special classes and bosses.
//  Dormant -> Awakening -> Wandering -> Alerted -> Pursuing -> Attacking -> Stunned -> Defeated
// Wake triggers: proximity, noise (gunfire / sprinting), flashlight, scripted events, damage.
import { ZTYPES, ZSFX } from './zombieDefs.js'
import { stepBody } from '../player/motor.js'
import { clamp, lerpAngle, angleDiff, yawTo } from '../engine/math.js'
import { ITEMS } from '../inventory/itemDefs.js'

let ZID = 1
const ACT_R = 62 // records within this distance of the player become live entities
const DEACT_R = 84
const FLOW_COST = 90 // walking-distance radius covered by the shared chase field
const pick = (arr, rng) => arr[Math.floor(rng.next() * arr.length)]

export class ZombieSystem {
  constructor(sim) {
    this.sim = sim
    this.cap = sim.caps.zombies
    this.pool = []
    this.active = []
    this.records = []
    this.groups = new Map()
    this.flow = sim.nav.newFlow()
    this.flowT = 0
    this.flowNode = -2
    this.actT = 0
    this.attackers = 0
    this.maxAttackers = 3
    this.boss = null
    this.alertToastT = -99
    this.threat = 0 // pursuing zombies within 30 m (drives music)
    this.nearAwake = 0
    const n = Math.ceil(this.cap * 1.7) + 4
    for (let i = 0; i < n; i++) this.pool.push(this._blank())
  }

  _blank() {
    return {
      id: 0, active: false, rec: null, type: 'standard', def: null, scale: 1, wide: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.4, h: 1.8, grounded: true, yaw: 0,
      hp: 1, maxHp: 1, state: 'dormant', st: 0, posture: 'stand', hx: 0, hz: 0, flash: 0, cd: 0, atkDone: false, stunT: 0, deadT: 0,
      wakeDelay: -1, wakeCause: '', lightT: 0, lastSeenX: 0, lastSeenZ: 0, losT: 0, loseT: 0, perceiveT: 0, hasLos: false, wanderT: 0, wx: 0, wz: 0, idleT: 0,
      ringA: 0, speedMul: 1, dmgMul: 1, sndT: 0, hurtSndT: 0, dist: 99, kx: 0, kz: 0, ab: null, group: null, boss: false, leaping: null,
      node: -1, nodeT: 0, nx: 0, nz: 0, invX: 0, invZ: 0, invT: 0, crouching: false, gait: 0, spawnT: 0, hitAnimT: 0, wasPursuing: false,
    }
  }

  // ------------------------------------------------------------------ content
  /** spec: { id, type | mix:{type:n}, count, at:{x,z}|pointName, radius, posture, awake, y } */
  addGroup(spec) {
    const sim = this.sim
    const c = typeof spec.at === 'string' ? sim.map.point(spec.at) : spec.at
    const mix = spec.mix || { [spec.type || 'standard']: spec.count || 1 }
    const postures = Array.isArray(spec.posture) ? spec.posture : [spec.posture || 'stand']
    const cnt = Math.max(1, Math.round(Object.values(mix).reduce((a, b) => a + b, 0) * (spec.noScale ? 1 : sim.diff.zCount)))
    const types = []
    for (const [t, n] of Object.entries(mix)) for (let i = 0; i < n; i++) types.push(t)
    while (types.length > cnt) types.splice(Math.floor(sim.rng.next() * types.length), 1)
    while (types.length < cnt) types.push(types[0] || 'standard')
    const ids = []
    for (let i = 0; i < cnt; i++) {
      let x = c.x, z = c.z, y = spec.y ?? c.y ?? 0
      if (spec.radius && (i > 0 || cnt > 1)) {
        const id = sim.nav.randomNear(c.x, y, c.z, spec.radius, sim.rng)
        if (id >= 0) { const q = sim.nav.pos(id, {}); x = q.x + (sim.rng.next() - 0.5) * 0.4; z = q.z + (sim.rng.next() - 0.5) * 0.4; y = q.y }
      }
      const rec = { id: `${spec.id || 'g'}_${i}`, type: types[i], x, y, z, yaw: sim.rng.next() * 6.28, posture: postures[i % postures.length], group: spec.id || null, state: spec.awake ? 'wandering' : 'dormant', dead: false, instance: null, wake: -1, hp: null, wakeMul: spec.wakeMul || 1 }
      this.records.push(rec)
      ids.push(rec.id)
    }
    if (spec.id) this.groups.set(spec.id, ids)
    return ids
  }

  groupAlive(group) { return this.records.filter((r) => r.group === group && !r.dead).length }
  groupTotal(group) { return this.records.filter((r) => r.group === group).length }

  /** Wake a dormant group (scripted event). */
  wakeGroup(group, delay = 0.2, alert = false) {
    for (const r of this.records) {
      if (r.group !== group || r.dead) continue
      r.wake = delay + this.sim.rng.next() * 1.4
      r.alertOnWake = alert
      if (r.instance) { r.instance.wakeDelay = r.wake; r.instance.wakeCause = 'script'; r.instance.alertOnWake = alert }
    }
  }

  // ------------------------------------------------------------------ pool
  _take() { return this.pool.pop() || null }
  get aliveCount() { let n = 0; for (const z of this.active) if (z.state !== 'defeated') n++; return n }

  _init(z, spec, state) {
    const sim = this.sim
    const def = ZTYPES[spec.type] || ZTYPES.standard
    z.id = ZID++
    z.active = true
    z.type = spec.type
    z.def = def
    z.scale = def.scale
    z.wide = def.wide || 0
    z.x = spec.x; z.y = spec.y; z.z = spec.z
    z.vx = z.vy = z.vz = 0
    z.grounded = true
    z.h = 1.8 * def.scale
    z.r = 0.4 * Math.min(1.5, def.scale)
    z.yaw = spec.yaw ?? 0
    const hpMul = sim.diff.zHp * sim.tier.zHp
    z.maxHp = def.hp * hpMul * (def.boss ? 1 : 0.92 + sim.rng.next() * 0.16)
    z.hp = spec.hp ?? z.maxHp
    z.speedMul = sim.diff.zSpd * sim.tier.zSpd * (def.boss ? 1 : 0.9 + sim.rng.next() * 0.2) * (spec.speedMul || 1)
    z.dmgMul = sim.diff.zDmg * sim.tier.zDmg
    z.posture = spec.posture || 'stand'
    z.state = state
    z.st = 0
    z.hx = spec.x; z.hz = spec.z
    z.flash = 0; z.cd = 0.5 + sim.rng.next(); z.atkDone = false; z.stunT = 0; z.deadT = 0
    z.wakeDelay = -1; z.wakeCause = ''; z.lightT = 0; z.loseT = 0; z.perceiveT = sim.rng.next() * 0.2; z.hasLos = false; z.losT = 0
    z.wanderT = 0; z.idleT = 0; z.kx = z.kz = 0; z.ab = null; z.leaping = null
    z.group = spec.group || null
    z.boss = !!def.boss
    z.rec = spec.rec || null
    z.ringA = sim.rng.next() * 6.28
    z.sndT = 2 + sim.rng.next() * 6
    z.node = -1; z.nodeT = 0; z.nx = z.x; z.nz = z.z; z.invT = 0; z.alertOnWake = false; z.hitAnimT = 0; z.gait = sim.rng.next() * 6.28
    z.crouching = false
    z.dist = Math.hypot(sim.player.x - z.x, sim.player.z - z.z)
    return z
  }

  /** Spawn a live zombie (waves, summons, scripted). Returns null if the pool/cap is exhausted. */
  spawnActive(type, x, y, z, { state = 'alerted', cap = true, group = null } = {}) {
    if (cap && this.aliveCount >= this.cap) return null
    const o = this._take()
    if (!o) return null
    this._init(o, { type, x, y, z, yaw: Math.atan2(-(this.sim.player.x - x), -(this.sim.player.z - z)), group }, state)
    this.active.push(o)
    if (state === 'alerted') { o.lastSeenX = this.sim.player.x; o.lastSeenZ = this.sim.player.z }
    if (o.boss) this.boss = o
    o.spawnT = 0
    return o
  }

  _release(z) {
    const i = this.active.indexOf(z)
    if (i >= 0) this.active.splice(i, 1)
    z.active = false
    if (z.rec) z.rec.instance = null
    if (this.boss === z) this.boss = null
    this.pool.push(z)
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    const sim = this.sim
    const p = sim.player
    this.actT -= dt
    if (this.actT <= 0) { this.actT = 0.3; this._activation() }
    // player-targeted flow field (shared by every pursuing infected)
    // refilled only when the player steps onto a new nav node or a gate changed the grid
    this.flowT -= dt
    if (this.flowT <= 0) {
      this.flowT = 0.3
      const node = sim.nav.nodeAt(p.x, p.y, p.z)
      if (node >= 0 && (node !== this.flowNode || this.flow.version !== sim.nav.version)) { this.flowNode = node; sim.nav.fillFlow(this.flow, node, FLOW_COST) }
    }
    let attackers = 0, threat = 0, near = 0
    for (const z of this.active) {
      if (z.state === 'attacking') attackers++
      if ((z.state === 'pursuing' || z.state === 'attacking') && z.dist < 30) threat++
      if (z.state !== 'dormant' && z.state !== 'defeated' && z.dist < 40) near++
    }
    this.attackers = attackers
    this.maxAttackers = sim.diff.zCount > 1.2 ? 4 : 3
    this.threat = threat
    this.nearAwake = near
    for (let i = this.active.length - 1; i >= 0; i--) {
      const z = this.active[i]
      this._update(z, dt)
      if (z.state === 'defeated' && z.deadT > 6) this._release(z)
      else if (z.state !== 'defeated' && !z.rec && z.dist > 130) { z.hp = 0; this._release(z) } // stray wave members far away
    }
    this._separate()
  }

  _activation() {
    const p = this.sim.player
    for (const r of this.records) {
      if (r.dead || r.instance) continue
      const d = Math.hypot(r.x - p.x, r.z - p.z)
      if (d < ACT_R && this.aliveCount < this.cap) {
        const z = this._take()
        if (!z) break
        this._init(z, { ...r, rec: r }, r.state === 'wandering' ? 'wandering' : 'dormant')
        z.hp = r.hp ?? z.hp
        r.instance = z
        this.active.push(z)
        if (r.wake >= 0) { z.wakeDelay = r.wake; z.wakeCause = 'script'; z.alertOnWake = !!r.alertOnWake }
      }
    }
    for (const z of this.active) {
      if (z.rec && z.state === 'dormant' && z.wakeDelay < 0 && z.dist > DEACT_R) { z.rec.hp = z.hp; this._release(z) }
    }
  }

  _update(z, dt) {
    const sim = this.sim
    const p = sim.player
    z.st += dt
    z.flash = Math.max(0, z.flash - dt * 5)
    z.cd = Math.max(0, z.cd - dt)
    z.hitAnimT = Math.max(0, z.hitAnimT - dt)
    const dx = p.x - z.x, dz = p.z - z.z
    z.dist = Math.hypot(dx, dz)
    if (z.leaping) { this._leapStep(z, dt); return }
    if (z.kx || z.kz) {
      const q = { x: z.x + z.kx * dt, z: z.z + z.kz * dt }
      sim.map.pushOut(q, z.y, z.r, z.h)
      z.x = q.x; z.z = q.z
      z.kx *= Math.max(0, 1 - 7 * dt); z.kz *= Math.max(0, 1 - 7 * dt)
      if (Math.abs(z.kx) + Math.abs(z.kz) < 0.05) z.kx = z.kz = 0
    }
    switch (z.state) {
      case 'dormant': return this._dormant(z, dt)
      case 'awakening': return this._awakening(z, dt)
      case 'wandering': return this._wandering(z, dt)
      case 'alerted': return this._alerted(z, dt)
      case 'pursuing': return this._pursuing(z, dt)
      case 'attacking': return this._attacking(z, dt)
      case 'stunned': return this._stunned(z, dt)
      case 'defeated': return this._defeated(z, dt)
    }
  }

  // ------------------------------------------------------------------ perception
  _perceive(z, dt) {
    z.perceiveT -= dt
    if (z.perceiveT > 0) return z.hasLos
    z.perceiveT = 0.16 + this.sim.rng.next() * 0.08
    const sim = this.sim, p = sim.player, def = z.def
    if (sim.passive || !p.alive) return (z.hasLos = false)
    const night = sim.map.env === 'night' ? 0.82 : 1
    let range = def.sight * night * (p.crouching ? 0.6 : 1) * (p.sprinting ? 1.25 : 1) * (p.flash.on && p.flash.battery > 0 ? 1.35 : 1) * (z.boss ? 1 : 1)
    if (z.hitAnimT > 0 || z.st < 1.2 && z.state === 'alerted') range *= 1.3
    let sees = false
    if (z.dist < range && Math.abs(p.y - z.y) < 4) {
      const ang = Math.abs(angleDiff(z.yaw, yawTo(p.x - z.x, p.z - z.z)))
      if (ang < def.cone / 2 || z.dist < 3.2 || z.state === 'pursuing' || z.state === 'attacking') {
        sees = sim.map.lineClear(z.x, z.y + 1.5 * z.scale, z.z, p.x, p.y + 1.2, p.z)
      }
    }
    z.hasLos = sees
    if (sees) { z.lastSeenX = p.x; z.lastSeenZ = p.z; z.loseT = 0 }
    return sees
  }

  // ------------------------------------------------------------------ movement helpers
  _steer(z, tx, tz, speed, dt, turn = 8) {
    const dx = tx - z.x, dz = tz - z.z
    const d = Math.hypot(dx, dz)
    if (d < 0.08) { stepBody(this.sim.map, z, 0, 0, dt, { accel: 25 }); return d }
    const want = Math.atan2(-dx, -dz)
    z.yaw = lerpAngle(z.yaw, want, clamp(dt * turn, 0, 1))
    const al = Math.max(0.1, Math.cos(angleDiff(z.yaw, want)))
    const blocked = stepBody(this.sim.map, z, (dx / d) * speed * al, (dz / d) * speed * al, dt, { accel: 24 })
    z.blocked = blocked
    return d
  }
  _face(z, tx, tz, dt, turn = 10) {
    z.yaw = lerpAngle(z.yaw, Math.atan2(-(tx - z.x), -(tz - z.z)), clamp(dt * turn, 0, 1))
  }
  _stop(z, dt) { stepBody(this.sim.map, z, 0, 0, dt, { accel: 30 }) }

  /** Next point toward the player along the flow field, refreshed a few times per second. */
  _pathTarget(z, dt) {
    const sim = this.sim, p = sim.player
    z.nodeT -= dt
    if (z.nodeT <= 0) {
      z.nodeT = 0.14 + sim.rng.next() * 0.1
      z.node = sim.nav.nodeAt(z.x, z.y, z.z)
      const nx = sim.nav.flowNext(this.flow, z.node)
      if (nx >= 0) { const q = sim.nav.pos(nx, {}); z.nx = q.x; z.nz = q.z; z.hasPath = true } else z.hasPath = false
    }
    return z.hasPath
  }

  _separate() {
    const a = this.active
    for (let i = 0; i < a.length; i++) {
      const u = a[i]
      if (u.state === 'defeated' || u.state === 'dormant') continue
      for (let j = i + 1; j < a.length; j++) {
        const v = a[j]
        if (v.state === 'defeated' || v.state === 'dormant') continue
        const dx = v.x - u.x, dz = v.z - u.z
        const min = (u.r + v.r) * 0.95
        const d2 = dx * dx + dz * dz
        if (d2 < min * min && d2 > 1e-6 && Math.abs(u.y - v.y) < 1.5) {
          const d = Math.sqrt(d2), push = (min - d) * 0.5
          const nx = dx / d, nz = dz / d
          u.x -= nx * push; u.z -= nz * push; v.x += nx * push; v.z += nz * push
        }
      }
    }
  }

  // ------------------------------------------------------------------ states
  _dormant(z, dt) {
    const sim = this.sim, p = sim.player, def = z.def
    if (z.wakeDelay >= 0) {
      z.wakeDelay -= dt
      if (z.wakeDelay < 0) this._wake(z, z.wakeCause || 'noise')
      return
    }
    z.sndT -= dt
    if (z.sndT <= 0) {
      z.sndT = 5 + sim.rng.next() * 8
      if (z.dist < 24) sim.sound(def.special === 'howler' ? 'z_howler_idle' : pick(ZSFX.idle, sim.rng), z.x, z.y, z.z, 0.5)
    }
    if (sim.passive || !p.alive) return
    // proximity (sprinting wakes from further, crouching from nearer)
    const mult = (p.sprinting ? 1.7 : p.crouching ? 0.55 : 1) * (p.flash.on && p.flash.battery > 0 ? 1.15 : 1) * (z.rec?.wakeMul || 1)
    if (z.dist < def.wake * mult && Math.abs(p.y - z.y) < 2.5) {
      z.wakeDelay = sim.rng.next() * 0.5
      z.wakeCause = 'proximity'
      return
    }
    // flashlight beam
    if (p.flash.on && p.flash.battery > 0 && z.dist < 13) {
      const ang = Math.abs(angleDiff(p.yaw, yawTo(z.x - p.x, z.z - p.z)))
      if (ang < 0.3 && sim.map.lineClear(p.x, p.y + 1.5, p.z, z.x, z.y + 1, z.z)) z.lightT += dt
      else z.lightT = Math.max(0, z.lightT - dt)
      if (z.lightT > 0.9) { z.wakeDelay = 0.1; z.wakeCause = 'light' }
    } else z.lightT = Math.max(0, z.lightT - dt)
  }

  _wake(z, cause) {
    const sim = this.sim
    z.state = 'awakening'
    z.st = 0
    sim.sound(z.boss ? z.def.sfx.roar : z.def.special === 'howler' ? 'z_howler_idle' : pick(ZSFX.awaken, sim.rng), z.x, z.y, z.z, 0.9)
    sim.emit('zombie:awaken', { id: z.id, cause, group: z.group, type: z.type })
    if (z.rec) z.rec.state = 'awake'
  }

  _awakening(z, dt) {
    if (z.st < z.def.awake) return
    const p = this.sim.player
    if (z.alertOnWake || z.wakeCause === 'script' || z.dist < 30) this._alert(z, z.wakeCause)
    else this._toWander(z)
  }

  _toWander(z) {
    z.state = 'wandering'; z.st = 0; z.wanderT = 0
    z.hx = z.x; z.hz = z.z
  }

  _alert(z, cause) {
    const sim = this.sim
    if (z.state === 'defeated') return
    z.state = 'alerted'
    z.st = 0
    z.lastSeenX = sim.player.x; z.lastSeenZ = sim.player.z
    const d = z.def
    const snd = z.boss ? d.sfx.roar : d.special === 'howler' ? 'z_howler_idle' : d.special === 'leaper' ? 'z_leaper_screech' : d.spd > 3.5 ? 'z_fast_alert' : d.scale > 1.2 ? 'z_heavy_roar' : pick(ZSFX.alert, sim.rng)
    sim.sound(snd, z.x, z.y, z.z, 0.9)
    if (z.dist < 24 && sim.time - this.alertToastT > 7) { this.alertToastT = sim.time; sim.toast('INFECTED NEARBY', 'alert'); sim.sound('ui_alert', sim.player.x, sim.player.y, sim.player.z, 0.6) }
    // infected near an alerted one stir (staggered so the whole group never rushes at once)
    for (const o of this.active) {
      if (o === z || o.state !== 'dormant' && o.state !== 'wandering') continue
      const dd = Math.hypot(o.x - z.x, o.z - z.z)
      if (dd < 9) {
        if (o.state === 'dormant') { if (o.wakeDelay < 0) { o.wakeDelay = 0.4 + dd * 0.12 + sim.rng.next() * 0.8; o.wakeCause = 'group'; o.alertOnWake = true } }
        else this._alert(o, 'group')
      }
    }
    sim.emit('zombie:alerted', { id: z.id, cause, type: z.type })
  }

  _wandering(z, dt) {
    const sim = this.sim, def = z.def
    if (this._perceive(z, dt) && !sim.passive) return this._alert(z, 'sight')
    z.sndT -= dt
    if (z.sndT <= 0) { z.sndT = 6 + sim.rng.next() * 8; if (z.dist < 24) sim.sound(pick(ZSFX.idle, sim.rng), z.x, z.y, z.z, 0.45) }
    // investigate a heard noise first
    if (z.invT > 0) {
      z.invT -= dt
      const d = this._steer(z, z.invX, z.invZ, def.wanderSpd * 1.7 * z.speedMul, dt)
      if (d < 1.2) { z.invT = 0; z.idleT = 1.5 }
      return
    }
    z.wanderT -= dt
    if (z.idleT > 0) { z.idleT -= dt; this._stop(z, dt); z.yaw += Math.sin(sim.time * 0.7 + z.id) * dt * 0.6; return }
    if (z.wanderT <= 0) {
      z.wanderT = 3 + sim.rng.next() * 4
      const id = sim.nav.randomNear(z.hx, z.y, z.hz, 9, sim.rng)
      if (id >= 0) { const q = sim.nav.pos(id, {}); z.wx = q.x; z.wz = q.z } else { z.wx = z.hx; z.wz = z.hz }
      if (sim.rng.chance(0.35)) z.idleT = 1.5 + sim.rng.next() * 2.5
    }
    const d = this._steer(z, z.wx, z.wz, def.wanderSpd * z.speedMul, dt, 4)
    if (d < 0.8) z.wanderT = 0
  }

  _alerted(z, dt) {
    const sim = this.sim, def = z.def
    this._stop(z, dt)
    this._face(z, z.lastSeenX, z.lastSeenZ, dt, 9)
    if (z.st >= (def.spd > 3.5 ? 0.25 : z.boss ? 1.4 : 0.55)) { z.state = 'pursuing'; z.st = 0; z.loseT = 0 }
  }

  _pursuing(z, dt) {
    const sim = this.sim, p = sim.player, def = z.def
    if (sim.passive || !p.alive) { return this._toWander(z) }
    this._perceive(z, dt)
    if (!z.hasLos) z.loseT += dt
    // placed infected give up the chase; encounter members (no record) are relentless
    if (z.loseT > 7 && z.dist > 22 && !z.boss && z.rec) { z.hx = z.lastSeenX; z.hz = z.lastSeenZ; return this._toWander(z) }
    if (z.boss) return this._boss(z, dt)
    if (def.special === 'howler') return this._howler(z, dt)
    if (def.special === 'leaper' && this._leaperLogic(z, dt)) return
    this._chase(z, dt)
  }

  _chase(z, dt, speedMul = 1) {
    const sim = this.sim, p = sim.player, def = z.def
    const direct = z.hasLos && z.dist < 9 && Math.abs(p.y - z.y) < 1.3
    let tx, tz
    if (direct) { tx = p.x; tz = p.z } else if (this._pathTarget(z, dt)) { tx = z.nx; tz = z.nz } else { tx = z.lastSeenX; tz = z.lastSeenZ }
    // too many attackers: hover in a ring around the player until a slot frees
    const reach = def.reach * 0.92
    if (this.attackers >= this.maxAttackers && z.dist < 4.2 && z.state === 'pursuing') {
      z.ringA += dt * 0.5
      tx = p.x + Math.cos(z.ringA) * 2.8; tz = p.z + Math.sin(z.ringA) * 2.8
      this._steer(z, tx, tz, def.spd * 0.7 * z.speedMul * speedMul, dt)
      return
    }
    if (def.lean && z.dist > 4) { // runners weave
      const px = -(p.z - z.z) / Math.max(z.dist, 0.1), pz = (p.x - z.x) / Math.max(z.dist, 0.1)
      const w = Math.sin(sim.time * 3.1 + z.id) * 1.1
      tx += px * w; tz += pz * w
    }
    if (z.dist > reach || Math.abs(p.y - z.y) > 1.5) this._steer(z, tx, tz, def.spd * z.speedMul * speedMul, dt)
    else this._stop(z, dt), this._face(z, p.x, p.z, dt)
    if (z.dist <= reach && Math.abs(p.y - z.y) < 1.5 && z.cd <= 0 && this.attackers < this.maxAttackers) this._startAttack(z)
  }

  _startAttack(z) {
    const sim = this.sim, def = z.def
    z.state = 'attacking'
    z.st = 0
    z.atkDone = false
    this.attackers++
    sim.sound(z.boss ? def.sfx.roar : def.spd > 3.5 ? 'z_fast_attack' : pick(ZSFX.attack, sim.rng), z.x, z.y, z.z, 0.8)
  }

  _attacking(z, dt) {
    const sim = this.sim, p = sim.player, def = z.def
    this._stop(z, dt)
    this._face(z, p.x, p.z, dt, 12)
    if (!z.atkDone && z.st >= def.windup) {
      z.atkDone = true
      const reach = def.reach + 0.45
      if (z.dist <= reach && Math.abs(p.y - z.y) < 1.7 && Math.abs(angleDiff(z.yaw, yawTo(p.x - z.x, p.z - z.z))) < 1.2 && !sim.passive) {
        p.hurt(def.dmg * z.dmgMul, z)
        const k = def.scale > 1.2 ? 4.5 : 2
        const d = Math.max(z.dist, 0.1)
        p.vx += ((p.x - z.x) / d) * k; p.vz += ((p.z - z.z) / d) * k
        if (def.scale > 1.2) sim.fx.push({ t: 'shake', a: 0.5 })
      }
    }
    if (z.st >= def.windup + def.recover) { z.state = 'pursuing'; z.st = 0; z.cd = def.cd * (0.9 + sim.rng.next() * 0.3) }
  }

  _stunned(z, dt) {
    this._stop(z, dt)
    z.stunT -= dt
    if (z.stunT <= 0) { z.state = 'pursuing'; z.st = 0; z.cd = 0.4; z.hasLos = true }
  }

  _defeated(z, dt) {
    z.deadT += dt
    this._stop(z, dt)
  }

  // ------------------------------------------------------------------ specials
  _howler(z, dt) {
    const sim = this.sim, p = sim.player, def = z.def
    const ab = z.ab || (z.ab = { cur: null, t: 0, cd: 2.5 })
    ab.cd -= dt
    if (ab.cur === 'scream') {
      this._stop(z, dt); this._face(z, p.x, p.z, dt)
      ab.t += dt
      if (ab.t >= def.screamWindup) { ab.cur = null; ab.cd = def.screamCd; this._scream(z) }
      return
    }
    if (ab.cd <= 0 && (z.hasLos || z.dist < 30)) {
      ab.cur = 'scream'; ab.t = 0
      sim.sound('z_howler_scream', z.x, z.y, z.z, 1)
      sim.fx.push({ t: 'ring', x: z.x, y: z.y + 0.1, z: z.z, r: 3, c: '#5ae0ff', dur: def.screamWindup })
      return
    }
    if (z.dist < 2.0 && z.cd <= 0) return this._startAttack(z)
    if (z.dist < def.keepMin) { // back away while keeping eyes on the player
      this._face(z, p.x, p.z, dt)
      const d = Math.max(z.dist, 0.1)
      stepBody(sim.map, z, ((z.x - p.x) / d) * def.spd * 0.9 * z.speedMul, ((z.z - p.z) / d) * def.spd * 0.9 * z.speedMul, dt, { accel: 20 })
    } else if (z.dist > def.keepMax || !z.hasLos) {
      if (this._pathTarget(z, dt)) this._steer(z, z.nx, z.nz, def.spd * z.speedMul, dt); else this._steer(z, p.x, p.z, def.spd * z.speedMul, dt)
    } else { this._face(z, p.x, p.z, dt); this._stop(z, dt) }
  }

  _scream(z) {
    const sim = this.sim, p = sim.player, def = z.def
    sim.sound('z_howler_scream', z.x, z.y, z.z, 1)
    sim.fx.push({ t: 'ring', x: z.x, y: z.y + 0.2, z: z.z, r: def.screamRadius * 0.25, c: '#5ae0ff', dur: 0.8 })
    let n = 0
    for (const o of this.active) {
      if (o === z || o.state === 'defeated') continue
      const d = Math.hypot(o.x - z.x, o.z - z.z)
      if (d > def.screamRadius) continue
      if (o.state === 'dormant') { if (o.wakeDelay < 0) { o.wakeDelay = 0.3 + d * 0.03 + sim.rng.next() * 0.6; o.wakeCause = 'scream'; o.alertOnWake = true } }
      else if (o.state === 'wandering') this._alert(o, 'scream')
      else if (o.state === 'pursuing' || o.state === 'alerted') { o.lastSeenX = p.x; o.lastSeenZ = p.z }
      n++
    }
    for (const r of this.records) if (!r.dead && !r.instance && Math.hypot(r.x - z.x, r.z - z.z) < def.screamRadius) { r.wake = 0.5 + sim.rng.next(); r.alertOnWake = true }
    if (z.dist < 40 && !sim.passive) { p.disorient = Math.max(p.disorient, 1.8); sim.fx.push({ t: 'shake', a: 0.45 }) }
    sim.toast('HOWLER SCREAM — INFECTED ALERTED', 'alert')
    sim.emit('howler:scream', { id: z.id, alerted: n })
  }

  _leaperLogic(z, dt) {
    const sim = this.sim, p = sim.player, def = z.def
    const ab = z.ab || (z.ab = { cur: null, t: 0, cd: 1.2 })
    ab.cd -= dt
    if (ab.cur === 'wind') {
      this._stop(z, dt); this._face(z, p.x, p.z, dt, 14)
      ab.t += dt
      if (ab.t >= def.leapWindup) { ab.cur = null; this._startLeap(z, p.x, p.z) }
      return true
    }
    if (ab.cd <= 0 && z.hasLos && z.dist >= def.leapMin && z.dist <= def.leapMax && Math.abs(p.y - z.y) < 1.5) {
      ab.cur = 'wind'; ab.t = 0
      sim.sound('z_leaper_screech', z.x, z.y, z.z, 0.9)
      return true
    }
    return false
  }

  _startLeap(z, tx, tz) {
    const def = z.def
    const dx = tx - z.x, dz = tz - z.z
    const d = Math.hypot(dx, dz)
    const reach = Math.min(d, def.leapMax)
    z.leaping = { t: 0, dur: Math.max(0.35, reach / def.leapSpeed), x0: z.x, z0: z.z, y0: z.y, x1: z.x + (dx / d) * reach, z1: z.z + (dz / d) * reach, h: 1.1 + reach * 0.12 }
    z.yaw = Math.atan2(-dx, -dz)
  }

  _leapStep(z, dt) {
    const sim = this.sim, p = sim.player, L = z.leaping
    L.t += dt
    const u = Math.min(1, L.t / L.dur)
    const nx = L.x0 + (L.x1 - L.x0) * u, nz = L.z0 + (L.z1 - L.z0) * u
    const q = { x: nx, z: nz }
    sim.map.pushOut(q, z.y, z.r, z.h)
    z.x = q.x; z.z = q.z
    z.y = L.y0 + Math.sin(u * Math.PI) * L.h
    if (u >= 1) {
      z.leaping = null
      z.y = sim.map.groundHeight(z.x, z.z, 0.3, z.y + 0.7)
      z.vy = 0; z.grounded = true
      sim.sound('z_leaper_land', z.x, z.y, z.z, 0.9)
      sim.fx.push({ t: 'puff', x: z.x, y: z.y + 0.1, z: z.z })
      const dmg = z.def.leapDmg * z.dmgMul
      if (Math.hypot(p.x - z.x, p.z - z.z) < 1.9 && Math.abs(p.y - z.y) < 1.6 && !sim.passive) { p.hurt(dmg, z); p.vx += (p.x - z.x) * 2.5; p.vz += (p.z - z.z) * 2.5 }
      else { // missed: stumbles, a window to shoot it
        z.state = 'stunned'; z.stunT = 0.9; z.st = 0
      }
      if (z.ab) z.ab.cd = z.def.leapCd
      if (z.state !== 'stunned') { z.cd = 0.5 }
    }
  }

  // ------------------------------------------------------------------ bosses
  _boss(z, dt) {
    const sim = this.sim, p = sim.player, def = z.def
    const ab = z.ab || (z.ab = { cur: null, t: 0, phase: 0, cd: { charge: 3, slam: 2, summon: 0, scream: 6, leap: 4 }, dirx: 0, dirz: 0 })
    for (const k in ab.cd) ab.cd[k] -= dt
    const frac = z.hp / z.maxHp
    while (ab.phase < def.phases.length && frac <= def.phases[ab.phase]) {
      ab.phase++
      z.speedMul *= 1.07
      sim.toast(`${def.name} — PHASE ${ab.phase + 1}`, 'alert')
      sim.sound(def.sfx.roar, z.x, z.y, z.z, 1)
      this._summon(z)
    }
    if (ab.cur) return this._bossAbility(z, dt, ab)
    const d = z.dist
    const has = (a) => def.abilities.includes(a)
    if (has('slam') && d < 5.2 && ab.cd.slam <= 0) { ab.cur = 'slam'; ab.t = 0; return sim.sound(def.sfx.roar, z.x, z.y, z.z, 0.8) }
    if (has('charge') && d > 8 && d < 28 && ab.cd.charge <= 0 && z.hasLos) { ab.cur = 'charge'; ab.t = 0; ab.locked = false; return sim.sound(def.sfx.charge, z.x, z.y, z.z, 1) }
    if (has('scream') && ab.cd.scream <= 0 && z.hasLos) { ab.cur = 'scream'; ab.t = 0; return sim.sound('z_howler_scream', z.x, z.y, z.z, 1) }
    if (has('leap') && d > 5 && d < def.leapMax && ab.cd.leap <= 0 && z.hasLos) { ab.cur = 'leap'; ab.t = 0; return sim.sound('z_leaper_screech', z.x, z.y, z.z, 1) }
    this._chase(z, dt)
  }

  _bossAbility(z, dt, ab) {
    const sim = this.sim, p = sim.player, def = z.def
    ab.t += dt
    switch (ab.cur) {
      case 'slam': {
        this._stop(z, dt); this._face(z, p.x, p.z, dt)
        if (ab.t >= 0.9 && !ab.done) {
          ab.done = true
          sim.sound(def.sfx.slam, z.x, z.y, z.z, 1)
          sim.fx.push({ t: 'ring', x: z.x, y: z.y + 0.1, z: z.z, r: 7, c: '#ff8a3a', dur: 0.6 }, { t: 'shake', a: 0.8 })
          const d = Math.hypot(p.x - z.x, p.z - z.z)
          if (d < 7 && p.y - z.y < 0.55 && !sim.passive) { p.hurt(def.dmg * z.dmgMul * (1 - d / 10), z); p.vx += ((p.x - z.x) / Math.max(d, 0.1)) * 6; p.vz += ((p.z - z.z) / Math.max(d, 0.1)) * 6 }
        }
        if (ab.t >= 1.5) { ab.cur = null; ab.done = false; ab.cd.slam = 5 }
        break
      }
      case 'charge': {
        if (ab.t < 1.1) { this._stop(z, dt); this._face(z, p.x, p.z, dt, 5); ab.dirx = p.x - z.x; ab.dirz = p.z - z.z; const l = Math.hypot(ab.dirx, ab.dirz) || 1; ab.dirx /= l; ab.dirz /= l; if (ab.t > 0.2) sim.fx.push({ t: 'glow', x: z.x, y: z.y + 1, z: z.z }); break }
        if (ab.t < 2.3) {
          const blocked = stepBody(sim.map, z, ab.dirx * 15, ab.dirz * 15, dt, { accel: 80 })
          z.yaw = Math.atan2(-ab.dirx, -ab.dirz)
          const d = Math.hypot(p.x - z.x, p.z - z.z)
          if (d < 2.0 && Math.abs(p.y - z.y) < 1.6 && !ab.hit && !sim.passive) { ab.hit = true; p.hurt(def.dmg * 1.1 * z.dmgMul, z); p.vx += ab.dirx * 9; p.vz += ab.dirz * 9; sim.fx.push({ t: 'shake', a: 0.7 }) }
          if (blocked) { ab.cur = null; ab.hit = false; ab.cd.charge = 7; z.state = 'stunned'; z.stunT = 2.4; z.st = 0; sim.sound(def.sfx.slam, z.x, z.y, z.z, 1); sim.fx.push({ t: 'shake', a: 0.9 }); sim.toast('THE WARDEN IS STUNNED — ATTACK NOW', 'alert') }
          break
        }
        ab.cur = null; ab.hit = false; ab.cd.charge = 7
        break
      }
      case 'summon': {
        this._stop(z, dt)
        if (ab.t >= 1) { ab.cur = null; this._summon(z) }
        break
      }
      case 'scream': {
        this._stop(z, dt); this._face(z, p.x, p.z, dt)
        if (ab.t >= def.screamWindup) { ab.cur = null; ab.cd.scream = def.screamCd; this._scream(z) }
        break
      }
      case 'leap': {
        this._stop(z, dt); this._face(z, p.x, p.z, dt, 14)
        if (ab.t >= def.leapWindup) { ab.cur = null; ab.cd.leap = def.leapCd; this._startLeap(z, p.x, p.z) }
        break
      }
    }
  }

  _summon(z) {
    const sim = this.sim, s = z.def.summon
    if (!s) return
    let made = 0
    for (let i = 0; i < s.count; i++) {
      const id = sim.nav.randomNear(z.x, z.y, z.z, 6, sim.rng)
      if (id < 0) continue
      const q = sim.nav.pos(id, {})
      if (Math.hypot(q.x - z.x, q.z - z.z) < 2.5) continue
      if (this.spawnActive(s.type, q.x, q.y, q.z, { cap: false })) made++
    }
    if (made) { sim.toast('REINFORCEMENTS INCOMING', 'alert'); sim.sound(z.def.sfx?.roar || 'z_alert_1', z.x, z.y, z.z, 0.9) }
  }

  // ------------------------------------------------------------------ damage / noise
  /** opts: { head, stun, knock, dir:[x,z], nonlethal } */
  damage(z, amount, opts = {}) {
    const sim = this.sim
    if (z.state === 'defeated' || amount <= 0) return false
    const wasDormant = z.state === 'dormant' || z.state === 'awakening' || z.state === 'wandering'
    z.hp -= amount
    z.flash = 1
    z.hitAnimT = 0.25
    if (z.boss && !z.def.sfx) { /* none */ }
    if (z.hurtSndT <= 0 || sim.time - z.hurtSndT > 0.35) { z.hurtSndT = sim.time; sim.sound(z.boss ? z.def.sfx.hurt : pick(ZSFX.hurt, sim.rng), z.x, z.y, z.z, 0.7) }
    if (z.state === 'dormant' || z.state === 'awakening') { z.posture = 'stand'; z.wakeDelay = -1 }
    if (z.hp <= 0 && !opts.nonlethal) return this._defeat(z, opts)
    if (z.hp <= 1 && opts.nonlethal) z.hp = 1 // non-lethal tools never finish an infected
    if (opts.knock && z.def.stunRes < 0.8) { const [dx, dz] = opts.dir || [0, 0]; z.kx += dx * opts.knock * 4; z.kz += dz * opts.knock * 4 }
    const flinch = amount >= z.maxHp * 0.4 && !z.boss
    if (opts.stun || flinch) this.stun(z, (opts.stun || 0.4))
    else if (wasDormant) { z.state = 'alerted'; z.st = 0; z.lastSeenX = sim.player.x; z.lastSeenZ = sim.player.z; z.posture = 'stand' }
    else if (z.state === 'wandering') this._alert(z, 'hit')
    z.lastSeenX = sim.player.x; z.lastSeenZ = sim.player.z; z.loseT = 0
    if (z.boss) sim.emit('boss:hurt', { hp: z.hp / z.maxHp })
    return true
  }

  stun(z, dur) {
    if (z.state === 'defeated') return
    dur *= 1 - z.def.stunRes
    if (dur < 0.15) return
    if (z.state === 'dormant' || z.state === 'awakening') { z.posture = 'stand' }
    z.state = 'stunned'; z.stunT = Math.max(z.stunT * (z.state === 'stunned' ? 1 : 0), dur); z.st = 0; z.atkDone = true
    this.sim.fx.push({ t: 'spark', x: z.x, y: z.y + 1.5 * z.scale, z: z.z, c: '#5ac8ff' })
  }

  _defeat(z, opts) {
    const sim = this.sim
    z.state = 'defeated'
    z.st = 0
    z.deadT = 0
    z.leaping = null
    z.hp = 0
    if (z.rec) { z.rec.dead = true; z.rec.instance = z }
    sim.sound(z.boss ? z.def.sfx.die : pick(ZSFX.die, sim.rng), z.x, z.y, z.z, 0.9)
    sim.stats.kills++
    sim.stats.byType[z.type] = (sim.stats.byType[z.type] || 0) + 1
    sim.addScore(Math.round(z.def.score * (opts.head ? 1.25 : 1)), z.boss ? 'BOSS DEFEATED' : opts.head ? 'HEADSHOT' : null)
    sim.emit('zombie:killed', { id: z.id, type: z.type, head: !!opts.head, group: z.group, boss: z.boss, x: z.x, z: z.z })
    this._drops(z)
    if (z.boss) { sim.emit('boss:defeated', { type: z.type }); sim.toast(`${z.def.name} DEFEATED`, 'good') }
    return true
  }

  _drops(z) {
    const sim = this.sim, loot = sim.diff.loot
    const drop = (item, qty) => sim.pickups.drop(item, z.x, z.z, qty)
    if (z.boss) { drop('medkit_adv'); drop('armor_pack'); drop('ammo_mixed'); return }
    if (sim.noDrops) return
    const r = sim.rng.next()
    if (r < 0.16 * loot) {
      const owned = sim.player.weapons.filter(Boolean)
      const w = owned.length ? owned[Math.floor(sim.rng.next() * owned.length)] : null
      drop(w ? `ammo_${w.def.ammo}` : 'ammo_pistol')
    } else if (r < 0.2 * loot + 0.0) drop('health_pack')
    else if (r < 0.235 * loot) drop('medkit')
    else if (r < 0.255 * loot) drop('armor_pack')
    else if (r < 0.28 * loot) drop('battery')
  }

  hearNoise(x, y, z, radius, kind) {
    const sim = this.sim
    if (sim.passive) return
    const quiet = kind === 'step' ? 0.55 : 1
    for (const o of this.active) {
      if (o.state === 'defeated') continue
      const d = Math.hypot(o.x - x, o.z - z)
      if (d > radius) continue
      const f = 1 - d / radius
      if (o.state === 'dormant') {
        if (o.wakeDelay < 0 && sim.rng.next() < clamp(0.3 + f * 0.9, 0, 1) * quiet) { o.wakeDelay = 0.2 + sim.rng.next() * 1.6; o.wakeCause = 'noise' }
      } else if (o.state === 'wandering') {
        if (kind === 'shot' && d < radius * 0.75) this._alert(o, 'noise')
        else { o.invX = x; o.invZ = z; o.invT = 6 }
      } else if ((o.state === 'pursuing' || o.state === 'alerted') && !o.hasLos) { o.lastSeenX = x; o.lastSeenZ = z }
    }
    for (const r of this.records) {
      if (r.dead || r.instance || r.wake >= 0) continue
      if (Math.hypot(r.x - x, r.z - z) < radius * 0.8 && sim.rng.next() < 0.6 * quiet) { r.wake = 0.3 + sim.rng.next() * 1.5; r.alertOnWake = kind === 'shot' }
    }
  }

  // ------------------------------------------------------------------ persistence
  killedIds() { return this.records.filter((r) => r.dead).map((r) => r.id) }
  /** Drops every live entity (used when a checkpoint is reloaded); placed records go back to their initial state. */
  reset() {
    for (const z of this.active.slice()) this._release(z)
    this.active.length = 0
    for (const r of this.records) { r.instance = null; r.wake = -1; r.dead = false; r.hp = null; r.state = r.state === 'awake' ? 'dormant' : r.state }
    this.attackers = 0; this.threat = 0; this.nearAwake = 0; this.boss = null
  }

  restoreKilled(ids) {
    const set = new Set(ids || [])
    for (const r of this.records) if (set.has(r.id)) { r.dead = true; if (r.instance) { this._release(r.instance) } }
  }
}
