import { useState } from 'react'
import { labCompareCsv, labCsv, runLabAsync, type LabResult } from '../engine/lab'
import { loadSettings, loadTeams } from '../store'
import { TopBar, download } from './common'

const OFF = ['RUN', 'SHORT', 'DEEP'] as const
const DEF = ['RUN STOP', 'BLITZ', 'COVER'] as const

/**
 * The Lab: many computer-vs-computer games (both coaches Normal) with the current Settings,
 * for testing rule changes before playing them. Nothing is saved; the results stay on this screen.
 */
export function LabScreen({ onBack }: { onBack: () => void }) {
  const teams = loadTeams()
  const settings = loadSettings()
  const [teamA, setTeamA] = useState(teams[0].id)
  const [teamB, setTeamB] = useState(teams[1]?.id ?? teams[0].id)
  const [games, setGames] = useState(200)
  const [seed, setSeed] = useState(1)
  const [done, setDone] = useState<number | null>(null)
  const [result, setResult] = useState<LabResult | null>(null)
  // Onside kicks: on, off, or both (same seed) to compare win rates
  const [onside, setOnside] = useState<'on' | 'off' | 'compare'>(settings.onsideKick ? 'on' : 'off')
  const [without, setWithout] = useState<LabResult | null>(null)
  const running = done !== null && result === null

  const ta = teams.find((t) => t.id === teamA)!
  const tb = teams.find((t) => t.id === teamB)!
  const n = Math.max(1, Math.min(1000, Math.round(games) || 1))

  const total = onside === 'compare' ? n * 2 : n
  const run = async () => {
    setResult(null)
    setWithout(null)
    setDone(0)
    const r = await runLabAsync({ teams: [ta, tb], settings: { ...settings, onsideKick: onside !== 'off' }, games: n, seed }, setDone)
    if (onside === 'compare') {
      const off = await runLabAsync({ teams: [ta, tb], settings: { ...settings, onsideKick: false }, games: n, seed }, (d) => setDone(n + d))
      setWithout(off)
    }
    setResult(r)
  }

  return (
    <main className="screen">
      <TopBar title="Lab" onBack={running ? undefined : onBack} />

      <section className="card">
        <p className="muted">
          Computer vs computer, both on Normal, with your current Settings: matchup bonus +{settings.matchupBonus},
          {' '}{settings.drivesPerTeam} drives each, Momentum cap {settings.momentumCap}, +{settings.momentumPerDrive} per drive,
          {' '}{settings.handRule === 'refill' ? 'Refill and Earn cards' : 'draw 1 card per drive'}.
          Same seed = same results.
        </p>
        <div className="row">
          <label>Team A
            <select value={teamA} disabled={running} onChange={(e) => setTeamA(e.target.value)}>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label>Team B
            <select value={teamB} disabled={running} onChange={(e) => setTeamB(e.target.value)}>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        </div>
        <div className="row">
          <label>Games (up to 1,000)
            <input type="number" inputMode="numeric" min={1} max={1000} value={games} disabled={running}
              onChange={(e) => setGames(Number(e.target.value))} />
          </label>
          <label>Seed
            <input type="number" inputMode="numeric" value={seed} disabled={running}
              onChange={(e) => setSeed(Math.floor(Number(e.target.value)) || 0)} />
          </label>
        </div>
        <label>Onside kicks
          <select value={onside} disabled={running} onChange={(e) => setOnside(e.target.value as 'on' | 'off' | 'compare')}>
            <option value="on">On</option>
            <option value="off">Off</option>
            <option value="compare">Compare: on vs off (same seed)</option>
          </select>
        </label>
        {teamA === teamB && <p className="warn">Pick two different teams.</p>}
        <button className="big primary" disabled={running || teamA === teamB} onClick={run}>
          {running ? `Running… ${done} of ${total}` : `Run ${total} game${total === 1 ? '' : 's'}`}
        </button>
        {running && <div className="progressbar"><span style={{ width: `${((done ?? 0) / total) * 100}%` }} /></div>}
      </section>

      {result && without && (
        <section className="card">
          <h2>Onside kicks: on vs off</h2>
          <p className="muted">Same teams, same seed, {result.games} games each.</p>
          <table className="lab-table">
            <thead><tr><th /><th>On</th><th>Off</th></tr></thead>
            <tbody>
              <tr><td>{result.teams[0]} win %</td><td>{result.winPct[0]}%</td><td>{without.winPct[0]}%</td></tr>
              <tr><td>{result.teams[1]} win %</td><td>{result.winPct[1]}%</td><td>{without.winPct[1]}%</td></tr>
              <tr><td>Average score</td><td>{result.avgScore[0]}–{result.avgScore[1]}</td><td>{without.avgScore[0]}–{without.avgScore[1]}</td></tr>
              <tr><td>Ties</td><td>{result.ties}</td><td>{without.ties}</td></tr>
              <tr><td>Onside kicks tried</td><td>{result.onsideTries[0] + result.onsideTries[1]}</td><td>—</td></tr>
              <tr><td>Recovered</td><td>{result.onsideRecovered[0] + result.onsideRecovered[1]}</td><td>—</td></tr>
              <tr><td>Won after recovering one</td><td>{result.onsideComebacks}</td><td>—</td></tr>
            </tbody>
          </table>
          <button className="big" onClick={() => download(`gridstars-lab-onside-${result.teams.join('-vs-').replace(/\s+/g, '')}-${result.games}-seed${result.seed}.csv`, labCompareCsv(result, without))}>
            Export comparison CSV
          </button>
        </section>
      )}

      {result && (
        <>
          <section className="card">
            <h2>{result.games} games · seed {result.seed}{without ? ' · onside on' : ''}</h2>
            <table className="lab-table">
              <thead><tr><th /><th>{result.teams[0]}</th><th>{result.teams[1]}</th></tr></thead>
              <tbody>
                <tr><td>Win %</td><td>{result.winPct[0]}%</td><td>{result.winPct[1]}%</td></tr>
                <tr><td>Wins</td><td>{result.wins[0]}</td><td>{result.wins[1]}</td></tr>
                <tr><td>Average score</td><td>{result.avgScore[0]}</td><td>{result.avgScore[1]}</td></tr>
                <tr><td>Cards played / game</td><td>{result.cardsPerGame[0]}</td><td>{result.cardsPerGame[1]}</td></tr>
                {result.onsideKick && <tr><td>Onside kicks (recovered / tried)</td><td>{result.onsideRecovered[0]} / {result.onsideTries[0]}</td><td>{result.onsideRecovered[1]} / {result.onsideTries[1]}</td></tr>}
              </tbody>
            </table>
          </section>
          <section className="card">
            <table className="lab-table">
              <tbody>
                <tr><td>Ties</td><td>{result.ties}</td></tr>
                <tr><td>Games decided in a shootout</td><td>{result.shootoutPct}%</td></tr>
                <tr><td>Plays per drive</td><td>{result.avgPlaysPerDrive}</td></tr>
                <tr><td>Plays per game</td><td>{result.avgPlaysPerGame}</td></tr>
                <tr><td>Snaps with a dead hand</td><td>{result.deadHandPct}%</td></tr>
              </tbody>
            </table>
            <p className="muted">Dead hand: the coach plays no card because none in hand fits the call (out of every coach-snap, 2 per play).</p>
          </section>
          <section className="card">
            <table className="lab-table">
              <thead><tr><th>Offense call</th><th>Mix</th><th>Yards / play</th></tr></thead>
              <tbody>
                {OFF.map((c) => <tr key={c}><td>{c}</td><td>{result.offenseMix[c]}%</td><td>{result.yardsPerPlay[c]}</td></tr>)}
              </tbody>
            </table>
            <table className="lab-table">
              <thead><tr><th>Defense call</th><th>Mix</th></tr></thead>
              <tbody>
                {DEF.map((c) => <tr key={c}><td>{c}</td><td>{result.defenseMix[c]}%</td></tr>)}
              </tbody>
            </table>
          </section>
          <button className="big" onClick={() => download(`gridstars-lab-${result.teams.join('-vs-').replace(/\s+/g, '')}-${result.games}-seed${result.seed}.csv`, labCsv(result, { ...settings, onsideKick: result.onsideKick }))}>
            Export CSV
          </button>
        </>
      )}
    </main>
  )
}
