import { useNavigate } from 'react-router-dom'

export default function Credits() {
  const nav = useNavigate()
  return (
    <div className="screen menu-bg">
      <div className="panel">
        <h2>Credits</h2>
        <p>KARACHI STRIKE — original concept and design.</p>
        <p>Built with React, Three.js, React Three Fiber, Drei, Rapier, Zustand and Vite.</p>
        <p>All Phase 1 visuals are procedural geometry created in code; no third-party assets are used.</p>
        <button className="back" onClick={() => nav('/')}>BACK</button>
      </div>
    </div>
  )
}
