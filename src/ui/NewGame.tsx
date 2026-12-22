import { useState } from 'react'
import { rookie } from '../rules/rookie-v0.3.1'
import { TESTER_GROUPS, type GameSetup, type Side } from '../engine/types'
import type { Difficulty } from '../engine/ai'
import { loadSettings, loadTeams } from '../store'
import { TopBar } from './common'

export function NewGame({ onStart, onBack }: { onStart: (s: GameSetup) => void; onBack: () => void }) {
  const teams = loadTeams()
  const settings = loadSettings()
  const [teamA, setTeamA] = useState(teams[0].id)
  const [teamB, setTeamB] = useState(teams[1]?.id ?? teams[0].id)
  const [coaches, setCoaches] = useState<[string, string]>(['Kids', 'Dad'])
  const [group, setGroup] = useState<string>(TESTER_GROUPS[0])
  const [iCoached, setICoached] = useState(true)
  const [firstGame, setFirstGame] = useState(false)
  const [coinWinner, setCoinWinner] = useState<Side | null>(null)
  const [choice, setChoice] = useState<'receive' | 'kick'>('receive')
  const [flipping, setFlipping] = useState(false)
  // a computer coach for either side (null = a person)
  const [computer, setComputer] = useState<[Difficulty | null, Difficulty | null]>([null, null])
  const [appRollsAll, setAppRollsAll] = useState(false)
  const setComp = (s: Side, d: Difficulty | null) => setComputer(s === 0 ? [d, computer[1]] : [computer[0], d])
  const anyComputer = computer[0] !== null || computer[1] !== null
  const bothComputer = computer[0] !== null && computer[1] !== null

  const ta = teams.find((t) => t.id === teamA)!
  const tb = teams.find((t) => t.id === teamB)!

  const flip = () => {
    setFlipping(true)
    setTimeout(() => {
      setCoinWinner(Math.random() < 0.5 ? 0 : 1)
      setFlipping(false)
    }, 700)
  }

  const start = () => {
    if (coinWinner === null) return
    onStart({
      id: `g-${Date.now()}`,
      createdAt: new Date().toISOString(),
      rulesVersion: rookie.version,
      mode: rookie.mode,
      settings: structuredClone(settings),
      teams: [structuredClone(ta), structuredClone(tb)],
      coaches: [computer[0] ? 'Computer' : coaches[0], computer[1] ? 'Computer' : coaches[1]],
      ...(anyComputer
        ? {
            computer: computer.map((d) => (d ? { difficulty: d, seed: Math.floor(Math.random() * 2 ** 31) } : null)) as GameSetup['computer'],
            appRollsAll: bothComputer || appRollsAll,
            // real hands: each team's deck is shuffled from this seed
            hands: { seed: Math.floor(Math.random() * 2 ** 31), start: 0 },
          }
        : {}),
      testerGroup: group,
      iCoached,
      firstGame,
      coinWinner,
      coinChoice: choice,
    })
  }

  const receiver = coinWinner === null ? null : choice === 'receive' ? [ta, tb][coinWinner] : [ta, tb][1 - coinWinner]

  return (
    <main className="screen">
      <TopBar title="New game" onBack={onBack} />

      <section className="card">
        {([0, 1] as Side[]).map((s) => (
          <div className="row team-row" key={s}>
            <label>
              Team {s === 0 ? 'A' : 'B'}
              <select value={s === 0 ? teamA : teamB} onChange={(e) => (s === 0 ? setTeamA : setTeamB)(e.target.value)}>
                {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <label>
              Coach
              {computer[s] ? <input value="Computer" disabled /> : (
                <input
                  value={coaches[s]}
                  onChange={(e) => setCoaches(s === 0 ? [e.target.value, coaches[1]] : [coaches[0], e.target.value])}
                />
              )}
            </label>
            <div className="seg coachkind">
              <button className={!computer[s] ? 'on' : ''} onClick={() => setComp(s, null)}>Person</button>
              <button className={computer[s] ? 'on' : ''} onClick={() => setComp(s, computer[s] ?? 'normal')}>Computer</button>
            </div>
            {computer[s] && (
              <div className="seg three">
                {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
                  <button key={d} className={computer[s] === d ? 'on' : ''} onClick={() => setComp(s, d)}>
                    {d === 'easy' ? 'Easy' : d === 'normal' ? 'Normal' : 'Hard'}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {anyComputer && !bothComputer && (
          <label className="check">
            <input type="checkbox" checked={appRollsAll} onChange={(e) => setAppRollsAll(e.target.checked)} /> App rolls my die too
            <span className="muted"> (otherwise roll your real die and tap it in; the app always rolls for the computer)</span>
          </label>
        )}
        {bothComputer && <p className="muted">Computer vs computer: sit back and watch. The app rolls every die.</p>}
        {teamA === teamB && <p className="warn">Pick two different teams.</p>}
      </section>

      <section className="card">
        <label>
          Tester group
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            {TESTER_GROUPS.map((g) => <option key={g}>{g}</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={iCoached} onChange={(e) => setICoached(e.target.checked)} /> I coached?</label>
        <label className="check"><input type="checkbox" checked={firstGame} onChange={(e) => setFirstGame(e.target.checked)} /> First game?</label>
        <p className="muted">Matchup bonus +{settings.matchupBonus} · {settings.drivesPerTeam} drives each (change in Settings)</p>
      </section>

      <section className="card">
        <h2>Coin flip</h2>
        <button className="big" onClick={flip} disabled={flipping}>{flipping ? 'Flipping…' : 'Flip the coin'}</button>
        <p className="muted">Or tap who won a real flip:</p>
        <div className="seg">
          {([0, 1] as Side[]).map((s) => (
            <button key={s} className={coinWinner === s ? 'on' : ''} onClick={() => setCoinWinner(s)}>
              {[ta, tb][s].name}
            </button>
          ))}
        </div>
        {coinWinner !== null && (
          <>
            <p className="big-text">{[ta, tb][coinWinner].name} won the toss!</p>
            <div className="seg">
              <button className={choice === 'receive' ? 'on' : ''} onClick={() => setChoice('receive')}>Receive</button>
              <button className={choice === 'kick' ? 'on' : ''} onClick={() => setChoice('kick')}>Kick off</button>
            </div>
            <p className="muted">{receiver?.name} start 1st & 10 at their own {settings.startSpot}.</p>
          </>
        )}
      </section>

      <button className="big primary" disabled={coinWinner === null || teamA === teamB} onClick={start}>
        Kick off!
      </button>
    </main>
  )
}
