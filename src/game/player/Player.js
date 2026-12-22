// Player controller: movement, stance, weapons, healing, flashlight, interaction, third-person camera.
// Pure simulation state — rendering reads these fields.
import { clamp, damp, lerp, wrapAngle, lerpAngle, STEP_H } from '../engine/math.js'
import { stepBody } from './motor.js'
import { CHARACTERS } from '../characters/characterDefs.js'
import { Inventory } from '../inventory/Inventory.js'
import { WEAPONS, SLOT_CLASSES, BATON, slotOf } from '../weapons/weaponDefs.js'
import { traceShot, resolveHit, meleeSwing } from '../weapons/combat.js'
import { ITEMS } from '../inventory/itemDefs.js'
import { collectItem } from '../loot/Pickups.js'

export const emptyInput = () => ({
  mx: 0, mz: 0, lookX: 0, lookY: 0, fire: false, firePressed: false, aim: false, reload: false, interact: false, interactHeld: false,
  jump: false, sprint: false, crouch: false, flashlight: false, slot: 0, cycle: 0, medkit: false, armor: false, melee: false,
})

const FLASH_DRAIN = 0.55 // battery % per second
const INTERACT_R = 2.4

export class Player {
  constructor(sim, { character = 'imran', loadout = null, startArmor = 25 } = {}) {
    this.sim = sim
    this.charId = CHARACTERS[character] ? character : 'imran'
    this.char = CHARACTERS[this.charId]
    this.inv = new Inventory()
    const sp = sim.map.points.spawn || { x: 0, y: 0, z: 0, yaw: 0 }
    Object.assign(this, { x: sp.x, y: sp.y || 0, z: sp.z, vx: 0, vy: 0, vz: 0, r: 0.38, h: 1.8, grounded: true })
    this.yaw = sp.yaw || 0
    this.pitch = 0.12
    this.bodyYaw = this.yaw
    this.maxHp = this.char.hp
    this.hp = this.maxHp
    this.maxArmor = this.char.armor
    this.armor = startArmor
    this.alive = true
    this.crouching = false
    this.crouchAmt = 0
    this.sprinting = false
    this.aiming = false
    this.scoped = false
    this.speed01 = 0
    this.weapons = [null, null, null, null, null]
    this.slot = 0
    this.swapT = 0
    this.fireCd = 0
    this.lastFireT = -9
    this.recoilKick = 0
    this.healing = null
    this.hurtT = 0
    this.hurtDir = 0
    this.hitMarker = null
    this.disorient = 0
    this.flash = { on: false, battery: 100 }
    this.prompt = null
    this.holding = null
    this.meleeCd = 0
    this.stepDist = 0
    this.noiseLevel = 0 // 0..1 how loud the player currently is (HUD + AI)
    this.landed = 0
    this.fov = 70
    this.invuln = 0
    this.god = false
    this.dryT = 0
    this.reloadTotal = 0
    this.recoilYaw = 0
    // equipment
    const lo = loadout || ['sidearm', null, null, null, null]
    lo.forEach((id) => { if (id && WEAPONS[id]) this.giveWeapon(id, true) })
    if (!this.weapons.some(Boolean)) this.giveWeapon('sidearm', true)
    this.slot = this.weapons.findIndex(Boolean)
  }

  get weapon() { return this.weapons[this.slot] }
  get ammoReserve() { const w = this.weapon; return w ? this.inv.ammo[w.def.ammo] : 0 }

  /** Adds a weapon to its class slot. Returns 'new' | 'ammo'. */
  giveWeapon(id, initial = false) {
    const def = WEAPONS[id]
    const s = slotOf(id)
    const cur = this.weapons[s]
    if (cur && cur.id === id && !initial) {
      this.inv.addAmmo(def.ammo, def.mag)
      return 'ammo'
    }
    this.weapons[s] = { id, def, mag: def.mag, reloadT: 0, reloading: false, cd: 0, burstLeft: 0, bloom: 0 }
    this.inv.owned.add(id)
    this.inv.addAmmo(def.ammo, def.startReserve)
    if (!initial) this.slot = s
    return 'new'
  }

  heal(n) {
    const before = this.hp
    this.hp = Math.min(this.maxHp, this.hp + n)
    this.sim.stats.healed += this.hp - before
  }

