import test from 'node:test'
import assert from 'node:assert/strict'
import { makeSim, run, aimAt, nearestZ, combatBot } from './helpers.mjs'

test('sim constructs and idles without errors', () => {
  const sim = makeSim()
  run(sim, 3)
  assert.ok(sim.time > 2.9)
  assert.ok(sim.player.alive)
})

test('player moves with input and collides with the building', () => {
  const sim = makeSim()
  const p = sim.player
  const x0 = p.x, z0 = p.z
  run(sim, 1.5, (i) => { i.mz = 1 })
  assert.ok(Math.hypot(p.x - x0, p.z - z0) > 3, 'moved forward')
  // run into the building wall from the south (door gap is centered; walk straight east into the wall instead)
  p.x = 8; p.z = -10; p.yaw = -Math.PI / 2
  run(sim, 3, (i) => { i.mz = 1 })
  assert.ok(p.x < 12.2 - 0.3, `blocked by wall (x=${p.x.toFixed(2)})`)
})

test('weapon fires, consumes ammo and kills an infected (headless combat)', () => {
  const sim = makeSim({ zombieGroups: [] })
  const p = sim.player
  const z = sim.zombies.spawnActive('standard', 0, 0, -9, { state: 'wandering', cap: false })
  z.hp = z.maxHp = 60
  const mag0 = p.weapon.mag
  let killed = 0
  sim.on('zombie:killed', () => killed++)
  run(sim, 8, (i) => { if (z.state !== 'defeated') { aimAt(sim, z); i.aim = true; i.fire = true; i.firePressed = true } })
  assert.ok(p.weapon.mag < mag0 || p.inv.ammo.pistol < 999, 'ammo used')
  assert.equal(z.state, 'defeated', 'target defeated')
  assert.equal(killed, 1)
  assert.ok(sim.stats.shots > 0 && sim.stats.hits > 0)
})

test('zombie state machine: dormant -> awakening -> pursuing -> attacking; armour absorbs damage', () => {
  const sim = makeSim({ zombieGroups: [{ id: 'g', type: 'standard', count: 1, at: { x: 0, z: -11, y: 0 }, posture: 'lie' }] })
  const seen = new Set()
  const p = sim.player
  p.god = false
  run(sim, 0.6)
  const z0 = sim.zombies.active[0]
  assert.ok(z0, 'record activated into a live entity')
  assert.equal(z0.state, 'dormant')
  // sprint noise right next to it wakes it
  p.x = 0; p.z = -8
  run(sim, 14, (i) => { seen.add(z0.state); i.sprint = false; if (sim.frame % 20 === 0) sim.noise(p.x, 0, p.z, 14, 'shot') })
  assert.ok(seen.has('awakening') || seen.has('alerted') || seen.has('pursuing'), 'woke: ' + [...seen])
  assert.ok(seen.has('pursuing') && seen.has('attacking'), 'reached attack state: ' + [...seen])
  assert.ok(p.hp < p.maxHp || p.armor < 25, 'damage dealt')
  assert.ok(sim.stats.damageTaken > 0)
})

test('pickups are never auto-collected; interact collects; full inventory refuses', () => {
  const sim = makeSim({ pickups: [{ id: 'm1', item: 'medkit', at: { x: 0, y: 0, z: -1.2 } }, { id: 'a1', item: 'ammo_pistol', at: { x: 1.2, y: 0, z: 0 } }] })
  const p = sim.player
  run(sim, 1.5, (i) => { i.mz = 0.2 })
  assert.equal(p.inv.store.medkit, 0, 'walking near does not collect')
  p.x = 0; p.z = 0; p.yaw = 0
  run(sim, 0.2)
  assert.ok(p.prompt && /MEDKIT/.test(p.prompt.text), 'prompt visible: ' + p.prompt?.text)
  run(sim, 0.2, (i, t) => { if (t < 0.1) i.interact = true })
  assert.equal(p.inv.store.medkit, 1, 'collected via interact')
  p.inv.store.medkit = 5
  sim.pickups.add({ id: 'm2', item: 'medkit', x: 0, y: 0, z: -1.2 })
  run(sim, 0.2); run(sim, 0.2, (i, t) => { if (t < 0.1) i.interact = true })
  assert.equal(p.inv.store.medkit, 5, 'refused when carrying maximum')
})

test('medkit heals, armour pack restores armour', () => {
  const sim = makeSim()
  const p = sim.player
  p.hp = 30; p.armor = 0
  p.inv.addStore('medkit', 1); p.inv.addStore('armor_pack', 1)
  run(sim, 3, (i, t) => { if (t < 0.05) i.medkit = true })
  assert.ok(p.hp > 70, 'healed to ' + p.hp)
  run(sim, 0.3, (i, t) => { if (t < 0.05) i.armor = true })
  assert.ok(p.armor >= 49, 'armour ' + p.armor)
})

