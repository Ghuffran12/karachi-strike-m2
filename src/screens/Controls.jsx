import { useNavigate } from 'react-router-dom'

const rows = [
  ['Move', 'W A S D'],
  ['Look', 'Mouse (click the game to capture)'],
  ['Jump', 'Space'],
  ['Sprint', 'Shift'],
  ['Crouch (hold)', 'C'],
  ['Pause', 'Esc'],
  ['Shoot / Aim / Reload / Interact / Inventory', 'Phase 3 (not yet implemented)'],
]

export default function Controls() {
  const nav = useNavigate()
  return (
    <div className="screen menu-bg">
      <div className="panel">
        <h2>Controls</h2>
        <table>
          <tbody>
            {rows.map(([a, k]) => (
              <tr key={a}><td>{a}</td><td><kbd>{k}</kbd></td></tr>
            ))}
          </tbody>
        </table>
        <p>Mobile: left joystick to move, drag the right side to look, on-screen Jump / Sprint / Crouch buttons.</p>
        <button className="back" onClick={() => nav('/')}>BACK</button>
      </div>
    </div>
  )
}
