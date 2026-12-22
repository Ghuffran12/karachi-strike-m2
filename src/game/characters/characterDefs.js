// Original fictional characters. Perks are small, balanced modifiers.
export const CHARACTERS = {
  imran: {
    name: 'IMRAN BAIG', role: 'Response Soldier', blurb: 'Veteran of the Emergency Response Unit. Calm under pressure, no frills.',
    perk: 'Balanced: +10% health', hp: 110, speed: 1, reload: 1, armor: 100, noise: 1, heal: 1, unlock: 0,
    look: { skin: 0xc49a78, top: 0x3d4a3a, bottom: 0x2a3128, hair: 0x15110e, helmet: 0x2c3a2c, vest: 0x4a5444 },
  },
  zara: {
    name: 'ZARA QURESHI', role: 'Field Medic', blurb: 'Trauma medic who volunteered for the first response wave.',
    perk: 'Medic: medkits heal +35%', hp: 100, speed: 1, reload: 1, armor: 100, noise: 1, heal: 1.35, unlock: 0,
    look: { skin: 0xb98a6a, top: 0xe9ecef, bottom: 0x2c3a4a, hair: 0x120d0b, scarf: 0xc84a3a, vest: 0xd0d6dc },
  },
  hamza: {
    name: 'HAMZA SIDDIQUI', role: 'Scout', blurb: 'Former courier who knows every shortcut in the city.',
    perk: 'Scout: +8% move speed, quieter footsteps', hp: 95, speed: 1.08, reload: 1, armor: 100, noise: 0.7, heal: 1, unlock: 1,
    look: { skin: 0xd0a888, top: 0x2f5a8a, bottom: 0x343a42, hair: 0x20160f, cap: 0xd9a82e, vest: 0x3a4658 },
  },
  ayesha: {
    name: 'AYESHA RIZVI', role: 'Rescue Engineer', blurb: 'Keeps the comms alive. Fast hands and faster reloads.',
    perk: 'Engineer: -15% reload time', hp: 100, speed: 1, reload: 0.85, armor: 100, noise: 1, heal: 1, unlock: 2,
    look: { skin: 0xc49a7a, top: 0xd9822e, bottom: 0x2a2f36, hair: 0x181210, scarf: 0x2a3a4a, vest: 0xd98a2e },
  },
  bilal: {
    name: 'BILAL CHAUDHRY', role: 'Heavy Support', blurb: 'Carries more, takes more. Not quick, but he does not stop.',
    perk: 'Heavy: +25 armour capacity', hp: 120, speed: 0.95, reload: 1.05, armor: 125, noise: 1.15, heal: 1, unlock: 3,
    look: { skin: 0xa87a58, top: 0x4a4038, bottom: 0x2a2622, hair: 0x120e0a, helmet: 0x3a3a3a, vest: 0x5a5448 },
  },
  nadia: {
    name: 'NADIA KHAN', role: 'Marksman', blurb: 'Steady hands. Spent nights on the rooftops of the old city.',
    perk: 'Marksman: precision weapons +20% damage', hp: 95, speed: 1, reload: 0.95, armor: 100, noise: 0.9, heal: 1, precision: 1.2, unlock: 4,
    look: { skin: 0xc8a080, top: 0x3a3f4a, bottom: 0x22262c, hair: 0x15100d, scarf: 0x6a2a2a, vest: 0x444a56 },
  },
}

// Fictional factions for Team Objective mode.
export const FACTIONS = {
  aegis: { name: 'AEGIS TASK FORCE', short: 'AEGIS', color: '#3aa0ff', hex: 0x3aa0ff, desc: 'Rapid rescue and security unit.',
    looks: [
      { skin: 0xc49a78, top: 0x2a4a7a, bottom: 0x1c2a44, hair: 0x15110e, helmet: 0x2a3a5a, vest: 0x3a5a8a },
      { skin: 0xb88a68, top: 0x2f5a8a, bottom: 0x1c2a44, hair: 0x120d0b, helmet: 0x2a3a5a, vest: 0x2a4a7a },
      { skin: 0xd0a888, top: 0x2a4a7a, bottom: 0x22304a, hair: 0x2a1c12, cap: 0x2a4a7a, vest: 0x3a5a8a },
    ] },
  raven: { name: 'RAVEN SYNDICATE', short: 'RAVEN', color: '#e0503a', hex: 0xe0503a, desc: 'Armed raiders who seized the facilities.',
    looks: [
      { skin: 0xb88a68, top: 0x6a2a2a, bottom: 0x241a1a, hair: 0x120d0b, helmet: 0x3a2020, vest: 0x4a2a2a },
      { skin: 0xc49a78, top: 0x7a3a2a, bottom: 0x2a1c1c, hair: 0x15110e, cap: 0x2a2a2a, vest: 0x5a3030 },
      { skin: 0xa87a58, top: 0x5a2a2a, bottom: 0x1c1616, hair: 0x20160f, helmet: 0x2a1c1c, vest: 0x6a3a3a },
    ] },
}

export const DIFFICULTY = {
  easy:   { label: 'EASY',   zHp: 0.8, zDmg: 0.6, zSpd: 0.92, zCount: 0.75, loot: 1.35, score: 0.8 },
  normal: { label: 'NORMAL', zHp: 1, zDmg: 1, zSpd: 1, zCount: 1, loot: 1, score: 1 },
  hard:   { label: 'HARD',   zHp: 1.3, zDmg: 1.4, zSpd: 1.08, zCount: 1.3, loot: 0.75, score: 1.5 },
}

// Chapter difficulty tiers scale the same knobs on top of the player's choice.
export const TIER = {
  Normal: { zHp: 1, zDmg: 1, zSpd: 1 },
  Intermediate: { zHp: 1.1, zDmg: 1.1, zSpd: 1.03 },
  Advanced: { zHp: 1.25, zDmg: 1.2, zSpd: 1.06 },
  Expert: { zHp: 1.4, zDmg: 1.3, zSpd: 1.1 },
}

export const GRAPHICS = {
  low:    { zombies: 14, npcs: 16, animals: 3, shadows: false, post: false, lights: 2, dpr: 1, fog: 55, particles: 300 },
  medium: { zombies: 22, npcs: 30, animals: 5, shadows: true, post: true, lights: 4, dpr: 1.25, fog: 75, particles: 700 },
  high:   { zombies: 30, npcs: 44, animals: 8, shadows: true, post: true, lights: 6, dpr: 2, fog: 95, particles: 1400 },
}
