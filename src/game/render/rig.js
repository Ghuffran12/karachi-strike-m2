// Procedural humanoid poses. Each function fills a target pose; the renderer smooths towards it so state changes blend.
// Angles in radians. Rx(+) swings a hanging limb FORWARD (-Z). Knee/elbow: positive flex bends shin back / forearm forward.
export const POSE_KEYS = ['bodyY', 'lean', 'pitch', 'roll', 'twist', 'hl', 'hr', 'kl', 'kr', 'sl', 'sr', 'el', 'er', 'al', 'ar', 'hy', 'hp', 'sc']
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const lerp = (a, b, t) => a + (b - a) * t

export const newPose = () => { const o = {}; for (const k of POSE_KEYS) o[k] = 0; o.sc = 1; return o }
export function resetPose(p) { for (const k of POSE_KEYS) p[k] = 0; p.sc = 1; return p }

/** Walking / running gait. amp 0..1.3 leg swing, arm 0..1 arm swing. */
export function gait(p, ph, amp, arm = 0.8, knee = 1) {
  const s = Math.sin(ph), c = Math.cos(ph)
  p.hl = s * 0.62 * amp; p.hr = -s * 0.62 * amp
  p.kl = Math.max(0, Math.sin(ph + 1.7)) * 0.95 * amp * knee; p.kr = Math.max(0, Math.sin(ph + 1.7 + Math.PI)) * 0.95 * amp * knee
  p.sl = -s * 0.55 * arm * amp; p.sr = s * 0.55 * arm * amp
  p.el = 0.25 + Math.max(0, s) * 0.5 * amp; p.er = 0.25 + Math.max(0, -s) * 0.5 * amp
  p.bodyY += Math.abs(c) * 0.035 * amp
  p.roll += s * 0.03 * amp
  p.twist += s * 0.08 * amp
}

export function poseNpc(p, n, t, ph) {
  const a = n.anim
  p.hy = n.headYaw || 0
  switch (a) {
    case 'walk': gait(p, ph, 0.75); break
    case 'carry': gait(p, ph, 0.6, 0.1); p.sl = p.sr = 0.9; p.el = p.er = 1.2; break
    case 'flee': gait(p, ph, 1.25, 1.1); p.lean = 0.25; p.el = p.er = 1.0; break
    case 'cower': p.bodyY = -0.62; p.lean = 0.5; p.hl = p.hr = 1.2; p.kl = p.kr = 1.8; p.sl = p.sr = 2.4; p.el = p.er = 1.5; p.hp = 0.5; break
    case 'sit': p.bodyY = -0.46; p.hl = p.hr = 1.5; p.kl = p.kr = 1.5; p.sl = p.sr = 0.5; p.el = p.er = 0.9; break
    case 'work': p.lean = 0.2; p.sl = 0.9 + Math.sin(t * 3) * 0.3; p.sr = 0.9 + Math.cos(t * 3) * 0.3; p.el = p.er = 1.0; break
    case 'talk': p.sr = 0.5 + Math.sin(t * 4.2 + n.st) * 0.35; p.er = 1.1 + Math.sin(t * 5.1) * 0.3; p.sl = 0.1; p.el = 0.3; p.hy += Math.sin(t * 2) * 0.15; p.hp = Math.sin(t * 3.3) * 0.08; break
    case 'wait': p.sl = -0.1; p.sr = 0.6; p.er = 2.0; p.el = 0.2; p.roll = 0.04; break
    case 'look': p.hp = -0.1; p.sl = p.sr = 0.0; break
    default: p.sl = Math.sin(t * 1.3 + n.st) * 0.04; p.sr = -p.sl; p.bodyY = Math.sin(t * 1.7 + n.st) * 0.008
  }
  if (n.role === 'elder' || n.look?.cane) { p.lean += 0.14; p.hp += 0.18; if (a === 'walk') p.bodyY -= 0.02 }
}

export function posePerson(p, f, t, ph, armed) {
  // f: { speed 0..1.2, crouching, sprinting, pitch, aiming, reloading, healing, firing, dead }
  const sp = f.speed
  p.hy = 0; p.hp = clamp(-(f.pitch || 0) * 0.5, -0.5, 0.5)
  if (f.dead) { p.pitch = Math.PI / 2; p.bodyY = -0.7; p.sl = 0.3; p.sr = -0.3; return }
  if (f.crouching) { p.bodyY = -0.42; p.hl = 0.9; p.hr = 0.4; p.kl = 1.5; p.kr = 1.4; p.lean = 0.2 }
  if (sp > 0.05) gait(p, ph, clamp(sp * (f.crouching ? 0.7 : 1.1), 0, 1.25), armed ? 0.2 : 0.8)
  if (f.sprinting) p.lean += 0.28
  if (armed) {
    const pit = clamp(f.pitch || 0, -0.9, 0.9)
    const aim = f.aiming || f.firing
    const raise = aim ? 1.45 + pit * 0.9 : 0.85
    p.sr = raise; p.er = aim ? 0.28 : 0.9
    p.sl = raise - 0.1; p.el = aim ? 0.75 : 1.0; p.al = aim ? -0.5 : -0.2; p.ar = 0.04
    if (f.reloading) { p.sl = 0.8; p.el = 1.7; p.al = -0.35 }
    if (f.healing) { p.sl = 1.1; p.sr = 0.5; p.er = 1.7; p.el = 1.9; p.hp = 0.35; p.lean += 0.15 }
    p.twist -= aim ? 0.28 : 0
  }
}