  // ------------------------------------------------------------------ main update
  update(dt, inp) {
    const sim = this.sim
    const map = sim.map
    this.hurtT = Math.max(0, this.hurtT - dt)
    this.disorient = Math.max(0, this.disorient - dt)
    this.invuln = Math.max(0, this.invuln - dt)
    if (this.hitMarker && (this.hitMarker.t -= dt) <= 0) this.hitMarker = null
    this.recoilKick = Math.max(0, this.recoilKick - dt * 6)
    this.recoilYaw *= 0.9
    if (!this.alive) { this.updateCamera(dt); return }

    // ---- look
    const shake = this.disorient > 0 ? Math.sin(sim.time * 21) * 0.004 : 0
    this.yaw -= inp.lookX + shake
    this.pitch = clamp(this.pitch - inp.lookY, -1.1, 1.15)

    // ---- stance
    if (inp.crouch) this.crouching = true
    else if (this.crouching && !map.overlapsSolid(this.x, this.y, this.z, this.r, 1.8, STEP_H)) this.crouching = false
    this.h = this.crouching ? 1.2 : 1.8
    this.crouchAmt = damp(this.crouchAmt, this.crouching ? 1 : 0, 14, dt)

    const w = this.weapon
    // ---- weapon switching
    let want = -1
    if (inp.slot > 0 && this.weapons[inp.slot - 1]) want = inp.slot - 1
    if (inp.cycle) {
      for (let k = 1; k <= 5; k++) {
        const s = (this.slot + inp.cycle * k + 10) % 5
        if (this.weapons[s]) { want = s; break }
      }
    }
    if (want >= 0 && want !== this.slot) this.switchTo(want)
    this.swapT = Math.max(0, this.swapT - dt)

    // ---- aim / sprint / move
    const cw = this.weapon
    const canAim = !!cw && !this.healing && this.swapT <= 0
    this.aiming = inp.aim && canAim
    this.scoped = this.aiming && !!cw?.def.scope
    const moveMag = Math.min(1, Math.hypot(inp.mx, inp.mz))
    const sinceFire = sim.time - this.lastFireT
    this.sprinting = inp.sprint && inp.mz > 0.3 && !this.crouching && !this.aiming && sinceFire > 0.4 && !this.healing && this.grounded
    let speed = this.crouching ? 1.9 : this.sprinting ? 5.9 : 3.7
    speed *= this.char.speed
    if (this.aiming) speed *= 0.6
    if (this.healing) speed *= 0.55
    if (cw?.reloading) speed *= 0.88
    if (this.disorient > 0) speed *= 0.75
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw)
    let wx = fx * inp.mz + rx * inp.mx
    let wz = fz * inp.mz + rz * inp.mx
    const wl = Math.hypot(wx, wz)
    if (wl > 1) { wx /= wl; wz /= wl }
    this.speed01 = Math.hypot(this.vx, this.vz) / 5.9
    const opts = { jump: inp.jump && !this.crouching && !this.healing, jumpV: 5.4, accel: 34 }
    sim.motor ? sim.motor.step(this, wx * speed, wz * speed, dt, opts) : stepBody(map, this, wx * speed, wz * speed, dt, opts)
    if (this.landed) { sim.sound('land', this.x, this.y, this.z, clamp(this.landed / 12, 0.3, 1)); this.landed = 0 }
    if (opts.jump && !this.grounded) sim.sound('jump', this.x, this.y, this.z, 0.5)

    // body facing: aim/fire => camera yaw, otherwise face move direction
    if (this.aiming || sinceFire < 0.9 || moveMag < 0.1) {
      if (this.aiming || sinceFire < 0.9) this.bodyYaw = lerpAngle(this.bodyYaw, this.yaw, clamp(dt * 14, 0, 1))
    } else if (wl > 0.1) {
      this.bodyYaw = lerpAngle(this.bodyYaw, Math.atan2(-wx, -wz), clamp(dt * 10, 0, 1))
    }

    // ---- footsteps + noise level
    const planar = Math.hypot(this.vx, this.vz)
    this.noiseLevel = this.grounded && planar > 0.5 ? (this.crouching ? 0.15 : this.sprinting ? 1 : 0.45) : 0
    if (this.grounded && planar > 0.8) {
      this.stepDist += planar * dt
      const stride = this.sprinting ? 2.6 : this.crouching ? 1.5 : 2.0
      if (this.stepDist > stride) {
        this.stepDist = 0
        const surf = map.surfaceMat(this.x, this.y, this.z)
        const kind = surf === 'metal' || surf === 'grating' ? 'step_metal_' + (1 + (Math.random() * 3 | 0)) : map.theme?.soft && this.y < 0.1 ? 'step_soft_' + (1 + (Math.random() * 3 | 0)) : 'step_hard_' + (1 + (Math.random() * 4 | 0))
        sim.sound(kind, this.x, this.y, this.z, this.crouching ? 0.25 : this.sprinting ? 0.75 : 0.5)
        const rad = (this.sprinting ? 11 : this.crouching ? 1.8 : 5) * this.char.noise
        sim.noise(this.x, this.y, this.z, rad, 'step')
      }
    }

