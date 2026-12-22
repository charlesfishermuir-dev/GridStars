import { replay } from '../engine/game'
import type { SavedGame } from '../engine/types'
import { TopBar } from './common'

export function History({ games, onOpen, onBack, seasonName, inSeason, onToggleSeason }: {
  games: SavedGame[]; onOpen: (id: string) => void; onBack: () => void
  seasonName: string; inSeason: (id: string) => boolean; onToggleSeason: (id: string, on: boolean) => void
}) {
  // Season record per team name
  const record = new Map<string, { w: number; l: number }>()
  const rows = games.map((g) => {
    const s = replay(g.setup, g.actions)
    g.setup.teams.forEach((t, i) => {
      const r = record.get(t.name) ?? { w: 0, l: 0 }
      if (s.winner === i) r.w += 1
      else if (s.winner !== null) r.l += 1
      record.set(t.name, r)
    })
    return { g, s }
  })
  return (
    <main className="screen">
      <TopBar title="History" onBack={onBack} />
      {games.length === 0 && <p className="muted center">No finished games yet.</p>}
      {record.size > 0 && (
        <section className="card">
          <h2>Season record</h2>
          {[...record.entries()].map(([name, r]) => <p key={name}>{name}: {r.w}–{r.l}</p>)}
        </section>
      )}
      {rows.map(({ g, s }) => (
        <div key={g.setup.id} className="historyitem">
        <button className="historyrow" onClick={() => onOpen(g.setup.id)}>
          <span className="muted">{new Date(g.setup.createdAt).toLocaleDateString()}</span>
          <b>{g.setup.teams[0].short} {s.score[0]} – {s.score[1]} {g.setup.teams[1].short}</b>
          <span className="muted">{g.setup.testerGroup} · matchup +{g.setup.settings.matchupBonus}</span>
        </button>
        {g.finished && (
          <button
            className={`seasonchip ${inSeason(g.setup.id) ? 'on' : ''}`}
            onClick={() => onToggleSeason(g.setup.id, !inSeason(g.setup.id))}
            aria-label={inSeason(g.setup.id) ? `Remove from ${seasonName}` : `Add to ${seasonName}`}
          >
            {inSeason(g.setup.id) ? `✓ In ${seasonName}` : `+ Add to ${seasonName}`}
          </button>
        )}
        </div>
      ))}
    </main>
  )
}
