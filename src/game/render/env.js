// Time-of-day / atmosphere presets. Pure data so menus, tests and the renderer share them.
export const ENVS = {
  night: { label: 'NIGHT', top: 0x03050d, mid: 0x0b1222, hor: 0x1a2438, ground: 0x0a0c10, fog: 0x0a1019, fogNear: 6, hemiSky: 0x4a5c92, hemiGround: 0x222228, hemiI: 1.15, sun: 0x9db4ff, sunI: 1.05, sunDir: [-0.4, 0.8, 0.3], stars: 1, night: 1, exposure: 1.15, moon: 1 },
  dusk: { label: 'DUSK', top: 0x1a1f4a, mid: 0x7a4a62, hor: 0xe08a52, ground: 0x2a2024, fog: 0x6a4a50, fogNear: 14, hemiSky: 0xc59aa0, hemiGround: 0x4a3a3a, hemiI: 1.25, sun: 0xffa060, sunI: 2.0, sunDir: [-0.8, 0.32, 0.4], stars: 0.25, night: 0.55, exposure: 1.05, moon: 0 },
  dawn: { label: 'DAWN', top: 0x23305a, mid: 0x9a7a8a, hor: 0xf0b890, ground: 0x2a2a30, fog: 0x8a8090, fogNear: 14, hemiSky: 0xb8b0c8, hemiGround: 0x4a4a4e, hemiI: 1.2, sun: 0xffc890, sunI: 1.8, sunDir: [0.8, 0.3, 0.3], stars: 0.15, night: 0.35, exposure: 1.05, moon: 0 },
  day: { label: 'DAY', top: 0x3a78c8, mid: 0x8ab8e0, hor: 0xd8e6f0, ground: 0x6a6a5a, fog: 0xc4d4e0, fogNear: 25, hemiSky: 0xcfe2f5, hemiGround: 0x7a7060, hemiI: 1.5, sun: 0xfff2d8, sunI: 3.2, sunDir: [-0.5, 0.9, 0.3], stars: 0, night: 0, exposure: 1.0, moon: 0 },
  haze: { label: 'DUST HAZE', top: 0x8a7a62, mid: 0xb8a282, hor: 0xd8c4a0, ground: 0x6a5e48, fog: 0xb8a684, fogNear: 10, hemiSky: 0xd8c8a8, hemiGround: 0x6a5e48, hemiI: 1.45, sun: 0xffe0b0, sunI: 2.3, sunDir: [-0.5, 0.6, 0.4], stars: 0, night: 0, exposure: 1.0, moon: 0 },
  indoor: { label: 'INDOOR', top: 0x08090c, mid: 0x08090c, hor: 0x0c0e12, ground: 0x08090c, fog: 0x0a0b0e, fogNear: 6, hemiSky: 0x6a7080, hemiGround: 0x2a2a2e, hemiI: 1.0, sun: 0x9db4ff, sunI: 0.0, sunDir: [0, 1, 0], stars: 0, night: 1, exposure: 1.2, moon: 0 },
}
export const envOf = (sim) => ENVS[sim.flags.env || sim.map.env] || ENVS.night
