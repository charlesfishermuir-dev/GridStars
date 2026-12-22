import { plainText, tc } from './fx'
import { useMemo, useState } from 'react'
import {
  avg, leaders, pctOf, seasonCsv, seasonGames, seasonStats,
  type PlayerSeason, type SeasonRecord, type Seasons, type TeamSeason,
} from '../engine/season'
import type { SavedGame } from '../engine/types'
import { TopBar, download } from './common'

export function SeasonScreen({ seasons, history, onNewSeason, onBack }: {
  seasons: Seasons; history: SavedGame[]; onNewSeason: () => void; onBack: () => void
}) {
  const [viewing, setViewing] = useState<string | null>(null)
  const season: SeasonRecord = seasons.past.find((s) => s.id === viewing) ?? seasons.current
  const isCurrent = season.id === seasons.current.id
  const games = useMemo(() => seasonGames(season, history), [season, history])
  const st = useMemo(() => seasonStats(games), [games])

  return (
    <main className="screen">
      <TopBar title={isCurrent ? season.name : `${season.name} (past)`} onBack={viewing ? () => setViewing(null) : onBack} />
      <p className="muted center">
        {st.games} game{st.games === 1 ? '' : 's'} · started {new Date(season.startedAt).toLocaleDateString()}
        {season.endedAt ? ` · ended ${new Date(season.endedAt).toLocaleDateString()}` : ''}
      </p>
      {isCurrent && <p className="muted center">New games join automatically. Add or remove games in History.</p>}

      {st.games === 0 ? (
        <section className="card"><p>No games in this season yet. Finish a game and it shows up here.</p></section>
      ) : (
        <>
          <Standings teams={st.teams} />
          <section className="card">
            <h2>Awards</h2>
            {st.awards.map((a) => (
              <div key={a.title} className="award">
                <b>{plainText(a.title)}</b>
                <span className="award-winner">{a.winner}</span>
                {a.why && <span className="muted">{a.why}</span>}
              </div>
            ))}
          </section>
          <TeamTable teams={st.teams} />
          <Leaders ps={st.players} />
        </>
      )}

      <section className="card">
        <button className="big" disabled={!st.games} onClick={() => download(`gridstars-${season.name.replace(/\s+/g, '')}.csv`, seasonCsv(season.name, st))}>
          Export season (CSV)
        </button>
        {isCurrent && (
          <button className="ghost danger" onClick={() => {
            if (window.confirm(`Start a new season? ${season.name} is saved and stays viewable under Past seasons.`)) onNewSeason()
          }}>Start a new season</button>
        )}
      </section>

      {isCurrent && seasons.past.length > 0 && (
        <section className="card">
          <h2>Past seasons</h2>
          {seasons.past.map((s) => (
            <button key={s.id} className="historyrow" onClick={() => setViewing(s.id)}>
              <b>{s.name}</b>
              <span className="muted">{seasonGames(s, history).length} games · {new Date(s.startedAt).toLocaleDateString()}–{s.endedAt ? new Date(s.endedAt).toLocaleDateString() : ''}</span>
            </button>
          ))}
        </section>
      )}
    </main>
  )
}

function Standings({ teams }: { teams: TeamSeason[] }) {
  return (
    <section className="card">
      <h2>Standings</h2>
      <table className="stats">
        <thead><tr><th>Team</th><th>W–L{teams.some((t) => t.t) ? '–T' : ''}</th><th>PF</th><th>PA</th></tr></thead>
        <tbody>
          {teams.map((t) => (
            <tr key={t.id}>
              <td><span className="dot" style={{ background: t.color }} /> {t.name}</td>
              <td>{t.w}–{t.l}{teams.some((x) => x.t) ? `–${t.t}` : ''}</td>
              <td>{t.pf}</td>
              <td>{t.pa}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function TeamTable({ teams }: { teams: TeamSeason[] }) {
  const mix = (t: TeamSeason, side: 'offenseMix' | 'defenseMix', c: string) => `${t[side][c]} (${pctOf(t[side][c], t[side])}%)`
  const rows: [string, (t: TeamSeason) => string | number][] = [
    ['Plays', (t) => t.plays],
    ['Yards', (t) => t.yards],
    ['Yards per play', (t) => t.ypp],
    ['Touchdowns', (t) => t.tds],
    ['Field goals', (t) => `${t.fgMade}/${t.fgTries}`],
    ['BIG PLAYs', (t) => t.bigPlays],
    ['Punts', (t) => t.punts],
    ['Turnovers lost', (t) => t.turnovers],
    ['Takeaways', (t) => t.takeaways],
    ['Sacks (by D)', (t) => t.sacks],
    ['4th-down stops', (t) => t.fourthDownStops],
    ['Offense RUN', (t) => mix(t, 'offenseMix', 'RUN')],
    ['Offense SHORT', (t) => mix(t, 'offenseMix', 'SHORT')],
    ['Offense DEEP', (t) => mix(t, 'offenseMix', 'DEEP')],
    ['Defense RUN STOP', (t) => mix(t, 'defenseMix', 'RUN STOP')],
    ['Defense BLITZ', (t) => mix(t, 'defenseMix', 'BLITZ')],
    ['Defense COVER', (t) => mix(t, 'defenseMix', 'COVER')],
    ['Cards played', (t) => `${t.cardsPlayed} (${t.cardsWorked} worked)`],
    ['Dead hands', (t) => t.deadHands],
  ]
  return (
    <section className="card">
      <h2>Team stats</h2>
      <table className="stats">
        <thead><tr><th />{teams.map((t) => <th key={t.id} style={{ color: tc(t.color) }}>{t.short}</th>)}</tr></thead>
        <tbody>
          {rows.map(([label, f]) => (
            <tr key={label}><td>{label}</td>{teams.map((t) => <td key={t.id}>{f(t)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Leaders({ ps }: { ps: PlayerSeason[] }) {
  const table = (title: string, head: string[], list: PlayerSeason[], row: (p: PlayerSeason) => (string | number)[]) => (
    <section className="card">
      <h2>{title}</h2>
      {list.length === 0 ? <p className="muted">Nobody yet.</p> : (
        <table className="stats">
          <thead><tr><th>Player</th>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.key}><td>{p.name} <span className="muted">{p.team}</span></td>{row(p).map((v, i) => <td key={i}>{v}</td>)}</tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
  return (
    <>
      {table('Passing', ['C/A', 'Yds', 'TD', 'INT', 'Sk'], leaders(ps, 'passing'), (p) => [`${p.comp}/${p.att}`, p.passYds, p.passTd, p.int, p.sacked])}
      {table('Receiving', ['Rec', 'Yds', 'Avg', 'TD'], leaders(ps, 'receiving'), (p) => [p.catches, p.recYds, avg(p.recYds, p.catches), p.recTd])}
      {table('Rushing', ['Car', 'Yds', 'Avg', 'TD'], leaders(ps, 'rushing'), (p) => [p.carries, p.rushYds, avg(p.rushYds, p.carries), p.rushTd])}
      {table('Defense', ['Sacks', 'INT', 'FF'], leaders(ps, 'defense'), (p) => [p.sacks, p.ints, p.ff])}
    </>
  )
}