export function poseZombie(p, z, t, ph) {
  const d = z.def
  const lean = d.lean || 0
  const sway = Math.sin(t * 1.6 + z.id * 1.7)
  p.hy = Math.sin(t * 0.9 + z.id) * 0.25
  const dormant = () => {
    switch (z.posture) {
      case 'lie': p.pitch = Math.PI / 2; p.bodyY = -0.7; p.sl = 0.3; p.sr = -0.2; p.hl = 0.1; p.kl = 0.2; p.hr = -0.1; p.kr = 0.5; p.hp = 0.1; p.roll = 0.05; break
      case 'sit': p.bodyY = -0.46; p.hl = p.hr = 1.5; p.kl = p.kr = 1.5; p.lean = 0.5; p.hp = 0.55; p.sl = p.sr = 0.3; p.el = p.er = 0.4; break
      case 'kneel': p.bodyY = -0.45; p.hl = 1.5; p.kl = 1.8; p.hr = 0.2; p.kr = 1.6; p.lean = 0.45; p.hp = 0.5; p.sl = p.sr = 0.5; p.el = p.er = 0.9; break
      case 'lean': p.lean = -0.18; p.hp = 0.4; p.sl = 0.1; p.sr = 0.0; p.roll = 0.08; break
      default: p.lean = 0.3; p.hp = 0.5; p.sl = p.sr = 0.25 + sway * 0.04; p.el = p.er = 0.35; p.roll = sway * 0.03
    }
  }
  switch (z.state) {
    case 'dormant': dormant(); if (z.posture === 'stand') p.sc = 1; break
    case 'awakening': {
      const u = clamp(z.st / Math.max(0.3, d.awake), 0, 1)
      const a = newPose(); const saved = { ...p }
      dormant(); Object.assign(a, p)
      Object.assign(p, saved)
      const s = u * u * (3 - 2 * u)
      for (const k of ['bodyY', 'lean', 'pitch', 'roll', 'hl', 'hr', 'kl', 'kr', 'sl', 'sr', 'el', 'er', 'hp']) p[k] = lerp(a[k], k === 'sl' || k === 'sr' ? 0.7 : k === 'lean' ? 0.28 : 0, s)
      break
    }
    case 'wandering': gait(p, ph, 0.45, 0.2, 0.6); p.lean = 0.28 + lean; p.hp = 0.35; p.sl = 0.65 + sway * 0.12; p.sr = 0.55 - sway * 0.1; p.el = p.er = 0.5; p.roll += sway * 0.05; break
    case 'alerted': p.lean = 0.12; p.hp = -0.35; p.sl = p.sr = d.special === 'howler' ? -0.5 : 1.0; p.el = p.er = 0.4; p.al = p.ar = d.special === 'howler' ? 0.9 : 0.25; if (z.ab?.scream) p.hp = -0.9; break
    case 'pursuing': gait(p, ph, 1.05 + lean * 0.5, 0.25, 0.8); p.lean = 0.35 + lean; p.hp = -0.05; p.sl = 1.2 + Math.sin(ph) * 0.15; p.sr = 1.1 - Math.sin(ph) * 0.15; p.el = p.er = 0.5; if (z.leaping) { p.lean = 0.6; p.sl = p.sr = 2.4; p.hl = -0.8; p.hr = 0.6; p.kl = p.kr = 1.0 } break
    case 'attacking': {
      const wu = Math.max(0.1, d.windup)
      const u = clamp(z.st / wu, 0, 1)
      const raise = z.atkDone ? lerp(2.4, 0.5, clamp((z.st - wu) / 0.25, 0, 1)) : lerp(0.9, 2.6, u)
      p.sl = raise; p.sr = raise - 0.2; p.el = p.er = 0.3; p.lean = z.atkDone ? 0.5 : 0.1 - u * 0.12; p.hp = z.atkDone ? 0.3 : -0.4; p.hl = 0.25; p.hr = -0.25
      break
    }
    case 'stunned': p.lean = 0.2; p.hp = 0.6; p.sl = p.sr = 0.2; p.hy = Math.sin(t * 28) * 0.35; p.roll = Math.sin(t * 20) * 0.08; p.bodyY = -0.03; break
    case 'defeated': {
      const u = clamp(z.deadT / 0.7, 0, 1)
      const e = u * u * (3 - 2 * u)
      p.pitch = e * Math.PI / 2; p.bodyY = -0.7 * e; p.sl = lerp(0.6, 0.2, e); p.sr = lerp(0.6, -0.4, e); p.hp = 0.1
      p.sc = z.deadT > 4.6 ? clamp(1 - (z.deadT - 4.6) / 1.2, 0.01, 1) : 1
      break
    }
  }
  if (z.hitAnimT > 0 && z.state !== 'defeated') { p.lean -= 0.25 * (z.hitAnimT / 0.18); p.hp -= 0.3 }
}

export function poseAnimal(p, a, t, ph) {
  // animals use their own simple parameters stored in the pose object
  const mv = a.moving ? 1 : 0
  p.hl = Math.sin(ph) * 0.7 * mv; p.hr = -Math.sin(ph) * 0.7 * mv
  p.sl = -Math.sin(ph) * 0.7 * mv; p.sr = Math.sin(ph) * 0.7 * mv
  p.hy = a.state === 'sleep' ? 0 : Math.sin(t * 1.3 + a.x) * 0.2
  p.bodyY = a.state === 'sit' ? -0.12 : a.state === 'sleep' ? -0.22 : Math.abs(Math.sin(ph)) * 0.03 * mv
  p.lean = a.state === 'sit' ? -0.5 : 0
}
