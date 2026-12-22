// Civilians and animals. Locally scripted behaviour with distance-based activation.
// Children and animals are protected: never targets, never infected, never harmed.
import { ROLES, makeLook, LINES, NAMES_M, NAMES_F } from './npcDefs.js'
import { stepBody } from '../player/motor.js'
import { clamp, lerpAngle, yawTo } from '../engine/math.js'

let NID = 1
const ACTIVE_R = 52

export class NpcSystem {
  constructor(sim) {
    this.sim = sim
    this.list = []
    this.animals = []
    this.flows = new Map()
    this.fearT = 0
    this.murmurT = 3
  }

  /**
   * spec: { role, at, behavior, count, radius, id, name, rescue:{mode,zone}, lines, patrol:[points], partner,
   *         safe:zoneName, female, talkable, face:yaw|'player', onTalk:[actions], prompt }
   */
  add(spec) {
    const sim = this.sim
    const c = typeof spec.at === 'string' ? sim.map.point(spec.at) : spec.at
    const out = []
    const count = spec.count || 1
    for (let i = 0; i < count; i++) {
      let x = c.x, z = c.z, y = c.y ?? 0
      if (count > 1 || spec.radius) {
        const id = sim.nav.randomNear(c.x, y, c.z, spec.radius || 3, sim.rng)
        if (id >= 0) { const q = sim.nav.pos(id, {}); x = q.x; z = q.z; y = q.y }
      }
      const role = spec.role || 'resident'
      const look = spec.look || makeLook(role, sim.rng, spec.female ?? null)
      const n = {
        id: spec.id && count === 1 ? spec.id : `${spec.id || 'npc'}_${NID++}`, role, role0: ROLES[role] || ROLES.resident, look,
        name: spec.name || (look.female ? NAMES_F : NAMES_M)[Math.floor(sim.rng.next() * 10)] + ' (' + (ROLES[role]?.label || 'Resident') + ')',
        x, y, z, vx: 0, vy: 0, vz: 0, r: 0.35, h: 1.75 * (look.scale || 1), grounded: true, yaw: spec.yaw ?? sim.rng.next() * 6.28,
        state: spec.state || spec.behavior || 'idle', behavior: spec.behavior || 'idle', st: sim.rng.next() * 3, home: { x, z }, safe: spec.safe || null,
        patrol: spec.patrol ? spec.patrol.map((p) => (typeof p === 'string' ? sim.map.point(p) : p)) : null, patrolI: 0,
        brave: spec.brave ?? ROLES[role]?.brave ?? false, speed: ROLES[role]?.speed || 1.1, active: false, talkable: spec.talkable !== false,
        lines: spec.lines || LINES[role] || LINES.resident, lineI: 0, rescue: spec.rescue ? { ...spec.rescue, started: false } : null, rescued: false,
        onTalk: spec.onTalk || null, prompt: spec.prompt || (spec.rescue ? 'HELP SURVIVOR' : 'TALK'), partner: spec.partner || null,
        scale: look.scale || 1, kid: role === 'child', fear: 0, wanderT: 0, tx: x, tz: z, talkT: 0, lookT: 0, headYaw: 0, anim: 'idle', inside: false, hostile: false,
        faceYaw: spec.face ?? null, speedNow: 0, lineT: 0,
      }
      if (n.rescue) { n.state = 'trapped'; n.safe = n.rescue.zone }
      this.list.push(n)
      out.push(n)
    }
    return out
  }

  addAnimal(spec) {
    const sim = this.sim
    const c = typeof spec.at === 'string' ? sim.map.point(spec.at) : spec.at
    const kind = spec.kind || 'dog'
    const a = {
      id: `${kind}_${NID++}`, kind, x: c.x + (spec.dx || 0), y: c.y ?? 0, z: c.z + (spec.dz || 0), vx: 0, vy: 0, vz: 0, r: 0.3, h: 0.8, grounded: true,
      yaw: sim.rng.next() * 6.28, state: spec.state || 'idle', st: sim.rng.next() * 4, home: { x: c.x, z: c.z }, color: spec.color ?? [0x8a6a3a, 0x4a3a2a, 0xc8b08a, 0x2a2a2a, 0xd8d0c0][Math.floor(sim.rng.next() * 5)],
      active: false, tx: c.x, tz: c.z, speed: kind === 'dog' ? 2.0 : 1.6, safe: spec.safe || null, barkT: 4 + sim.rng.next() * 12, scale: kind === 'dog' ? 1 : 0.7, fear: 0, bark: 0,
    }
    this.animals.push(a)
    return a
  }

