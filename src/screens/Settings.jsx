import { useNavigate } from 'react-router-dom'
import { useGame } from '../store/gameStore.js'

export default function Settings() {
  const nav = useNavigate()
  const { settings, setSetting } = useGame()

  return (
    <div className="screen menu-bg">
      <div className="panel">
        <h2>Settings</h2>
        <div className="row">
          <span>Graphics preset</span>
          <div className="seg">
            {['low', 'medium', 'high'].map((g) => (
              <button key={g} className={settings.graphics === g ? 'on' : ''} onClick={() => setSetting('graphics', g)}>
                {g.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div className="row">
          <span>Look sensitivity ({settings.sensitivity.toFixed(1)}x)</span>
          <input type="range" min="0.3" max="2.5" step="0.1" value={settings.sensitivity} onChange={(e) => setSetting('sensitivity', +e.target.value)} />
        </div>
        <div className="row">
          <span>Master volume ({Math.round(settings.masterVolume * 100)}%) — audio arrives in a later phase</span>
          <input type="range" min="0" max="1" step="0.05" value={settings.masterVolume} onChange={(e) => setSetting('masterVolume', +e.target.value)} />
        </div>
        <button className="back" onClick={() => nav('/')}>BACK</button>
      </div>
    </div>
  )
}
