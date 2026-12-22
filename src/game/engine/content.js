// Applies a declarative chapter/mode definition to a Sim, and builds a Sim from one.
import { Sim } from './Sim.js'
import { buildNav } from '../maps/nav.js'

const pickWeighted = (table, rng) => {
  const tot = table.reduce((s, e) => s + e[1], 0)
  let r = rng.next() * tot
  for (const [id, w] of table) { r -= w; if (r <= 0) return id }
  return table[0][0]
}

export function applyContent(sim, c) {
  const map = sim.map
  for (const g of c.zombieGroups || []) sim.zombies.addGroup(g)
  for (const n of c.npcs || []) sim.npcs.add(n)
  for (const a of c.animals || []) sim.npcs.addAnimal(a)
  for (const e of c.encounters || []) sim.waves.define(e)
  for (const it of c.interactables || []) sim.addInteractable(it)
  for (const t of c.triggers || []) sim.addTrigger(t)
  for (const p of c.pickups || []) {
    const q = typeof p.at === 'string' ? map.point(p.at) : p.at
    sim.pickups.add({ id: p.id, item: p.item, x: q.x, y: q.y, z: q.z, qty: p.qty, yaw: p.yaw })
  }
  // loot scatter: every map point whose name starts with `prefix` may hold an item from the weighted table
  for (const s of c.scatter || []) {
    for (const q of map.pointList(s.prefix)) {
      if (!sim.rng.chance(Math.min(1, (s.p ?? 0.7) * sim.diff.loot))) continue
      sim.pickups.add({ item: pickWeighted(s.table, sim.rng), x: q.x, y: q.y, z: q.z })
    }
  }
  if (c.mission) sim.mission.load(c.mission)
  if (c.onStart) sim.later(0.5, () => sim.runAction(c.onStart))
  if (c.flags) Object.assign(sim.flags, c.flags)
  return sim
}

/** content: { map: () => BuiltMap | BuiltMap, ...declarative data }. opts: Sim options. */
export function createSim(content, opts = {}) {
  const map = typeof content.map === 'function' ? content.map() : content.map
  if (!map.nav) buildNav(map)
  const sim = new Sim(map, { tier: content.tier, mode: content.mode, ...opts })
  sim.content = content
  applyContent(sim, content)
  return sim
}
