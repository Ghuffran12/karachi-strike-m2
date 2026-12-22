// Mode registry (filled in as each mode lands). loadMode(launch) resolves to a content object for createSim.
export const MODES = {}
export async function loadMode(launch) {
  const m = MODES[launch.id]
  if (!m) throw new Error('This mode is not available yet: ' + launch.id)
  return m.load(launch)
}
