// Global app state: settings, player profile (progress / unlocks / achievements), the current save, and the launch request
// handed from the menus to the Play screen. Everything persists to localStorage (wrapped: storage can be unavailable).
import { create } from 'zustand'
import { WEAPONS } from '../game/weapons/weaponDefs.js'
import { CHARACTERS } from '../game/characters/characterDefs.js'

const KEYS = { settings: 'karachi-strike:v2:settings', profile: 'karachi-strike:v2:profile', save: 'karachi-strike:v2:save' }

export const DEFAULT_SETTINGS = {
  graphics: 'medium', sensitivity: 1, touchSens: 1, invertY: false, shake: true,
  masterVolume: 0.8, musicVolume: 0.7, sfxVolume: 0.9, ambienceVolume: 0.8,
  subtitles: true, subtitleSize: 'medium', hints: true, showFps: false,
  touch: 'auto', // auto | on | off
  difficulty: 'normal',
  keys: {},
}

export const DEFAULT_PROFILE = {
  v: 2,
  character: 'imran',
  equipment: { primary: 'carbine', secondary: 'sidearm', heavy: null, precision: null, nonlethal: 'pulse' },
  chapters: {}, // id -> { best score, bestTime, rank, difficulty, plays }
  records: {}, // mode/map key -> { score, wave, time, kills }
  achievements: {}, // id -> timestamp
  totals: { kills: 0, headshots: 0, shots: 0, rescued: 0, time: 0, deaths: 0, items: 0, crates: 0, waves: 0, missions: 0 },
  flags: { introSeen: false, trainingDone: false, freeRoamUnlocked: false },
}

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const v = JSON.parse(raw)
    return v && typeof v === 'object' && !Array.isArray(v) ? v : fallback
  } catch {
    return fallback
  }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable (private mode / quota) */ }
}
const merge = (def, v) => ({ ...def, ...v, equipment: { ...def.equipment, ...(v?.equipment || {}) }, totals: { ...def.totals, ...(v?.totals || {}) }, flags: { ...def.flags, ...(v?.flags || {}) } })

const loadedProfile = merge(DEFAULT_PROFILE, read(KEYS.profile, {}))
if (!CHARACTERS[loadedProfile.character]) loadedProfile.character = 'imran'

export const useGame = create((set, get) => ({
  settings: { ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}), keys: { ...(read(KEYS.settings, {}).keys || {}) } },
  profile: loadedProfile,
  save: read(KEYS.save, null),
  launch: null, // { kind: 'chapter'|'mode'|'training'|'freeroam', id, difficulty, resume, ... } consumed by Play
  toast: null,

  setSetting: (k, v) => {
    const settings = { ...get().settings, [k]: v }
    write(KEYS.settings, settings)
    set({ settings })
  },
  setKey: (action, code) => {
    const keys = { ...get().settings.keys, [action]: code }
    get().setSetting('keys', keys)
  },
  resetKeys: () => get().setSetting('keys', {}),

  setProfile: (patch) => {
    const profile = { ...get().profile, ...patch }
    write(KEYS.profile, profile)
    set({ profile })
  },
  setEquipment: (slot, id) => get().setProfile({ equipment: { ...get().profile.equipment, [slot]: id } }),
  setFlag: (k, v = true) => get().setProfile({ flags: { ...get().profile.flags, [k]: v } }),

  /** Adds per-run stats to the lifetime totals. */
  addTotals: (d) => {
    const t = { ...get().profile.totals }
    for (const k in d) t[k] = (t[k] || 0) + d[k]
    get().setProfile({ totals: t })
  },
  /** Returns the ids that were newly earned. */
  award: (ids) => {
    const a = { ...get().profile.achievements }
    const fresh = []
    for (const id of ids) if (!a[id]) { a[id] = Date.now(); fresh.push(id) }
    if (fresh.length) get().setProfile({ achievements: a })
    return fresh
  },
  recordChapter: (id, r) => {
    const cur = get().profile.chapters[id] || { plays: 0 }
    const next = { plays: cur.plays + 1, score: Math.max(cur.score || 0, r.score), time: cur.time ? Math.min(cur.time, r.time) : r.time, rank: betterRank(cur.rank, r.rank), difficulty: r.difficulty }
    get().setProfile({ chapters: { ...get().profile.chapters, [id]: next } })
  },
  recordMode: (key, r) => {
    const cur = get().profile.records[key] || {}
    const best = { ...cur }
    for (const k of Object.keys(r)) if (k === 'time' ? !cur[k] || r[k] < cur[k] : (r[k] || 0) > (cur[k] || 0)) best[k] = r[k]
    get().setProfile({ records: { ...get().profile.records, [key]: best } })
    return best
  },

  writeSave: (s) => { const save = { ...s, v: 2, savedAt: Date.now() }; write(KEYS.save, save); set({ save }) },
  clearSave: () => { try { localStorage.removeItem(KEYS.save) } catch { /* ignore */ } set({ save: null }) },
  resetAll: () => {
    for (const k of Object.values(KEYS)) { try { localStorage.removeItem(k) } catch { /* ignore */ } }
    set({ settings: { ...DEFAULT_SETTINGS }, profile: merge(DEFAULT_PROFILE, {}), save: null })
  },

  startGame: (launch) => set({ launch }),
  clearLaunch: () => set({ launch: null }),
}))

const RANKS = ['—', 'C', 'B', 'A', 'S']
export const betterRank = (a, b) => (RANKS.indexOf(b) > RANKS.indexOf(a) ? b : a || b)
export const rankFor = (score, par) => { const r = score / Math.max(1, par); return r >= 1.25 ? 'S' : r >= 0.95 ? 'A' : r >= 0.6 ? 'B' : 'C' }

// ---- unlock rules (derived from progress, never stored separately)
export const chaptersDone = (profile) => Object.keys(profile.chapters).length
export const chapterUnlocked = (profile, number) => number <= 1 || !!profile.chapters[ORDER[number - 2]]
export const ORDER = ['dha', 'gulistan', 'nipa', 'nagan', 'faisal']
export const weaponUnlocked = (profile, id) => (WEAPONS[id]?.unlock || 0) <= chaptersDone(profile)
export const characterUnlocked = (profile, id) => (CHARACTERS[id]?.unlock || 0) <= chaptersDone(profile)
export const freeRoamUnlocked = (profile) => !!profile.chapters.faisal || profile.flags.freeRoamUnlocked