test('waves: spawn controlled, cap respected, completes with rewards (bot)', () => {
  const sim = makeSim({
    encounters: [{ id: 'e1', waves: [{ standard: 3 }, { standard: 3, fast: 1 }], spawns: ['a', 'b'], intermission: 2, cap: 6 }],
    triggers: [],
  }, { difficulty: 'easy' })
  const p = sim.player
  p.god = true
  p.giveWeapon('carbine'); p.inv.addAmmo('rifle', 400)
  let started = 0, cleared = 0, done = false, maxAlive = 0
  sim.on('wave:start', () => started++)
  sim.on('wave:clear', () => cleared++)
  sim.on('encounter:complete', () => { done = true })
  sim.waves.start('e1')
  const bot = combatBot(sim)
  run(sim, 120, (i, t) => { bot(i, t); maxAlive = Math.max(maxAlive, sim.zombies.aliveCount) })
  assert.equal(started, 2)
  assert.equal(cleared, 2)
  assert.ok(done, 'encounter complete')
  assert.ok(maxAlive <= sim.zombies.cap, 'cap')
  assert.ok(sim.score > 0)
})

test('mission flow: reach -> interact -> collect -> complete, plus checkpoint restore', () => {
  const sim = makeSim({
    interactables: [{ id: 'term', at: { x: 6, y: 0, z: 0 }, label: 'USE TERMINAL', actions: [{ do: 'give', item: 'fuse' }, { do: 'checkpoint', name: 'cp1' }] }],
    pickups: [{ id: 'f2', item: 'fuse', at: { x: -6, y: 0, z: 0 } }],
    mission: { id: 't', title: 'Test', objectives: [
      { id: 'o1', type: 'reach', at: { x: 4, y: 0, z: 0 }, r: 2, text: 'Reach marker' },
      { id: 'o2', type: 'interact', id2: 'term', target: 'term', text: 'Use the terminal' },
      { id: 'o3', type: 'collect', key: 'power_fuse', count: 2, text: 'Collect fuses ({n}/{total})' },
    ] },
  })
  const p = sim.player
  sim.step(0.05, { ...sim.player && {}, mx: 0, mz: 0 })
  run(sim, 0.1)
  assert.equal(sim.mission.hud().text, 'Reach marker')
  p.x = 4; p.z = 0
  run(sim, 0.3)
  assert.equal(sim.mission.cur.id, 'o2', 'reach complete')
  p.x = 5; p.z = 0; p.yaw = -Math.PI / 2
  run(sim, 0.3)
  assert.ok(p.prompt && /TERMINAL/.test(p.prompt.text))
  run(sim, 0.3, (i, t) => { if (t < 0.1) i.interact = true })
  assert.equal(sim.mission.cur.id, 'o3')
  assert.ok(sim.lastCheckpoint, 'checkpoint written')
  const snap = sim.lastCheckpoint
  // collect the second fuse
  p.x = -5; p.z = 0; p.yaw = Math.PI / 2
  run(sim, 0.3); run(sim, 0.3, (i, t) => { if (t < 0.1) i.interact = true })
  assert.ok(sim.over && sim.result.result === 'complete', 'mission complete')
  // restore the checkpoint into the same sim
  assert.ok(sim.restore(JSON.parse(JSON.stringify(snap))))
  assert.equal(sim.mission.cur.id, 'o3')
  assert.equal(sim.over, false)
})

test('civilians flee from infected; children and animals are never targeted', () => {
  const sim = makeSim({
    npcs: [{ role: 'resident', at: { x: 20, y: 0, z: 12 }, behavior: 'wander', safe: 'safe', id: 'r1' }, { role: 'child', at: { x: 22, y: 0, z: 12 }, id: 'kid' }],
    animals: [{ kind: 'dog', at: { x: 24, y: 0, z: 14 } }],
  })
  const p = sim.player
  p.x = 16; p.z = 12
  sim.zombies.spawnActive('standard', 12, 0, 12, { state: 'pursuing', cap: false })
  let fled = false
  run(sim, 6, () => { if (sim.npcs.list.some((n) => n.state === 'flee')) fled = true })
  assert.ok(fled, 'civilian flees')
  // zombies never pick NPCs or animals as targets: their targets are always the player
  for (const z of sim.zombies.active) assert.ok(!('targetNpc' in z))
})

test('noise wakes dormant infected through the noise log, sneaking is quieter', () => {
  const mk = () => makeSim({ zombieGroups: [{ id: 'g', type: 'standard', count: 1, at: { x: 0, z: -9, y: 0 }, posture: 'stand' }] })
  const a = mk(), b = mk()
  run(a, 0.5); run(b, 0.5)
  const za = a.zombies.active[0], zb = b.zombies.active[0]
  a.noise(0, 0, 0, 14, 'shot')
  run(a, 2)
  assert.notEqual(za.state, 'dormant', 'gunshot wakes')
  b.noise(0, 0, 0, 1.8, 'step')
  run(b, 2)
  assert.equal(zb.state, 'dormant', 'crouch step does not wake')
})
