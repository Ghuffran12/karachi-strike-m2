// End-to-end: an auto-play bot completes each chapter using only player inputs. Slow (simulated minutes) but real.
import test from 'node:test'
import assert from 'node:assert/strict'
import { CHAPTER_IDS, loadChapter } from '../src/game/catalog.js'
import { createSim } from '../src/game/engine/content.js'
import { autoPlay } from './helpers.mjs'

const only = process.env.CHAPTER
for (const id of CHAPTER_IDS) {
  if (only && only !== id) continue
  test(`chapter ${id}: auto-play bot completes the mission`, { timeout: 600000 }, async () => {
    const c = await loadChapter(id)
    const sim = createSim(c, { difficulty: 'easy', seed: 7, character: 'imran', loadout: c.loadout, startArmor: c.startArmor })
    const t0 = Date.now()
    const stats = autoPlay(sim, { maxSeconds: 1500, god: process.env.GOD === '1', log: process.env.VERBOSE ? console.log : null })
    console.log(`  ${id}: ${sim.result ? sim.result.result : 'unfinished'} in ${stats.seconds.toFixed(0)} sim-s (${((Date.now() - t0) / 1000).toFixed(1)}s real), objective=${sim.mission.cur?.id}, kills=${sim.stats.kills}, hp=${sim.player.hp.toFixed(0)}, score=${sim.score}`)
    assert.ok(sim.over, 'mission should end (obj=' + sim.mission.cur?.id + ')')
    assert.equal(sim.result.result, 'complete', 'result ' + sim.result.result + ' at obj ' + sim.mission.cur?.id)
  })
}