  safeFlow(zone) {
    let f = this.flows.get(zone)
    if (f) return f
    const sim = this.sim
    const q = sim.map.zones[zone]
    if (!q) return null
    const node = sim.nav.nodeAt((q.x0 + q.x1) / 2, 0, (q.z0 + q.z1) / 2)
    f = sim.nav.newFlow()
    sim.nav.fillFlow(f, node, 200)
    this.flows.set(zone, f)
    return f
  }

  // ------------------------------------------------------------------ player interaction
  interact(n) {
    const sim = this.sim
    n.yaw = yawTo(sim.player.x - n.x, sim.player.z - n.z)
    n.talkT = 3
    if (n.rescue && !n.rescued) {
      if (!n.rescue.started) {
        n.rescue.started = true
        if (n.rescue.mode === 'follow') {
          n.state = 'follow'
          sim.say({ who: n.name, text: n.rescue.line || 'Please... lead the way. We will stay close behind you.', dur: 4 })
          sim.toast('SURVIVOR FOLLOWING — LEAD THEM TO THE SAFE ZONE', 'info')
          sim.emit('npc:following', { id: n.id })
        } else this.rescue(n)
      } else sim.say({ who: n.name, text: 'I am right behind you!', dur: 2 })
    } else {
      const line = n.lines[n.lineI++ % n.lines.length]
      sim.say({ who: n.name, text: line, dur: 4 })
      sim.sound('civ_mumble_' + (1 + Math.floor(sim.rng.next() * 3)), n.x, n.y, n.z, 0.5)
    }
    if (n.onTalk) { for (const a of n.onTalk) sim.runAction(a); if (!n.onTalkRepeat) n.onTalk = null }
    sim.emit('npc:talked', { id: n.id })
  }

  rescue(n) {
    const sim = this.sim
    n.rescued = true
    n.state = 'safe'
    n.prompt = 'TALK'
    n.lines = ['Thank you. Thank you for coming.', 'We will wait here for the convoy.']
    sim.stats.rescued++
    sim.addScore(500, 'SURVIVOR RESCUED')
    sim.toast('SURVIVOR RESCUED', 'good')
    sim.sound('rescue_thanks', n.x, n.y, n.z, 0.9)
    sim.emit('npc:rescued', { id: n.id })
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    const sim = this.sim
    const p = sim.player
    this.fearT -= dt
    const doFear = this.fearT <= 0
    if (doFear) this.fearT = 0.4
    // prune old noises
    const nl = sim.noiseLog
    while (nl.length && sim.time - nl[0].t > 3) nl.shift()
    let activeCount = 0
    for (const n of this.list) {
      const d = Math.hypot(n.x - p.x, n.z - p.z)
      n.dist = d
      n.active = d < ACTIVE_R && activeCount < sim.caps.npcs + 10
      if (!n.active) continue
      activeCount++
      this._npc(n, dt, doFear)
    }
    for (const a of this.animals) {
      const d = Math.hypot(a.x - p.x, a.z - p.z)
      a.dist = d
      a.active = d < ACTIVE_R
      if (a.active) this._animal(a, dt, doFear)
    }
    // ambient murmur from nearby talking groups
    this.murmurT -= dt
    if (this.murmurT <= 0) {
      this.murmurT = 5 + sim.rng.next() * 6
      const t = this.list.filter((n) => n.active && n.dist < 16 && n.anim === 'talk')
      if (t.length) { const n = t[Math.floor(sim.rng.next() * t.length)]; sim.sound('civ_mumble_' + (1 + Math.floor(sim.rng.next() * 3)), n.x, n.y, n.z, 0.35) }
    }
  }

