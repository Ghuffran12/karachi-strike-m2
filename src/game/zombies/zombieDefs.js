// Infected classes. Stylised, non-graphic. All values are gameplay numbers.
export const ZTYPES = {
  standard: {
    name: 'INFECTED', hp: 60, spd: 1.9, wanderSpd: 0.8, dmg: 11, reach: 1.45, windup: 0.5, recover: 0.55, cd: 1.0,
    sight: 15, cone: 2.0, wake: 5.5, scale: 1, score: 100, body: 1, stunRes: 0, awake: 1.3,
    skin: 0x8c9a86, shirt: 0x5a4a3a, pants: 0x34383f, eye: 0xff5a3a,
  },
  fast: {
    name: 'RUNNER', hp: 34, spd: 4.3, wanderSpd: 1.2, dmg: 8, reach: 1.4, windup: 0.28, recover: 0.4, cd: 0.7,
    sight: 20, cone: 2.4, wake: 7.5, scale: 0.95, score: 150, body: 1, stunRes: 0, awake: 0.9, lean: 0.35,
    skin: 0x9aa68a, shirt: 0x7a3a3a, pants: 0x2a2f38, eye: 0xffb03a,
  },
  heavy: {
    name: 'BRUTE', hp: 270, spd: 1.3, wanderSpd: 0.6, dmg: 26, reach: 1.95, windup: 0.85, recover: 0.8, cd: 1.7,
    sight: 14, cone: 1.8, wake: 6, scale: 1.3, score: 300, body: 0.72, stunRes: 0.6, awake: 1.9, wide: 1.45,
    skin: 0x7a8a78, shirt: 0x3a4a5a, pants: 0x2a2a2a, eye: 0xff2a2a, armor: 0x555b63,
  },
  howler: {
    name: 'HOWLER', hp: 52, spd: 2.7, wanderSpd: 1.0, dmg: 7, reach: 1.4, windup: 0.5, recover: 0.5, cd: 1.2,
    sight: 24, cone: 3.0, wake: 8, scale: 0.98, score: 400, body: 1, stunRes: 0.2, awake: 1.1,
    special: 'howler', keepMin: 8, keepMax: 13, screamWindup: 1.15, screamCd: 10, screamRadius: 48,
    skin: 0xa8b8c8, shirt: 0x2a5a7a, pants: 0x242a34, eye: 0x5ae0ff, glow: 0x5ae0ff,
  },
  leaper: {
    name: 'LEAPER', hp: 44, spd: 3.1, wanderSpd: 1.1, dmg: 9, reach: 1.4, windup: 0.4, recover: 0.5, cd: 0.9,
    sight: 20, cone: 2.4, wake: 7, scale: 1.0, score: 350, body: 1, stunRes: 0, awake: 0.9,
    special: 'leaper', leapMin: 3.5, leapMax: 9.5, leapWindup: 0.55, leapSpeed: 12.5, leapCd: 3.4, leapDmg: 17, lean: 0.5, long: 1.25,
    skin: 0x9a8a6a, shirt: 0x4a3a2a, pants: 0x3a3022, eye: 0xd0ff3a, glow: 0xd0ff3a,
  },
  warden: {
    name: 'THE WARDEN', boss: true, hp: 1900, spd: 2.3, wanderSpd: 1.0, dmg: 34, reach: 2.7, windup: 0.75, recover: 0.7, cd: 1.5,
    sight: 40, cone: 4, wake: 20, scale: 1.85, score: 3000, body: 0.8, stunRes: 0.9, awake: 2.2, wide: 1.5,
    abilities: ['charge', 'slam', 'summon'], phases: [0.66, 0.33], summon: { type: 'standard', count: 4 },
    skin: 0x6a7a68, shirt: 0x2a3a4a, pants: 0x1c1c20, eye: 0xff3030, armor: 0x7a6a3a, glow: 0xff7a30,
    sfx: { roar: 'z_boss_roar', slam: 'z_boss_slam', charge: 'z_boss_charge', hurt: 'z_boss_hurt', die: 'z_boss_die' },
  },
  conductor: {
    name: 'THE CONDUCTOR', boss: true, hp: 3400, spd: 2.9, wanderSpd: 1.1, dmg: 30, reach: 2.5, windup: 0.6, recover: 0.6, cd: 1.2,
    sight: 50, cone: 4, wake: 25, scale: 1.7, score: 6000, body: 0.85, stunRes: 0.95, awake: 2.4, wide: 1.25,
    abilities: ['scream', 'leap', 'slam', 'summon'], phases: [0.75, 0.5, 0.25], summon: { type: 'fast', count: 5 },
    skin: 0x7a8aa0, shirt: 0x20243a, pants: 0x101420, eye: 0x6a8aff, armor: 0x3a3f5a, glow: 0x6a8aff,
    special: 'howler', screamWindup: 1.3, screamCd: 14, screamRadius: 60,
    leapMin: 4, leapMax: 12, leapWindup: 0.7, leapSpeed: 14, leapCd: 5, leapDmg: 22,
    sfx: { roar: 'z_boss_roar', slam: 'z_boss_slam', charge: 'z_boss_charge', hurt: 'z_boss_hurt', die: 'z_boss_die' },
  },
}

export const ZSFX = {
  idle: ['z_idle_1', 'z_idle_2', 'z_idle_3'],
  awaken: ['z_awaken_1', 'z_awaken_2'],
  alert: ['z_alert_1', 'z_alert_2'],
  attack: ['z_attack_1', 'z_attack_2', 'z_attack_3'],
  hurt: ['z_hurt_1', 'z_hurt_2', 'z_hurt_3'],
  die: ['z_die_1', 'z_die_2', 'z_die_3'],
}

export const ZSTATES = ['dormant', 'awakening', 'wandering', 'alerted', 'pursuing', 'attacking', 'stunned', 'defeated']