    // ---- flashlight
    if (inp.flashlight) {
      if (this.flash.battery > 0 || this.flash.on) {
        this.flash.on = !this.flash.on
        sim.sound(this.flash.on ? 'flashlight_on' : 'flashlight_off', this.x, this.y, this.z, 0.6)
      } else if (this.inv.store.battery > 0) { this.useBattery(); this.flash.on = true }
      else sim.toast('NO BATTERY', 'warn')
    }
    if (this.flash.on) {
      this.flash.battery = Math.max(0, this.flash.battery - FLASH_DRAIN * dt)
      if (this.flash.battery <= 0) {
        if (this.inv.store.battery > 0) { this.useBattery(); sim.toast('BATTERY REPLACED', 'info') }
        else { this.flash.on = false; sim.toast('FLASHLIGHT BATTERY DEPLETED', 'warn'); sim.sound('flashlight_off', this.x, this.y, this.z, 0.6) }
      }
    }

    // ---- healing / armour / melee
    if (inp.medkit) this.startHeal()
    if (inp.armor) this.useArmorPack()
    if (this.healing) {
      this.healing.t += dt
      if (this.healing.t >= this.healing.dur) this.finishHeal()
    }
    this.meleeCd = Math.max(0, this.meleeCd - dt)
    if (inp.melee && this.meleeCd <= 0 && !this.healing) { this.meleeCd = BATON.interval; meleeSwing(sim, this) }

    // ---- weapon
    if (cw) this.updateWeapon(dt, inp, cw)
    for (const ws of this.weapons) if (ws) ws.bloom = Math.max(0, ws.bloom - 5 * dt)

