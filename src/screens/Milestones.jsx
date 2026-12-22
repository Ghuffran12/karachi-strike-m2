import { useNavigate, useParams } from 'react-router-dom'

// Honest status screen for features scheduled in later roadmap phases.
const info = {
  missions: ['Mission Selection', 'Phase 3 (DHA) and Phase 5 (Gulistan-e-Johar, NIPA, 4K Nagan, Shahrah-e-Faisal).'],
  modes: ['Game Modes', 'Phase 6: Zombie Survival, Team Objective, Sniper / Pistol / Rifle challenges, Free Roam.'],
  maps: ['Map Selection', 'Phase 5 (five Karachi chapters) and Phase 7 (six competitive maps).'],
  characters: ['Character Selection', 'Phase 8.'],
  equipment: ['Equipment Selection', 'Phase 3 (combat) and Phase 8 (selection UI).'],
  training: ['Training Ground', 'Phase 6.'],
}

export default function Milestones() {
  const { id } = useParams()
  const nav = useNavigate()
  const [title, text] = info[id] || ['Coming later', '']
  return (
    <div className="screen menu-bg">
      <div className="panel">
        <h2>{title}</h2>
        <p><strong>Not implemented yet.</strong> Scheduled for: {text}</p>
        <button className="back" onClick={() => nav('/')}>BACK</button>
      </div>
    </div>
  )
}
