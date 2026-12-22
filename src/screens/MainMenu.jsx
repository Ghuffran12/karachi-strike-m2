import { useNavigate } from 'react-router-dom'
import { useGame } from '../store/gameStore.js'

export default function MainMenu() {
  const nav = useNavigate()
  const save = useGame((s) => s.save)
  const clearSave = useGame((s) => s.clearSave)
  const startGame = useGame((s) => s.startGame)

  const items = [
    { label: 'New Game', sub: 'Chapter 01 — DHA', go: () => { clearSave(); startGame({ kind: 'chapter', id: 'dha' }); nav('/play') } },
    { label: 'Continue', sub: save ? `Saved: ${save.id.toUpperCase()} · ${save.name || 'checkpoint'}` : 'No saved game', go: () => { startGame({ kind: 'chapter', id: save.id, difficulty: save.difficulty, character: save.character, resume: true, snapshot: save.snapshot }); nav('/play') }, disabled: !save },
    { label: 'Mission Selection', go: () => nav('/milestones/missions') },
    { label: 'Game Modes', go: () => nav('/milestones/modes') },
    { label: 'Map Selection', go: () => nav('/milestones/maps') },
    { label: 'Character Selection', go: () => nav('/milestones/characters') },
    { label: 'Equipment Selection', go: () => nav('/milestones/equipment') },
    { label: 'Training Ground', go: () => nav('/milestones/training') },
    { label: 'Free Roam', go: () => nav('/milestones/freeroam'), sub: 'Locked until the final chapter' },
    { label: 'Settings / Graphics / Audio', go: () => nav('/settings') },
    { label: 'Controls', go: () => nav('/controls') },
    { label: 'Credits', go: () => nav('/credits') },
  ]

  return (
    <div className="screen menu-bg">
      <div className="menu">
        <h1 className="logo">KARACHI <span>STRIKE</span></h1>
        <p className="tag">SURVIVE THE CITY. COMPLETE THE MISSION.</p>
        {items.map((it) => (
          <button key={it.label} className="menu-btn" onClick={it.go} disabled={it.disabled}>
            {it.label}
            {it.sub && <small>{it.sub}</small>}
          </button>
        ))}
      </div>
    </div>
  )
}
