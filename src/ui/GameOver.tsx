import { useEffect, useState } from 'react'
import { Portrait } from './Portrait'
import {
  EXPORT_COLUMNS, exportCsv, exportRow, playByPlayCsv, summarize, toTsvLine,
} from '../engine/playtest'
import { playerStats } from '../engine/stats'
import type { GameOverInfo, GameState, SavedGame, Side, YesNo } from '../engine/types'
import { TopBar, download } from './common'
import { Confetti, tc, teamVars } from './fx'
import { sfx } from './sound'

const cheered = new Set<string>()

interface Props {
  game: SavedGame
  state: GameState
  past?: boolean
  onInfo: (info: GameOverInfo) => void
  onStats: () => void
  onUndo?: () => void
  onDone: () => void
}

export function GameOver({ game, state, past, onInfo, onStats, onUndo, onDone }: Props) {
  const { setup, info } = game
  const [a, b] = setup.teams
  const sum = summarize(game, state)
  const row = exportRow(game, state)
  const [copied, setCopied] = useState<string | null>(null)
  const winner = state.winner === null ? null : setup.teams[state.winner]

  const players = playerStats(setup, state)
  const yards = (p: (typeof players)[0]) => p.rushYds + p.recYds
  const topRunner = [...players].sort((x, y) => yards(y) - yards(x))[0]
  const topPasser = [...players].sort((x, y) => y.passYds - x.passYds)[0]
  const defScore = (p: (typeof players)[0]) => p.sacks * 1 + p.ints * 2 + p.fumblesForced * 2
  const topDefender = [...players].sort((x, y) => defScore(y) - defScore(x))[0]

  // Highlights for the winner screen: longest play, most yards, turnovers.
  const longest = state.log
    .filter((r) => r.kind === 'play' && r.yards > 0 && !r.turnover && (r.result === 'gain'))
    .sort((x, y) => y.yards - x.yards)[0]
  const longestPlayer = longest?.offenseParts
    ? setup.teams[longest.offense].players.find((p) => p.id === longest.offenseParts!.pick.id)
    : undefined
  useEffect(() => {
    if (past || cheered.has(setup.id)) return
    cheered.add(setup.id)
    if (winner) sfx('cheer')
  }, [past, setup.id, winner])

  const set = <K extends keyof GameOverInfo>(k: K, v: GameOverInfo[K]) => onInfo({ ...info, [k]: v })
  const fileBase = `gridstars-${row[0]}-${a.short}-v-${b.short}`.replace(/\s+/g, '')

  const copy = async () => {
    const ok = await copyText(toTsvLine(row))
    setCopied(ok ? 'Copied! Paste it into the first empty row of your Playtest Log.' : 'Could not copy. Use Download CSV instead.')
  }

  return (
    <main className="screen over">
      <TopBar title={past ? 'Past game' : 'Game over'} onBack={past ? onDone : undefined} />

      <section className="card final hero" style={teamVars(winner?.color ?? '#eef0e8')}>
        {!past && winner && <Confetti color={winner.color} />}
        <div className="hero-kicker">FINAL{state.endReason === 'shootout' ? ' · SHOOTOUT' : ''}</div>
        <div className="hero-team">{winner ? winner.name : 'TIE GAME'}</div>
        {winner && <div className="hero-wins">WIN!</div>}
        <div className="finalscore hero-score">
          <span style={{ color: tc(a.color) }}><small>{a.short}</small>{state.score[0]}</span>
          <span className="dash">–</span>
          <span style={{ color: tc(b.color) }}><small>{b.short}</small>{state.score[1]}</span>
        </div>
        <p className="big-text">
          {winner ? `${winner.name} win${state.endReason === 'shootout' ? ' the shootout' : ''}!` : 'Tie'}
          {state.endReason === 'early' && ' (no need for the last drive)'}
        </p>
        <div className="highlights">
          <div className="hl">
            <div className="hl-label">Longest play</div>
            {longestPlayer && <Portrait name={longestPlayer.name} slot={longestPlayer.slot} size={40} color={setup.teams[longest!.offense].color} />}
            <div className="hl-num">{longest ? `${longest.yards} yds` : '—'}</div>
            <div className="hl-who">{longest ? `${longest.offenseParts?.pick.name ?? ''} (${setup.teams[longest.offense].short})` : 'no gains'}</div>
          </div>
          <div className="hl">
            <div className="hl-label">Most yards</div>
            {topRunner && yards(topRunner) > 0 && <Portrait name={topRunner.name} slot={topRunner.slot} size={40} color={setup.teams[topRunner.team].color} />}
            <div className="hl-num">{topRunner && yards(topRunner) > 0 ? `${yards(topRunner)} yds` : '—'}</div>
            <div className="hl-who">{topRunner && yards(topRunner) > 0 ? `${topRunner.name} (${setup.teams[topRunner.team].short})` : 'no one yet'}</div>
          </div>
          <div className="hl">
            <div className="hl-label">Turnovers</div>
            <div className="hl-num">{sum.turnovers[0] + sum.turnovers[1]}</div>
            <div className="hl-who">{a.short} {sum.turnovers[0]} · {b.short} {sum.turnovers[1]}</div>
          </div>
        </div>
        {longest?.call && <p className="hl-call">{longest.call}</p>}
        <p className="muted">{new Date(setup.createdAt).toLocaleString()} · {sum.lengthMin} min</p>
      </section>

      <section className="card">
        <h2>Stars of the game</h2>
        {yards(topRunner) > 0 && <p className="star-line"><Portrait name={topRunner.name} slot={topRunner.slot} size={36} color={setup.teams[topRunner.team].color} />{topRunner.name} ({setup.teams[topRunner.team].short}): {yards(topRunner)} yards</p>}
        {topPasser.passYds > 0 && <p className="star-line"><Portrait name={topPasser.name} slot={topPasser.slot} size={36} color={setup.teams[topPasser.team].color} />{topPasser.name} ({setup.teams[topPasser.team].short}): {topPasser.passYds} passing yards</p>}
        {defScore(topDefender) > 0 && (
          <p className="star-line"><Portrait name={topDefender.name} slot={topDefender.slot} size={36} color={setup.teams[topDefender.team].color} />{topDefender.name} ({setup.teams[topDefender.team].short}): {[
            topDefender.sacks && `${topDefender.sacks} sack${topDefender.sacks > 1 ? 's' : ''}`,
            topDefender.ints && `${topDefender.ints} INT`,
            topDefender.fumblesForced && `${topDefender.fumblesForced} forced fumble`,
          ].filter(Boolean).join(', ')}</p>
        )}
        <p>BIG PLAYs: {a.short} {sum.bigPlays[0]}, {b.short} {sum.bigPlays[1]}</p>
        <button className="big" onClick={onStats}>All stats</button>
      </section>

      <section className="card">
        <h2>Play by play</h2>
        <ol className="pbp">
          {state.log.map((r) => (
            <li key={r.index} style={{ borderLeftColor: tc(setup.teams[r.offense].color) }}>
              <span className="pbp-team">{setup.teams[r.offense].short}</span> {r.call ?? r.headline}
              {r.points && <b className="pbp-score"> {r.scoreAfter[0]}–{r.scoreAfter[1]}</b>}
            </li>
          ))}
        </ol>
      </section>

      <PlaytestCard game={game} state={state} />

      <section className="card">
        <h2>For the Playtest Log</h2>
        <label>Venue <input value={info.venue} onChange={(e) => set('venue', e.target.value)} /></label>
        <label>Teach (min) <input inputMode="numeric" value={info.teachMin} onChange={(e) => set('teachMin', e.target.value)} placeholder="optional" /></label>
        <YesNoRow label="Kid plays again?" value={info.kidAgain} onPick={(v) => set('kidAgain', v)} />
        <YesNoRow label="Parent plays again?" value={info.parentAgain} onPick={(v) => set('parentAgain', v)} />
        <label>Emails <input inputMode="numeric" value={info.emails} onChange={(e) => set('emails', e.target.value)} placeholder="0" /></label>
        <label>Notes <textarea rows={3} value={info.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Anything you noticed" /></label>
        <details>
          <summary>Preview the row</summary>
          <table className="stats preview">
            <tbody>{EXPORT_COLUMNS.map((c, i) => <tr key={c}><td>{c}</td><td>{row[i]}</td></tr>)}</tbody>
          </table>
        </details>
        <button className="big primary" onClick={copy}>Copy row</button>
        {copied && <p className="feedback">{copied}</p>}
        <button className="big" onClick={() => download(`${fileBase}-row.csv`, exportCsv(game, state))}>Download CSV</button>
        <button className="big" onClick={() => download(`${fileBase}-plays.csv`, playByPlayCsv(setup, state))}>Full play-by-play CSV</button>
      </section>

      {onUndo && <button className="big" onClick={onUndo}>↶ Undo last play (back to the game)</button>}
      <button className="huge primary" onClick={onDone}>{past ? 'Back to History' : 'Done'}</button>
    </main>
  )
}

function YesNoRow({ label, value, onPick }: { label: string; value: YesNo; onPick: (v: YesNo) => void }) {
  return (
    <div className="yesno">
      <span>{label}</span>
      <div className="seg three">
        {(['Yes', 'No', 'n/a'] as YesNo[]).map((v) => (
          <button key={v} className={value === v ? 'on' : ''} onClick={() => onPick(v)}>{v}</button>
        ))}
      </div>
    </div>
  )
}

export function PlaytestCard({ game, state }: { game: SavedGame; state: GameState }) {
  const { setup } = game
  const sum = summarize(game, state)
  const names = setup.teams.map((t) => t.short)
  const both = (f: (s: Side) => string | number) => `${names[0]} ${f(0)} · ${names[1]} ${f(1)}`
  const mix = (s: Side, calls: string[]) => calls.map((c) => `${c} ${sum.callMix[s][c]}%`).join(', ')
  return (
    <section className="card playtest">
      <h2>Playtest numbers</h2>
      <table className="stats">
        <tbody>
          <tr><td>Length</td><td>{sum.lengthMin} active min · per drive {sum.minutesPerDrive.join(', ')}</td></tr>
          <tr><td>Plays per drive</td><td>avg {sum.avgPlaysPerDrive} · {sum.playsPerDrive.map((d) => `${names[d.team]}${d.number}: ${d.plays}`).join(', ')}</td></tr>
          {([0, 1] as Side[]).map((s) => (
            <tr key={s}><td>{names[s]} calls</td><td>O: {mix(s, ['RUN', 'SHORT', 'DEEP'])}<br />D: {mix(s, ['RUN STOP', 'BLITZ', 'COVER'])}</td></tr>
          ))}
          <tr><td>Matchup</td><td>Defense guessed right {sum.defenseGuessedPct}% · offense won {sum.offenseWonMatchupPct}% · even {sum.evenPct}% ({sum.scrimmagePlays} plays)</td></tr>
          <tr><td>Cards</td><td>{both((s) => `${sum.cardsCommitted[s]} played, ${sum.cardsWorked[s]} worked`)}<br />
            {sum.cards.map((c) => `${names[c.team]} ${c.name} ${c.worked}✓${c.decoy ? ` ${c.decoy} decoy` : ''}`).join(' · ') || 'none'}</td></tr>
          <tr><td>Dead hands</td><td>{both((s) => sum.deadHands[s])}</td></tr>
          <tr><td>Momentum</td><td>wasted at cap: {both((s) => sum.wasted[s])}<br />spent: {both((s) => sum.spent[s])}</td></tr>
          <tr><td>Turnovers</td><td>{both((s) => sum.turnovers[s])}</td></tr>
          <tr><td>BIG PLAYs</td><td>{both((s) => sum.bigPlays[s])}</td></tr>
          <tr><td>4th downs</td><td>{both((s) => `${sum.fourthDowns[s].made}/${sum.fourthDowns[s].tries} made`)}<br />
            punts {both((s) => sum.punts[s])}<br />FGs {both((s) => `${sum.fieldGoals[s].made}/${sum.fieldGoals[s].tries}`)}</td></tr>
          {sum.shootoutRounds > 0 && <tr><td>Shootout</td><td>{sum.shootoutRounds} round(s)</td></tr>}
          <tr><td>Settings</td><td>{sum.settingsUsed}</td></tr>
        </tbody>
      </table>
    </section>
  )
}

/** Clipboard API needs https; fall back to the old copy trick on plain http (home wifi dev server). */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  ta.setSelectionRange(0, text.length)
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  document.body.removeChild(ta)
  return ok
}

