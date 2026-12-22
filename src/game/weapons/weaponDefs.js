// Original, fictional arcade equipment. Numbers are game-balance values, not real-world specifications.
// Weapon models are lists of boxes in weapon space: origin = grip, muzzle points toward -Z, +Y up.
// Format: [x, y, z, sx, sy, sz, colorHex]
const M = 0x2b2f36, D = 0x15181c, G = 0x4a525c, W = 0x6b4a2b, ACC = 0xe0a526, BL = 0x3aa0ff

export const AMMO_TYPES = {
  pistol:    { label: 'PISTOL',    cap: 180, color: '#e8c25a' },
  rifle:     { label: 'RIFLE',     cap: 300, color: '#d98a3a' },
  precision: { label: 'PRECISION', cap: 50,  color: '#b8d0e8' },
  heavy:     { label: 'HEAVY',     cap: 80,  color: '#d95a4a' },
  cell:      { label: 'ENERGY CELL', cap: 60, color: '#5ac8ff' },
}

export const SLOT_CLASSES = ['pistol', 'rifle', 'precision', 'heavy', 'nonlethal'] // slots 1..5

export const WEAPONS = {
  sidearm: {
    name: 'S-9 SENTINEL', cls: 'pistol', ammo: 'pistol', mag: 15, startReserve: 60,
    dmg: 22, pellets: 1, interval: 0.2, auto: false, reload: 1.4, spread: 1.6, spreadMove: 1.6, bloom: 0.6, bloomMax: 3, range: 70, falloff: 25,
    headMult: 2, recoil: 1.1, noise: 26, zoom: 0.85, tracer: '#ffd890', sfx: { shot: 'shot_pistol_a', reload: 'reload_pistol' }, unlock: 0,
    desc: 'Reliable rescue-unit sidearm. Accurate, forgiving, cheap on ammo.',
    model: [[0, 0.04, -0.14, 0.04, 0.05, 0.24, M], [0, -0.01, -0.02, 0.036, 0.05, 0.14, G], [0, -0.09, 0.03, 0.036, 0.12, 0.05, D], [0, 0.07, -0.27, 0.012, 0.015, 0.012, ACC]],
  },
  hand_cannon: {
    name: 'BULLDOG R-6', cls: 'pistol', ammo: 'pistol', mag: 6, startReserve: 30,
    dmg: 78, pellets: 1, interval: 0.62, auto: false, reload: 2.4, spread: 1.0, spreadMove: 1.4, bloom: 1.2, bloomMax: 4, range: 80, falloff: 35,
    headMult: 2.2, recoil: 3.2, noise: 42, zoom: 0.85, tracer: '#ffc060', stun: 0.35, sfx: { shot: 'shot_pistol_heavy', reload: 'reload_pistol' }, unlock: 2,
    desc: 'Slow, heavy revolver. Every shot counts and staggers infected.',
    model: [[0, 0.05, -0.17, 0.05, 0.055, 0.3, G], [0, 0.03, -0.03, 0.06, 0.07, 0.07, M], [0, -0.09, 0.04, 0.04, 0.13, 0.06, W]],
  },
  carbine: {
    name: 'KESTREL AR-7', cls: 'rifle', ammo: 'rifle', mag: 30, startReserve: 120,
    dmg: 20, pellets: 1, interval: 0.1, auto: true, reload: 2.1, spread: 1.9, spreadMove: 2.2, bloom: 0.38, bloomMax: 5, range: 90, falloff: 35,
    headMult: 2, recoil: 0.9, noise: 42, zoom: 0.7, tracer: '#ffe0a0', sfx: { shot: 'shot_rifle_a', reload: 'reload_rifle' }, unlock: 1,
    desc: 'Dependable automatic carbine. Climbs when held; short bursts stay on target.',
    model: [[0, 0.02, -0.3, 0.05, 0.06, 0.62, M], [0, -0.01, 0.12, 0.05, 0.08, 0.28, W], [0, -0.1, -0.12, 0.04, 0.16, 0.07, D], [0, -0.08, -0.02, 0.04, 0.1, 0.05, D], [0, 0.08, -0.2, 0.03, 0.03, 0.2, G], [0, 0.04, -0.66, 0.025, 0.025, 0.12, G]],
  },
  burst_rifle: {
    name: 'FALCON BR-3', cls: 'rifle', ammo: 'rifle', mag: 24, startReserve: 96,
    dmg: 27, pellets: 1, interval: 0.4, auto: false, burst: 3, burstGap: 0.065, reload: 2.0, spread: 1.1, spreadMove: 1.8, bloom: 0.3, bloomMax: 3, range: 100, falloff: 45,
    headMult: 2.1, recoil: 1.0, noise: 40, zoom: 0.65, tracer: '#9fd8ff', sfx: { shot: 'shot_rifle_burst', reload: 'reload_rifle' }, unlock: 3,
    desc: 'Disciplined three-round bursts. Precise at mid range.',
    model: [[0, 0.02, -0.28, 0.05, 0.065, 0.58, G], [0, -0.01, 0.12, 0.05, 0.08, 0.26, D], [0, -0.1, -0.1, 0.04, 0.15, 0.07, M], [0, 0.09, -0.15, 0.04, 0.04, 0.3, BL], [0, 0.03, -0.62, 0.03, 0.03, 0.14, M]],
  },
  marksman: {
    name: 'LONGWATCH M-12', cls: 'precision', ammo: 'precision', mag: 5, startReserve: 20,
    dmg: 135, pellets: 1, interval: 1.2, auto: false, reload: 2.6, spread: 3.2, spreadMove: 5, aimSpread: 0.03, bloom: 0, bloomMax: 0, range: 220, falloff: 120,
    headMult: 2.6, recoil: 4, noise: 58, zoom: 0.22, scope: true, tracer: '#ffffff', sfx: { shot: 'shot_precision', reload: 'reload_precision' }, unlock: 2,
    desc: 'Bolt-action precision rifle with a 4x scope. One shot, one decision.',
    model: [[0, 0.02, -0.45, 0.045, 0.055, 1.0, M], [0, -0.01, 0.2, 0.05, 0.09, 0.34, W], [0, 0.11, -0.12, 0.05, 0.05, 0.3, D], [0, -0.07, -0.1, 0.035, 0.08, 0.1, D], [0, 0.03, -1.0, 0.025, 0.025, 0.14, G]],
  },
  dmr: {
    name: 'ARBITER DM-4', cls: 'precision', ammo: 'precision', mag: 10, startReserve: 30,
    dmg: 64, pellets: 1, interval: 0.42, auto: false, reload: 2.3, spread: 2.4, spreadMove: 4, aimSpread: 0.15, bloom: 0.5, bloomMax: 2, range: 180, falloff: 90,
    headMult: 2.3, recoil: 2.2, noise: 50, zoom: 0.33, scope: true, tracer: '#ffeec0', sfx: { shot: 'shot_precision', reload: 'reload_rifle' }, unlock: 4,
    desc: 'Semi-automatic marksman rifle with a 3x scope.',
    model: [[0, 0.02, -0.38, 0.05, 0.06, 0.82, G], [0, -0.01, 0.15, 0.05, 0.085, 0.3, D], [0, -0.1, -0.12, 0.04, 0.15, 0.07, M], [0, 0.11, -0.1, 0.045, 0.045, 0.26, M]],
  },
  scatter: {
    name: 'THUNDERCLAP SG-8', cls: 'heavy', ammo: 'heavy', mag: 8, startReserve: 24,
    dmg: 11, pellets: 9, interval: 0.85, auto: false, reload: 2.8, spread: 6.5, spreadMove: 7.5, bloom: 0, bloomMax: 0, range: 30, falloff: 8,
    headMult: 1.5, recoil: 4.5, noise: 52, zoom: 0.85, tracer: '#ffb870', stun: 0.45, knock: 1.1, sfx: { shot: 'shot_scatter', reload: 'reload_scatter' }, unlock: 1,
    desc: 'Devastating up close, weak at range. Staggers whatever it hits.',
    model: [[0, 0.02, -0.34, 0.06, 0.06, 0.72, D], [0, 0.0, 0.1, 0.055, 0.08, 0.3, W], [0, -0.06, -0.3, 0.07, 0.05, 0.28, W], [0, 0.03, -0.72, 0.045, 0.045, 0.08, G]],
  },
  lmg: {
    name: 'HAMMERFALL LMG', cls: 'heavy', ammo: 'rifle', mag: 100, startReserve: 200,
    dmg: 17, pellets: 1, interval: 0.085, auto: true, reload: 4.6, spread: 2.8, spreadMove: 3.6, bloom: 0.3, bloomMax: 7, range: 85, falloff: 30,
    headMult: 1.8, recoil: 0.8, noise: 55, zoom: 0.8, tracer: '#ffd050', sfx: { shot: 'shot_lmg', reload: 'reload_lmg' }, unlock: 5,
    desc: 'Belt-fed area denial. Burns through reserve rifle ammunition fast.',
    model: [[0, 0.03, -0.35, 0.07, 0.08, 0.8, D], [0, 0.0, 0.14, 0.06, 0.09, 0.3, M], [0, -0.12, -0.05, 0.12, 0.16, 0.16, G], [0, -0.09, -0.34, 0.04, 0.12, 0.05, D], [0, 0.05, -0.82, 0.035, 0.035, 0.2, M]],
  },
  pulse: {
    name: 'ARC-9 PULSE EMITTER', cls: 'nonlethal', ammo: 'cell', mag: 12, startReserve: 36,
    dmg: 4, pellets: 1, interval: 0.5, auto: false, reload: 1.4, spread: 0.8, spreadMove: 1.5, bloom: 0, bloomMax: 0, range: 24, falloff: 12,
    headMult: 1, recoil: 0.4, noise: 10, zoom: 0.85, tracer: '#5ac8ff', stun: 3.0, nonlethal: true, sfx: { shot: 'shot_stun', reload: 'reload_stun' }, unlock: 1,
    desc: 'Non-lethal energy pulse. Stuns infected for several seconds. Quiet.',
    model: [[0, 0.03, -0.16, 0.06, 0.07, 0.3, 0xdadfe6], [0, -0.07, 0.03, 0.04, 0.12, 0.06, D], [0, 0.03, -0.34, 0.04, 0.04, 0.06, BL], [0, 0.085, -0.12, 0.02, 0.02, 0.18, BL]],
  },
}
export const BATON = { name: 'SHOCK BATON', dmg: 14, stun: 0.9, range: 2.1, arc: 1.7, interval: 0.55, noise: 6 }

export const DEFAULT_LOADOUT = ['sidearm', 'carbine', null, null, 'pulse']
export const weaponList = () => Object.entries(WEAPONS).map(([id, w]) => ({ id, ...w }))
export const slotOf = (id) => SLOT_CLASSES.indexOf(WEAPONS[id].cls)