  _fear(n) {
    const sim = this.sim
    let f = 0
    for (const z of sim.zombies.active) {
      if (z.state === 'dormant' || z.state === 'defeated') continue
      const d = Math.hypot(z.x - n.x, z.z - n.z)
      if (d < (n.brave ? 5 : 12)) { f = 1; n.threatX = z.x; n.threatZ = z.z; break }
    }
    if (!f && !n.brave) for (const q of sim.noiseLog) if (q.kind === 'shot' && Math.hypot(q.x - n.x, q.z - n.z) < 24) { f = 0.6; n.threatX = q.x; n.threatZ = q.z; break }
    return f
  }

  _npc(n, dt, doFear) {
    const sim = this.sim, p = sim.player
    n.st += dt
    n.talkT = Math.max(0, n.talkT - dt)
    if (doFear && n.state !== 'trapped' && n.state !== 'follow' && !n.rescued) {
      const f = this._fear(n)
      if (f > 0 && !n.brave && n.state !== 'flee' && n.state !== 'cower' && n.state !== 'safe') { n.prevState = n.state; n.state = 'flee'; n.st = 0 }
      else if (f === 0 && (n.state === 'flee') && n.st > 4) { n.state = n.safe ? 'safe' : n.prevState || 'idle'; n.st = 0 }
    }
    let anim = 'idle'
    let speed = 0
    switch (n.state) {
      case 'idle': case 'stand': case 'wait': {
        anim = n.state === 'wait' ? 'wait' : 'idle'
        n.lookT -= dt
        if (n.lookT <= 0) { n.lookT = 2 + sim.rng.next() * 4; n.headTarget = (sim.rng.next() - 0.5) * 1.6; if (n.behavior === 'look' || sim.rng.chance(0.3)) anim = 'look' }
        n.headYaw += ((n.headTarget || 0) - n.headYaw) * Math.min(1, dt * 2)
        if (n.faceYaw === 'player' && n.dist < 12) n.yaw = lerpAngle(n.yaw, yawTo(p.x - n.x, p.z - n.z), dt * 3)
        else if (typeof n.faceYaw === 'number') n.yaw = lerpAngle(n.yaw, n.faceYaw, dt * 3)
        if (n.talkT > 0) { anim = 'talk'; n.yaw = lerpAngle(n.yaw, yawTo(p.x - n.x, p.z - n.z), dt * 5) }
        break
      }
      case 'sit': anim = 'sit'; break
      case 'work': anim = 'work'; break
      case 'talk': {
        anim = 'talk'
        const q = n.partner ? this.list.find((o) => o.id === n.partner) : null
        if (q) n.yaw = lerpAngle(n.yaw, yawTo(q.x - n.x, q.z - n.z), dt * 3)
        break
      }
      case 'wander': {
        n.wanderT -= dt
        if (n.wanderT <= 0) {
          n.wanderT = 3 + sim.rng.next() * 5
          const id = sim.nav.randomNear(n.home.x, n.y, n.home.z, 6, sim.rng)
          if (id >= 0) { const q = sim.nav.pos(id, {}); n.tx = q.x; n.tz = q.z }
          n.pause = sim.rng.chance(0.4) ? 1 + sim.rng.next() * 3 : 0
        }
        if (n.pause > 0) { n.pause -= dt; anim = 'idle'; break }
        const d = Math.hypot(n.tx - n.x, n.tz - n.z)
        if (d > 0.6) { speed = 1.05 * n.speed; anim = 'walk'; this._go(n, n.tx, n.tz, speed, dt) } else n.wanderT = 0
        break
      }
      case 'patrol': case 'commute': {
        if (!n.patrol || !n.patrol.length) { n.state = 'idle'; break }
        if (n.pause > 0) { n.pause -= dt; anim = n.state === 'commute' && n.inside ? 'idle' : 'look'; break }
        const t = n.patrol[n.patrolI]
        const d = Math.hypot(t.x - n.x, t.z - n.z)
        if (d < 0.8) { n.patrolI = (n.patrolI + 1) % n.patrol.length; n.pause = 1.5 + sim.rng.next() * 3; n.inside = !!t.inside }
        else { speed = 1.15 * n.speed; anim = n.carry ? 'carry' : 'walk'; this._go(n, t.x, t.z, speed, dt) }
        break
      }
      case 'flee': {
        speed = 3.5 * n.speed; anim = 'flee'
        const f = n.safe ? this.safeFlow(n.safe) : null
        let tx, tz
        if (f) {
          const node = sim.nav.nodeAt(n.x, n.y, n.z)
          const nx = sim.nav.flowNext(f, node)
          if (nx >= 0) { const q = sim.nav.pos(nx, {}); tx = q.x; tz = q.z }
        }
        if (tx === undefined) { const dx = n.x - (n.threatX ?? p.x), dz = n.z - (n.threatZ ?? p.z), l = Math.hypot(dx, dz) || 1; tx = n.x + (dx / l) * 5; tz = n.z + (dz / l) * 5 }
        this._go(n, tx, tz, speed, dt)
        if (n.safe && sim.map.inZone(n.safe, n.x, n.z, n.y)) { n.state = 'cower'; n.st = 0 }
        break
      }
      case 'cower': anim = 'cower'; if (n.st > 14 && this._fear(n) === 0) { n.state = 'safe'; n.st = 0 } break
      case 'safe': {
        anim = 'idle'
        n.headYaw += ((Math.sin(sim.time * 0.4 + n.st) * 0.6) - n.headYaw) * Math.min(1, dt * 2)
        if (n.talkT > 0) { anim = 'talk'; n.yaw = lerpAngle(n.yaw, yawTo(p.x - n.x, p.z - n.z), dt * 5) }
        break
      }
      case 'trapped': {
        anim = 'cower'
        if (n.dist < 14 && sim.rng.chance(dt * 0.15)) { sim.sound('civ_mumble_' + (1 + Math.floor(sim.rng.next() * 3)), n.x, n.y, n.z, 0.4) }
        n.yaw = lerpAngle(n.yaw, yawTo(p.x - n.x, p.z - n.z), dt * 2)
        break
      }
      case 'follow': {
        const d = n.dist
        if (n.safe && sim.map.inZone(n.safe, n.x, n.z, n.y)) { this.rescue(n); break }
        if (d > 3.0) {
          const direct = d < 7 && Math.abs(p.y - n.y) < 1 && sim.map.lineClear(n.x, n.y + 1, n.z, p.x, p.y + 1, p.z)
          let tx = p.x, tz = p.z
          if (!direct) {
            const node = sim.nav.nodeAt(n.x, n.y, n.z)
            const nx = sim.nav.flowNext(sim.zombies.flow, node)
            if (nx >= 0) { const q = sim.nav.pos(nx, {}); tx = q.x; tz = q.z }
          }
          speed = (d > 9 ? 4.4 : 3.2) * Math.min(1.2, n.speed)
          anim = 'flee'
          this._go(n, tx, tz, speed, dt)
        } else { anim = 'idle'; n.yaw = lerpAngle(n.yaw, yawTo(p.x - n.x, p.z - n.z), dt * 3) }
        break
      }
      default: anim = 'idle'
    }
    if (speed === 0) { n.vx *= 0.8; n.vz *= 0.8; if (Math.abs(n.vx) + Math.abs(n.vz) > 0.01) stepBody(sim.map, n, 0, 0, dt) }
    n.speedNow = Math.hypot(n.vx, n.vz)
    n.anim = anim
  }

