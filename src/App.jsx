import { Routes, Route, Navigate } from 'react-router-dom'
import MainMenu from './screens/MainMenu.jsx'
import Settings from './screens/Settings.jsx'
import Controls from './screens/Controls.jsx'
import Credits from './screens/Credits.jsx'
import Milestones from './screens/Milestones.jsx'
import Play from './screens/Play.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<MainMenu />} />
      <Route path="/play" element={<Play />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/controls" element={<Controls />} />
      <Route path="/credits" element={<Credits />} />
      <Route path="/milestones/:id" element={<Milestones />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