    // ---- interaction
    this.updateInteraction(dt, inp)
    this.updateCamera(dt)
  }

  switchTo(s) {
    if (s === this.slot || !this.weapons[s]) return
    const old = this.weapon
    if (old) { old.reloading = false; old.burstLeft = 0 }
    this.slot = s
    this.swapT = 0.28
    this.sim.sound('weapon_switch', this.x, this.y, this.z, 0.6)
    this.sim.emit('weapon:switch', { id: this.weapon.id })
  }

  useBattery() {
    if (!this.inv.useStore('battery')) return false
    this.flash.battery = 100
    this.sim.sound('battery_use', this.x, this.y, this.z, 0.6)
    return true
  }

  // ------------------------------------------------------------------ weapons
  startReload() {
    const w = this.weapon
    if (!w || w.reloading || this.healing) return false
    if (w.mag >= w.def.mag) return false
    if (this.inv.ammo[w.def.ammo] <= 0) { this.sim.toast('NO RESERVE AMMUNITION', 'warn'); return false }
    w.reloading = true
    w.burstLeft = 0
    w.reloadT = w.def.reload * this.char.reload
    this.reloadTotal = w.reloadT
    this.sim.sound(w.def.sfx.reload, this.x, this.y, this.z, 0.7)
    return true
  }

  currentSpread(w) {
    const d = w.def
    let s = this.aiming ? (d.aimSpread ?? d.spread * 0.5) : d.spread
    s += clamp(this.speed01, 0, 1.2) * (d.spreadMove - d.spread) * (this.aiming ? 0.5 : 1)
    if (this.crouching) s *= 0.75
    if (!this.grounded) s += 3
    s += w.bloom
    if (this.disorient > 0) s += 3
    return s
  }

  updateWeapon(dt, inp, w) {
    const sim = this.sim
    const d = w.def
    w.cd = Math.max(0, w.cd - dt)
    if (w.reloading) {
      w.reloadT -= dt
      if (w.reloadT <= 0) {
        const need = d.mag - w.mag
        const take = Math.min(need, this.inv.ammo[d.ammo])
        w.mag += take
        this.inv.ammo[d.ammo] -= take
        w.reloading = false
        sim.emit('weapon:reloaded', { id: w.id })
      }
    }
    if (inp.reload) this.startReload()
    if (this.swapT > 0 || this.healing) return
    // burst follow-through
    if (w.burstLeft > 0 && !w.reloading) {
      w.burstCd = (w.burstCd ?? 0) - dt
      if (w.burstCd <= 0) { w.burstCd = d.burstGap; w.burstLeft--; this.fireOnce(w) }
      return
    }
    const trigger = d.auto ? inp.fire : inp.firePressed
    if (trigger && !w.reloading && w.cd <= 0) {
      if (w.mag <= 0) {
        if (this.inv.ammo[d.ammo] > 0) this.startReload()
        else if (this.dryT <= 0) { sim.sound('dry_fire', this.x, this.y, this.z, 0.6); sim.toast('OUT OF AMMUNITION', 'warn'); this.dryT = 0.6 }
        return
      }
      w.cd = d.interval
      if (d.burst) { w.burstLeft = d.burst - 1; w.burstCd = d.burstGap }
      this.fireOnce(w)
    }
    this.dryT = Math.max(0, this.dryT - dt)
  }

  /** Camera ray origin/direction for aiming (bullets pass through the crosshair). */
  aimRay(out) {
    const c = this.sim.camera
    out.dx = c.fx; out.dy = c.fy; out.dz = c.fz
    out.ox = c.x + c.fx * c.dist
    out.oy = c.y + c.fy * c.dist
    out.oz = c.z + c.fz * c.dist
    return out
  }

  muzzle(out) {
    const f = -Math.sin(this.bodyYaw), g = -Math.cos(this.bodyYaw)
    const h = 1.38 - this.crouchAmt * 0.45
    out.x = this.x + f * 0.7 + Math.cos(this.bodyYaw) * 0.22
    out.y = this.y + h + Math.sin(this.pitch) * 0.55
    out.z = this.z + g * 0.7 - Math.sin(this.bodyYaw) * 0.22
    return out
  }

  fireOnce(w) {
    const sim = this.sim
    const d = w.def
    w.mag--
    this.lastFireT = sim.time
    sim.stats.shots++
    const ray = this._ray || (this._ray = {})
    this.aimRay(ray)
    const mz = this._mz || (this._mz = {})
    this.muzzle(mz)
    const spread = this.currentSpread(w) * Math.PI / 180
    let anyHit = false, anyHead = false
    // basis around the aim direction
    const dxs = ray.dx, dys = ray.dy, dzs = ray.dz
    let ux = -dzs, uz = dxs
    const ul = Math.hypot(ux, uz) || 1
    ux /= ul; uz /= ul
    const vx = dys * uz, vy = dzs * ux - dxs * uz, vz = -dys * ux
    for (let i = 0; i < d.pellets; i++) {
      const a = sim.rng.next() * 6.2832
      const r = Math.sqrt(sim.rng.next()) * Math.tan(spread)
      let dx = dxs + (ux * Math.cos(a) + vx * Math.sin(a)) * r
      let dy = dys + (vy * Math.sin(a)) * r
      let dz = dzs + (uz * Math.cos(a) + vz * Math.sin(a)) * r
      const l = Math.hypot(dx, dy, dz)
      dx /= l; dy /= l; dz /= l
      const hit = traceShot(sim, ray.ox, ray.oy, ray.oz, dx, dy, dz, d.range, this)
      resolveHit(sim, this, d, hit, dx, dy, dz, ray.ox, ray.oy, ray.oz)
      if (hit.kind === 'zombie' || hit.kind === 'bot' || hit.kind === 'target') { anyHit = true; if (hit.head) anyHead = true }
      if (i < 3 || d.pellets <= 3) {
        sim.fx.push({ t: 'tracer', x0: mz.x, y0: mz.y, z0: mz.z, x1: ray.ox + dx * hit.t, y1: ray.oy + dy * hit.t, z1: ray.oz + dz * hit.t, c: d.tracer })
      }
    }
    if (anyHit) { sim.stats.hits++; if (anyHead) sim.stats.headshots++; this.hitMarker = { t: 0.16, head: anyHead } }
    sim.fx.push({ t: 'muzzle', x: mz.x, y: mz.y, z: mz.z, c: d.tracer })
    sim.sound(d.sfx.shot, this.x, this.y, this.z, 0.95)
    sim.noise(mz.x, mz.y, mz.z, d.noise * this.char.noise, 'shot')
    w.bloom = Math.min(d.bloomMax, w.bloom + d.bloom)
    this.pitch = clamp(this.pitch + d.recoil * 0.0105 * (this.aiming ? 0.7 : 1), -1.1, 1.15)
    this.yaw += (sim.rng.next() - 0.5) * d.recoil * 0.004
    this.recoilKick = Math.min(1, this.recoilKick + d.recoil * 0.15)
    sim.emit('weapon:fired', { id: w.id })
  }

  // ------------------------------------------------------------------ medical
  startHeal(force = null) {
    if (this.healing) return
    const inv = this.inv
    if (this.hp >= this.maxHp - 0.5) { this.sim.toast('HEALTH FULL', 'warn'); return }
    const kind = force && inv.store[force] > 0 ? force : inv.store.medkit > 0 && this.hp > this.maxHp * 0.3 ? 'medkit' : inv.store.medkit_adv > 0 ? 'medkit_adv' : inv.store.medkit > 0 ? 'medkit' : null
    if (!kind) { this.sim.toast('NO MEDKITS', 'warn'); this.sim.sound('ui_error', this.x, this.y, this.z, 0.5); return }
    this.healing = { kind, t: 0, dur: kind === 'medkit_adv' ? 1.5 : 1.2 }
    this.sim.sound('use_medkit', this.x, this.y, this.z, 0.8)
  }
  finishHeal() {
    const k = this.healing.kind
    this.healing = null
    if (!this.inv.useStore(k)) return
    this.heal(ITEMS[k].heal * this.char.heal)
    this.sim.toast(k === 'medkit_adv' ? 'ADVANCED MEDKIT USED' : 'MEDKIT USED', 'good')
    this.sim.emit('medkit:used', { kind: k })
  }
  useArmorPack() {
    if (this.armor >= this.maxArmor - 0.5) { this.sim.toast('ARMOUR FULL', 'warn'); return }
    if (!this.inv.useStore('armor_pack')) { this.sim.toast('NO ARMOUR PACKS', 'warn'); return }
    this.armor = Math.min(this.maxArmor, this.armor + ITEMS.armor_pack.armor)
    this.sim.sound('use_armor', this.x, this.y, this.z, 0.8)
    this.sim.toast('ARMOUR RESTORED', 'good')
    this.sim.emit('armor:restored', {})
  }
  /** Eat/drink from inventory (inventory screen). */
  useSupply(name) {
    if (!this.inv.store[name]) return false
    if (this.hp >= this.maxHp - 0.5) { this.sim.toast('HEALTH FULL', 'warn'); return false }
    this.inv.useStore(name)
    this.heal(ITEMS[name].heal)
    this.sim.sound('use_food', this.x, this.y, this.z, 0.7)
    this.sim.toast(name === 'food' ? 'FOOD CONSUMED' : 'WATER CONSUMED', 'good')
    return true
  }

  // ------------------------------------------------------------------ damage
  /** Returns true if damage was applied. src = {x,z} for the hit indicator. */
  hurt(amount, src = null) {
    const sim = this.sim
    if (!this.alive || this.god || this.invuln > 0 || sim.passive) return false
    let a = amount
    if (this.armor > 0) {
      const ab = Math.min(this.armor, a * 0.6)
      this.armor -= ab
      a -= ab
      sim.sound(`armor_hit_${1 + (sim.time * 4 | 0) % 2}`, this.x, this.y, this.z, 0.8)
    }
    this.hp -= a
    this.hurtT = 0.5
    this.invuln = 0.12
    if (src) this.hurtDir = Math.atan2(-(src.x - this.x), -(src.z - this.z)) - this.yaw
    sim.stats.damageTaken += amount
    if (this.healing && amount > 4) { this.healing = null; sim.toast('HEALING INTERRUPTED', 'warn') }
    if (!this._hurtSnd || sim.time - this._hurtSnd > 0.7) { this._hurtSnd = sim.time; sim.sound(`p_hurt_${1 + (sim.time * 3 | 0) % 3}`, this.x, this.y, this.z, 0.8) }
    sim.emit('player:hurt', { amount })
    if (this.hp <= 0) this.die()
    return true
  }
  die() {
    this.hp = 0
    this.alive = false
    this.sim.sound('p_death', this.x, this.y, this.z, 1)
    this.sim.emit('player:defeated', {})
    this.sim.finish('defeated')
  }

  // ------------------------------------------------------------------ interaction
  updateInteraction(dt, inp) {
    const sim = this.sim
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw)
    let best = null, bestScore = 1e9
    const consider = (kind, e, x, y, z, text, enabled = true, r = INTERACT_R) => {
      const dx = x - this.x, dz = z - this.z
      const d = Math.hypot(dx, dz)
      if (d > r || Math.abs(y - this.y) > 2.2) return
      const dot = d < 1.1 ? 1 : (dx * fx + dz * fz) / d
      if (dot < 0.15) return
      const score = d - dot * 0.8
      if (score < bestScore) { bestScore = score; best = { kind, e, text, enabled } }
    }
    for (const p of sim.pickups.list) if (!p.done) consider('pickup', p, p.x, p.y, p.z, sim.pickups.prompt(p))
    for (const it of sim.interactables) if (it.visible !== false && !it.done) consider('interact', it, it.x, it.y, it.z, it.label, it.enabled, it.r || INTERACT_R)
    for (const n of sim.npcs.list) if (n.active && n.talkable !== false && !n.hostile) consider('npc', n, n.x, n.y, n.z, n.prompt || 'TALK', true, 2.2)
    this.prompt = best
    // hold-to-use
    if (this.holding) {
      const h = this.holding
      if (!inp.interactHeld || !best || best.e !== h.target) { this.holding = null; sim.emit('interact:cancel', { id: h.target.id }) }
      else {
        h.t += dt
        if (h.t >= h.target.hold) { this.holding = null; sim.finishInteract(h.target) }
      }
      return
    }
    if (inp.interact && best) {
      if (best.kind === 'pickup') sim.pickups.collect(best.e)
      else if (best.kind === 'npc') sim.npcs.interact(best.e)
      else if (best.kind === 'interact') {
        const it = best.e
        if (!it.enabled) { sim.toast(it.lockedMsg || 'LOCKED', 'warn'); sim.sound('terminal_error', it.x, it.y, it.z, 0.7); return }
        if (it.needs && !this.inv.hasKey(it.needs.key, it.needs.count || 1)) { sim.toast(it.needs.msg || 'MISSING REQUIRED ITEM', 'warn'); sim.sound('terminal_error', it.x, it.y, it.z, 0.7); return }
        if (it.hold > 0) this.holding = { target: it, t: 0 }
        else sim.finishInteract(it)
      }
    }
  }

  // ------------------------------------------------------------------ camera
  updateCamera(dt) {
    const sim = this.sim
    const c = sim.camera
    if (sim.cinematic) return
    const w = this.weapon
    const aim = this.aiming
    const scoped = this.scoped
    const baseFov = 70 + (this.sprinting ? 6 : 0)
    const targetFov = scoped ? baseFov * (w.def.zoom) : aim ? baseFov * (w?.def.zoom ?? 0.85) : baseFov
    c.fov = damp(c.fov, targetFov, 12, dt)
    const wantDist = !this.alive ? 4.6 : scoped ? 0.02 : aim ? 1.9 : 3.4
    c.wantDist = damp(c.wantDist ?? 3.6, wantDist, 10, dt)
    const shoulder = scoped ? 0 : aim ? 0.7 : 0.6
    c.shoulder = damp(c.shoulder ?? 0.6, shoulder, 10, dt)
    const head = 1.62 - this.crouchAmt * 0.5
    const pit = this.pitch + this.recoilKick * 0.015
    const cp = Math.cos(pit), sp = Math.sin(pit)
    const fx = -Math.sin(this.yaw) * cp, fy = sp, fz = -Math.cos(this.yaw) * cp
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw)
    // smooth vertical follow so stairs do not jolt the camera
    c.py = c.py === undefined ? this.y : damp(c.py, this.y, 16, dt)
    const hx = this.x + rx * c.shoulder, hy = c.py + head, hz = this.z + rz * c.shoulder
    let dist = c.wantDist
    // keep the camera out of walls
    if (dist > 0.1) {
      const hit = sim.map.raycast(hx, hy, hz, -fx, -fy, -fz, dist + 0.25, {})
      if (hit && hit.t - 0.25 < dist) dist = Math.max(0.35, hit.t - 0.25)
    }
    c.dist = dist
    c.x = hx - fx * dist
    c.y = Math.max(0.15, hy - fy * dist)
    c.z = hz - fz * dist
    c.fx = fx; c.fy = fy; c.fz = fz
    c.yaw = this.yaw
    c.pitch = pit
    c.scoped = scoped
  }
}

export { collectItem, SLOT_CLASSES }
