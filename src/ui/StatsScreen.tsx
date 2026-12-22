import { tc } from './fx'
import { playerStats, teamStats, type PlayerLine } from '../engine/stats'
import type { GameSetup, GameState, Side } from '../engine/types'
import { TopBar } from './common'

export function StatsScreen({ setup, state, onBack }: { setup: GameSetup; state: GameState; onBack: () => void }) {
  return (
    <main className="screen">
      <TopBar title="Stats" onBack={onBack} />
      <StatsTables setup={setup} state={state} />
    </main>
  )
}

export function StatsTables({ setup, state }: { setup: GameSetup; state: GameState }) {
  const players = playerStats(setup, state)
  const teams = teamStats(state)
  return (
    <>
      <section className="card">
        <h2>Team</h2>
        <table className="stats">
          <thead>
            <tr><th /><th>{setup.teams[0].short}</th><th>{setup.teams[1].short}</th></tr>
          </thead>
          <tbody>
            <tr><td>Points</td><td>{teams[0].points}</td><td>{teams[1].points}</td></tr>
            <tr><td>Total yards</td><td>{teams[0].totalYards}</td><td>{teams[1].totalYards}</td></tr>
            <tr><td>Rushing yards</td><td>{teams[0].rushYds}</td><td>{teams[1].rushYds}</td></tr>
            <tr><td>Passing yards</td><td>{teams[0].passYds}</td><td>{teams[1].passYds}</td></tr>
            <tr><td>First downs</td><td>{teams[0].firstDowns}</td><td>{teams[1].firstDowns}</td></tr>
            <tr><td>Turnovers</td><td>{teams[0].turnovers}</td><td>{teams[1].turnovers}</td></tr>
            <tr><td>Plays</td><td>{teams[0].plays}</td><td>{teams[1].plays}</td></tr>
            <tr><td>Plays per drive</td><td>{teams[0].playsPerDrive.join(', ') || '—'}</td><td>{teams[1].playsPerDrive.join(', ') || '—'}</td></tr>
          </tbody>
        </table>
      </section>
      {([0, 1] as Side[]).map((s) => (
        <PlayerTable key={s} title={setup.teams[s].name} color={setup.teams[s].color} lines={players.filter((p) => p.team === s)} />
      ))}
    </>
  )
}

function PlayerTable({ title, color, lines }: { title: string; color: string; lines: PlayerLine[] }) {
  const off = lines.filter((l) => l.rushAtt || l.targets || l.passYds)
  const def = lines.filter((l) => l.sacks || l.ints || l.fumblesForced)
  const used = lines.filter((l) => l.used).sort((a, b) => b.used - a.used)
  return (
    <section className="card">
      <h2 style={{ color: tc(color) }}>{title}</h2>
      {off.length > 0 && (
        <table className="stats">
          <thead><tr><th>Offense</th><th>Rush</th><th>Yds</th><th>Tgt</th><th>Rec</th><th>Yds</th><th>Pass</th></tr></thead>
          <tbody>
            {off.map((l) => (
              <tr key={l.id}><td>{l.name}</td><td>{l.rushAtt}</td><td>{l.rushYds}</td><td>{l.targets}</td><td>{l.catches}</td><td>{l.recYds}</td><td>{l.passYds || ''}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {def.length > 0 && (
        <table className="stats">
          <thead><tr><th>Defense</th><th>Sacks</th><th>INT</th><th>FF</th></tr></thead>
          <tbody>
            {def.map((l) => <tr key={l.id}><td>{l.name}</td><td>{l.sacks}</td><td>{l.ints}</td><td>{l.fumblesForced}</td></tr>)}
          </tbody>
        </table>
      )}
      <p className="muted">Times on the play: {used.map((l) => `${l.name} ${l.used}`).join(' · ') || 'none yet'}</p>
    </section>
  )
}
