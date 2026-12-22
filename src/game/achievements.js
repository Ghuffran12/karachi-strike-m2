// Achievements: pure predicates over a finished run + lifetime totals. Evaluated by the Play screen when a run ends.
// ctx = { win, kind, id, stats, time, score, par, bonusAll, wave, boss, difficulty, totals }
export const ACHIEVEMENTS = [
  { id: 'first_blood', name: 'First Contact', desc: 'Put down your first infected.', test: (c) => c.totals.kills >= 1 },
  { id: 'dead_eye', name: 'Dead Eye', desc: '10 headshots in a single run.', test: (c) => c.stats.headshots >= 10 },
  { id: 'steady_hands', name: 'Steady Hands', desc: 'Finish a run with 60%+ accuracy (30+ shots).', test: (c) => c.stats.shots >= 30 && c.stats.hits / c.stats.shots >= 0.6 },
  { id: 'rescuer', name: 'First Responder', desc: 'Rescue 3 survivors in one run.', test: (c) => c.stats.rescued >= 3 },
  { id: 'lifesaver', name: 'Lifesaver', desc: 'Rescue 20 survivors in total.', test: (c) => c.totals.rescued >= 20 },
  { id: 'scavenger', name: 'Scavenger', desc: 'Open 5 supply crates in one run.', test: (c) => c.stats.crates >= 5 },
  { id: 'ch_dha', name: 'Silent Neighbourhood', desc: 'Complete DHA.', test: (c) => c.win && c.id === 'dha' },
  { id: 'ch_gulistan', name: 'Found the Signal', desc: 'Complete Gulistan-e-Johar.', test: (c) => c.win && c.id === 'gulistan' },
  { id: 'ch_nipa', name: 'Broken Highway', desc: 'Complete NIPA.', test: (c) => c.win && c.id === 'nipa' },
  { id: 'ch_nagan', name: 'No Way Back', desc: 'Complete 4K Nagan.', test: (c) => c.win && c.id === 'nagan' },
  { id: 'ch_faisal', name: 'Last Evacuation', desc: 'Complete Shahrah-e-Faisal.', test: (c) => c.win && c.id === 'faisal' },
  { id: 'untouched', name: 'Untouched', desc: 'Complete a chapter without taking damage.', test: (c) => c.win && c.kind === 'chapter' && c.stats.damageTaken <= 0 },
  { id: 'ghost', name: 'Ghost', desc: 'Complete a chapter firing 15 shots or fewer.', test: (c) => c.win && c.kind === 'chapter' && c.stats.shots <= 15 },
  { id: 'thorough', name: 'Thorough', desc: 'Complete every bonus objective in a chapter.', test: (c) => c.win && c.kind === 'chapter' && c.bonusAll },
  { id: 'speed', name: 'Against the Clock', desc: 'Beat a chapter\'s par time.', test: (c) => c.win && c.kind === 'chapter' && c.par && c.time <= c.par },
  { id: 'warden', name: 'Warden Down', desc: 'Defeat the Warden.', test: (c) => !!c.stats.byType?.warden },
  { id: 'conductor', name: 'End of the Line', desc: 'Defeat the Conductor.', test: (c) => !!c.stats.byType?.conductor },
  { id: 'hundred', name: 'Hundred Down', desc: 'Defeat 100 infected in total.', test: (c) => c.totals.kills >= 100 },
  { id: 'thousand', name: 'Thousand Down', desc: 'Defeat 1,000 infected in total.', test: (c) => c.totals.kills >= 1000 },
  { id: 'all_clear', name: 'All Chapters', desc: 'Complete all five chapters.', test: (c) => ['dha', 'gulistan', 'nipa', 'nagan', 'faisal'].every((k) => c.done.includes(k)) },
  { id: 'wave5', name: 'Hold the Line', desc: 'Reach wave 5 in Zombie Survival.', test: (c) => c.kind === 'mode' && c.id === 'survival' && c.wave >= 5 },
  { id: 'wave10', name: 'Last Stand', desc: 'Reach wave 10 in Zombie Survival.', test: (c) => c.kind === 'mode' && c.id === 'survival' && c.wave >= 10 },
  { id: 'champion', name: 'Task Force Victory', desc: 'Win a Team Objective match.', test: (c) => c.win && c.kind === 'mode' && c.id === 'team' },
  { id: 'range', name: 'Range Qualified', desc: 'Complete the Training Ground.', test: (c) => c.win && c.kind === 'training' },
  { id: 'explorer', name: 'City Explorer', desc: 'Find 5 radio logs in Free Roam.', test: (c) => (c.logs || 0) >= 5 },
]

export const achievementById = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]))

/** Returns the ids whose predicates hold for this context (caller filters out the ones already earned). */
export function evaluate(ctx) {
  const out = []
  for (const a of ACHIEVEMENTS) { try { if (a.test(ctx)) out.push(a.id) } catch { /* a malformed context never blocks the result screen */ } }
  return out
}
