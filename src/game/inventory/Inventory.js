import { AMMO_TYPES } from '../weapons/weaponDefs.js'
import { STORE_LIMITS } from './itemDefs.js'

export class Inventory {
  constructor() {
    this.ammo = { pistol: 0, rifle: 0, precision: 0, heavy: 0, cell: 0 }
    this.store = { medkit: 0, medkit_adv: 0, armor_pack: 0, battery: 1, food: 0, water: 0 }
    this.keys = {} // mission items: key -> count
    this.owned = new Set() // weapon ids carried in this run
  }
  ammoCap(type) { return AMMO_TYPES[type].cap }
  /** Adds up to the cap; returns how many were accepted. */
  addAmmo(type, n) {
    const room = this.ammoCap(type) - this.ammo[type]
    const take = Math.max(0, Math.min(room, n))
    this.ammo[type] += take
    return take
  }
  addStore(name, n = 1) {
    const room = (STORE_LIMITS[name] ?? 9) - this.store[name]
    const take = Math.max(0, Math.min(room, n))
    this.store[name] += take
    return take
  }
  useStore(name) {
    if (this.store[name] <= 0) return false
    this.store[name]--
    return true
  }
  addKey(key, n = 1) { this.keys[key] = (this.keys[key] || 0) + n }
  hasKey(key, n = 1) { return (this.keys[key] || 0) >= n }
  takeKey(key, n = 1) { if (!this.hasKey(key, n)) return false; this.keys[key] -= n; return true }
  snapshot() { return { ammo: { ...this.ammo }, store: { ...this.store }, keys: { ...this.keys }, owned: [...this.owned] } }
  restore(s) {
    if (!s) return
    Object.assign(this.ammo, s.ammo || {})
    Object.assign(this.store, s.store || {})
    this.keys = { ...(s.keys || {}) }
    this.owned = new Set(s.owned || [])
  }
}
