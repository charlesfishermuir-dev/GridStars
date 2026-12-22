import { useState } from 'react'
import type { Screen } from '../App'
import { loadTeams } from '../store'
import { teamVars } from './fx'

export function Home({ hasGame, go }: { hasGame: boolean; go: (s: Screen) => void }) {
  // The league's teams, as named on this device (Settings edits included).
  const [teams] = useState(() => loadTeams())
  return (
    <main className="screen home">
      <div className="logo">
        <div className="home-kicker"><span className="live-dot" /> GAME DAY · ROOKIE</div>
        <span className="logo-star">★</span>
        <h1>GridStars</h1>
        <div className="home-field" aria-hidden>
          {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((y) => <span key={y} style={{ left: `${y}%` }} />)}
          <b className="ball-shape" />
        </div>
        <div className="home-teams">
          {teams.map((t) => (
            <span key={t.id} className="home-team" style={teamVars(t.color)}>{t.short}</span>
          ))}
        </div>
      </div>
      <div className="stack home-menu">
        {hasGame && (
          <button className="big primary" onClick={() => go({ name: 'board' })}>Resume game</button>
        )}
        <button className={`big ${hasGame ? '' : 'primary'}`} onClick={() => go({ name: 'new' })}>New game</button>
        <button className="big" onClick={() => go({ name: 'season' })}>Season</button>
        <button className="big" onClick={() => go({ name: 'cards' })}>Cards</button>
        <button className="big" onClick={() => go({ name: 'history' })}>History</button>
        <button className="big" onClick={() => go({ name: 'settings' })}>Settings</button>
      </div>
    </main>
  )
}
