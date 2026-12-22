// Turns a launch request ({ kind, id, difficulty, resume }) into a ready Sim plus the display metadata the UI needs.
// Loading is split into real stages so the loading screen can report genuine progress.
import { chapterMeta, loadChapter } from './catalog.js'
import { buildNav } from './maps/nav.js'
import { createSim } from './engine/content.js'
import { WEAPONS, SLOT_CLASSES, slotOf } from './weapons/weaponDefs.js'
import { CHARACTERS } from './characters/characterDefs.js'
import { weaponUnlocked, characterUnlocked } from '../store/gameStore.js'

const EQUIP_SLOT = { secondary: 0, primary: 1, precision: 2, heavy: 3, nonlethal: 4 }
const nextFrame = () => new Promise((r) => setTimeout(r, 24))

/** Starting weapons for a run: the content's fixed loadout, optionally upgraded from the player's equipment choices. */
export function buildLoadout(content, profile, { allUnlocked = false, useEquipment = true } = {}) {
  const base = content.loadout ? [...content.loadout] : ['sidearm', null, null, null, null]
  if (!useEquipment) return base
  const eq = profile.equipment || {}
  for (const [k, slot] of Object.entries(EQUIP_SLOT)) {
    const id = eq[k]
    if (!id || !WEAPONS[id] || slotOf(id) !== slot) continue
    if (!allUnlocked && !weaponUnlocked(profile, id)) continue
    base[slot] = id
  }
  if (!base.some(Boolean)) base[0] = 'sidearm'
  return base
}

export function characterFor(profile) {
  return characterUnlocked(profile, profile.character) ? profile.character : 'imran'
}

export function metaFor(launch, content = null) {
  if (launch.kind === 'chapter') {
    const m = chapterMeta(launch.id)
    const c = content || {}
    return { kicker: `CHAPTER ${String(m.number).padStart(2, '0')}`, title: c.title || m.title, location: c.location || m.location, tier: c.tier || m.tier, brief: c.brief || m.blurb, tips: c.tips || [], number: m.number, par: c.par || m.par || 0, winTitle: 'CHAPTER COMPLETE' }
  }
  if (launch.meta) return launch.meta
  return { kicker: 'MISSION', title: launch.id.toUpperCase(), location: '', tier: '', brief: '', tips: [] }
}

async function loadContent(launch) {
  if (launch.kind === 'chapter') return loadChapter(launch.id)
  if (launch.kind === 'mode' || launch.kind === 'training' || launch.kind === 'freeroam') {
    const { loadMode } = await import('./modes/index.js')
    return loadMode(launch)
  }
  throw new Error('Unknown mission type: ' + launch.kind)
}

/** Resolves to { sim, meta, content }. onStage(label, 0..1) is called as work proceeds. */
export async function prepareSim(launch, { settings, profile }, onStage = () => {}) {
  onStage('Loading mission data', 0.08); await nextFrame()
  const content = await loadContent(launch)
  const meta = metaFor(launch, content)
  onStage('Building the world', 0.3); await nextFrame()
  const map = typeof content.map === 'function' ? content.map() : content.map
  onStage('Generating navigation', 0.55); await nextFrame()
  if (!map.nav) buildNav(map)
  onStage('Placing survivors and infected', 0.78); await nextFrame()
  const training = launch.kind === 'training'
  const sim = createSim({ ...content, map }, {
    difficulty: launch.difficulty || settings.difficulty || 'normal',
    graphics: settings.graphics,
    character: launch.character || characterFor(profile),
    loadout: launch.loadout || buildLoadout(content, profile, { allUnlocked: training, useEquipment: launch.kind !== 'chapter' || (meta.number || 1) >= 2 }),
    startArmor: content.startArmor ?? 25,
    tier: content.tier,
    mode: content.mode || 'story',
    seed: launch.seed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0),
    launch,
  })
  if (launch.resume && launch.snapshot) sim.restore(launch.snapshot)
  onStage('Ready', 1)
  return { sim, meta, content }
}

export { SLOT_CLASSES, CHARACTERS }
