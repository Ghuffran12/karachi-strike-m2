// World pickups, supply crates and the shared "collect an item" logic. Nothing is ever auto-collected:
// the player must approach, see the prompt, and press interact.
import { ITEMS, CRATE_TABLES } from '../inventory/itemDefs.js'
import { WEAPONS } from '../weapons/weaponDefs.js'

let PID = 1

export class PickupSystem {
  constructor(sim) {
    this.sim = sim
    this.list = []
    this.byId = new Map()
    this.collected = new Set() // ids collected (for checkpoint saves)
  }

  /** item: key of ITEMS, or 'weapon:<id>', or 'crate:<table>'. */
  add({ id, item, x, y, z, qty, yaw = 0, ttl = 0 }) {
    id = id || `pk${PID++}`
    if (this.collected.has(id)) return null
    if (y === undefined) y = this.sim.map.groundHeight(x, z, 0.2, 99)
    const p = { id, item, x, y, z, qty, yaw, ttl, t: 0, done: false, crate: item.startsWith('crate:'), weapon: item.startsWith('weapon:') }
    this.list.push(p)
    this.byId.set(id, p)
    return p
  }

  /** Spawn a pickup around a point (loot drops). */
  drop(item, x, z, qty) {
    const a = this.sim.rng.next() * 6.283
    return this.add({ item, x: x + Math.cos(a) * 0.6, z: z + Math.sin(a) * 0.6, qty, ttl: 90 })
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]
      p.t += dt
      if (p.done || (p.ttl && p.t > p.ttl)) { this.list.splice(i, 1); this.byId.delete(p.id) }
    }
  }

  label(p) {
    if (p.crate) return 'SUPPLY CRATE'
    if (p.weapon) return WEAPONS[p.item.slice(7)].name
    return ITEMS[p.item].label
  }
  prompt(p) { return p.crate ? 'OPEN SUPPLY CRATE' : p.weapon ? `TAKE ${this.label(p)}` : `COLLECT ${this.label(p)}` }

  /** Player pressed interact on a pickup. */
  collect(p) {
    const sim = this.sim
    let ok
    if (p.crate) ok = this.openCrate(p)
    else if (p.weapon) ok = this.takeWeapon(p)
    else ok = collectItem(sim, p.item, p.qty)
    if (ok) {
      p.done = true
      this.collected.add(p.id)
      sim.stats.items++
      sim.emit('pickup:collected', { id: p.id, item: p.item })
    }
    return ok
  }

  takeWeapon(p) {
    const sim = this.sim
    const id = p.item.slice(7)
    const w = WEAPONS[id]
    const r = sim.player.giveWeapon(id)
    sim.toast(r === 'ammo' ? 'AMMUNITION COLLECTED' : 'NEW EQUIPMENT: ' + w.name, 'good')
    sim.sound('pickup_weapon', p.x, p.y, p.z)
    sim.emit('weapon:found', { id })
    return true
  }

  openCrate(p) {
    const sim = this.sim
    const table = CRATE_TABLES[p.item.slice(6)] || CRATE_TABLES.supply
    const n = 2 + (sim.rng.chance(0.5 * sim.diff.loot) ? 1 : 0)
    sim.sound('crate_open', p.x, p.y, p.z)
    sim.toast('SUPPLY CRATE OPENED', 'good')
    sim.stats.crates++
    const total = table.reduce((s, e) => s + e[1], 0)
    for (let i = 0; i < n; i++) {
      let r = sim.rng.next() * total
      let pick = table[0][0]
      for (const [id, wgt] of table) { r -= wgt; if (r <= 0) { pick = id; break } }
      if (!collectItem(sim, pick, undefined, true)) this.drop(pick, p.x, p.z)
    }
    sim.emit('crate:opened', { id: p.id })
    return true
  }

  snapshot() { return [...this.collected] }
  restore(ids) {
    for (const id of ids || []) {
      this.collected.add(id)
      const p = this.byId.get(id)
      if (p) p.done = true
    }
  }
}

/** Applies an item to the player/inventory. Returns false (and tells the player why) if it cannot be taken. */
export function collectItem(sim, itemId, qty, quiet = false) {
  const it = ITEMS[itemId]
  const inv = sim.player.inv
  const pl = sim.player
  const note = (msg, kind = 'good') => { if (!quiet || kind !== 'good') sim.toast(msg, kind); else sim.toast(msg, kind) }
  const snd = () => sim.sound(it.snd, pl.x, pl.y, pl.z, 0.9)
  switch (it.kind) {
    case 'ammo': {
      const got = inv.addAmmo(it.ammo, Math.round((qty ?? it.qty)))
      if (!got) { sim.toast('AMMUNITION FULL', 'warn'); sim.sound('ui_error', pl.x, pl.y, pl.z); return false }
      note(it.msg); snd(); return true
    }
    case 'ammo_pack': {
      let any = 0
      for (const [t, n] of Object.entries(it.give)) any += inv.addAmmo(t, n)
      if (!any) { sim.toast('AMMUNITION FULL', 'warn'); sim.sound('ui_error', pl.x, pl.y, pl.z); return false }
      note(it.msg); snd(); return true
    }
    case 'store': {
      const got = inv.addStore(it.store, qty ?? it.qty)
      if (!got) { sim.toast(it.label + ' — CARRYING MAXIMUM', 'warn'); sim.sound('ui_error', pl.x, pl.y, pl.z); return false }
      note(it.msg); snd(); return true
    }
    case 'instant_heal': {
      if (pl.hp >= pl.maxHp - 0.5) { sim.toast('HEALTH FULL', 'warn'); sim.sound('ui_error', pl.x, pl.y, pl.z); return false }
      pl.heal(it.heal); note(it.msg); snd(); return true
    }
    case 'vest': {
      pl.maxArmor = Math.max(pl.maxArmor, 100)
      pl.armor = pl.maxArmor
      note(it.msg); snd(); sim.emit('armor:restored', {}); return true
    }
    case 'mission': {
      inv.addKey(it.key, 1)
      sim.toast(it.msg + ' — ' + it.label, 'item'); snd()
      sim.emit('item:collected', { key: it.key, itemId, count: inv.keys[it.key] })
      return true
    }
  }
  return false
}