  _go(n, tx, tz, speed, dt) {
    const dx = tx - n.x, dz = tz - n.z
    const d = Math.hypot(dx, dz)
    if (d < 0.05) return
    n.yaw = lerpAngle(n.yaw, Math.atan2(-dx, -dz), clamp(dt * 7, 0, 1))
    stepBody(this.sim.map, n, (dx / d) * speed, (dz / d) * speed, dt, { accel: 18 })
  }

  _animal(a, dt, doFear) {
    const sim = this.sim, p = sim.player
    a.st += dt
    a.bark = Math.max(0, a.bark - dt)
    if (doFear) {
      let f = 0
      for (const z of sim.zombies.active) { if (z.state === 'dormant' || z.state === 'defeated') continue; if (Math.hypot(z.x - a.x, z.z - a.z) < 9) { f = 1; a.threatX = z.x; a.threatZ = z.z; break } }
      if (!f) for (const q of sim.noiseLog) if (q.kind === 'shot' && Math.hypot(q.x - a.x, q.z - a.z) < 22) { f = 0.7; a.threatX = q.x; a.threatZ = q.z; break }
      if (f && a.state !== 'flee') { a.state = 'flee'; a.st = 0; if (a.kind === 'dog' && a.dist < 30 && a.bark <= 0) { a.bark = 3; sim.sound('amb_dog_' + (1 + Math.floor(sim.rng.next() * 3)), a.x, a.y, a.z, 0.7) } }
      else if (!f && a.state === 'flee' && a.st > 3.5) { a.state = a.safe && sim.flags.safeZoneOn ? 'safe' : 'idle'; a.st = 0 }
    }
    let moving = false
    switch (a.state) {
      case 'idle':
        if (a.st > 3 + a.id.length) { a.st = 0; a.state = sim.rng.chance(0.5) ? 'wander' : sim.rng.chance(0.4) ? 'sit' : 'idle' }
        break
      case 'sit': if (a.st > 8) { a.state = sim.rng.chance(0.3) ? 'sleep' : 'wander'; a.st = 0 } break
      case 'sleep': if (a.st > 20) { a.state = 'idle'; a.st = 0 } break
      case 'wander': {
        if (a.st === 0 || Math.hypot(a.tx - a.x, a.tz - a.z) < 0.6 || a.st > 8) {
          const id = sim.nav.randomNear(a.home.x, a.y, a.home.z, 7, sim.rng)
          if (id >= 0) { const q = sim.nav.pos(id, {}); a.tx = q.x; a.tz = q.z }
          if (a.st > 8) { a.state = 'idle'; a.st = 0; break }
        }
        const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz)
        if (d > 0.3) { a.yaw = lerpAngle(a.yaw, Math.atan2(-dx, -dz), clamp(dt * 8, 0, 1)); stepBody(sim.map, a, (dx / d) * a.speed * 0.6, (dz / d) * a.speed * 0.6, dt); moving = true }
        break
      }
      case 'flee': {
        const dx = a.x - (a.threatX ?? p.x), dz = a.z - (a.threatZ ?? p.z), l = Math.hypot(dx, dz) || 1
        a.yaw = lerpAngle(a.yaw, Math.atan2(-dx, -dz), clamp(dt * 10, 0, 1))
        stepBody(sim.map, a, (dx / l) * a.speed * 2.2, (dz / l) * a.speed * 2.2, dt, { accel: 24 })
        moving = true
        break
      }
      case 'safe': {
        const q = sim.map.zones[a.safe]
        if (q) {
          const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2
          if (!sim.map.inZone(a.safe, a.x, a.z)) { const dx = cx - a.x, dz = cz - a.z, d = Math.hypot(dx, dz) || 1; a.yaw = lerpAngle(a.yaw, Math.atan2(-dx, -dz), clamp(dt * 8, 0, 1)); stepBody(sim.map, a, (dx / d) * a.speed, (dz / d) * a.speed, dt); moving = true }
        }
        break
      }
    }
    a.moving = moving
    if (!moving) stepBody(sim.map, a, 0, 0, dt)
    // occasional ambient bark / meow when the player is nearby and nothing is wrong
    a.barkT -= dt
    if (a.barkT <= 0) {
      a.barkT = 14 + sim.rng.next() * 25
      if (a.dist < 26 && a.state !== 'sleep') sim.sound(a.kind === 'dog' ? 'amb_dog_' + (1 + Math.floor(sim.rng.next() * 3)) : 'amb_cat_' + (1 + Math.floor(sim.rng.next() * 2)), a.x, a.y, a.z, 0.45)
    }
  }

  snapshot() { return this.list.filter((n) => n.rescued).map((n) => n.id) }
  restoreRescued(ids) {
    for (const id of ids || []) {
      const n = this.list.find((q) => q.id === id)
      if (n && !n.rescued) { n.rescued = true; n.state = 'safe'; n.prompt = 'TALK'; if (n.rescue) { const q = this.sim.map.zones[n.rescue.zone]; if (q) { n.x = (q.x0 + q.x1) / 2 + (this.sim.rng.next() - 0.5) * 3; n.z = (q.z0 + q.z1) / 2 + (this.sim.rng.next() - 0.5) * 3 } } }
    }
  }
}
