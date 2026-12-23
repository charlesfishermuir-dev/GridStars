import { cardEarns } from '../engine/hands'
import { ballSpotLabel, downLabel } from '../engine/game'
import type { GameSetup, GameState } from '../engine/types'
import { signed } from './common'
import { useEffect, useRef, useState } from 'react'
import type { PlayRecord } from '../engine/types'
import { Banner, Die3D, Toast, tc } from './fx'
import { sfx } from './sound'

type Big = { text: string; sub?: string; side: 0 | 1; confetti?: boolean; sound?: 'cheer' | 'ohhh' }

/** The big moments get a full-width banner; everything else gets a small toast. */
function bigMoment(r: PlayRecord): Big | null {
  const big = bigMomentText(r)
  // The play-by-play call goes under the big word; an older record keeps its old line.
  return big && r.call && r.kind !== 'kickoff' ? { ...big, sub: r.call } : big
}

function bigMomentText(r: PlayRecord): Big | null {
  if (r.result === 'onsideGood') return { text: 'ONSIDE KICK!', sub: 'Recovered! Extra drive!', side: r.offense, confetti: true, sound: 'cheer' }
  if (r.touchdown) return { text: 'TOUCHDOWN!', sub: r.bigPlay ? 'BIG PLAY!' : undefined, side: r.points?.team ?? r.offense, confetti: true, sound: 'cheer' }
  if (r.safety) return { text: 'SAFETY!', side: r.defense, sound: 'ohhh' }
  if (r.result === 'interception') return { text: 'INTERCEPTION!', side: r.defense, sound: 'ohhh' }
  if (r.result === 'fumble' || r.stripSack) return { text: 'FUMBLE!', sub: r.stripSack ? 'Strip sack!' : undefined, side: r.defense, sound: 'ohhh' }
  if (r.turnoverOnDowns) return { text: 'STOPPED ON 4TH DOWN!', side: r.defense, sound: 'ohhh' }
  if (r.result === 'sack') return { text: 'SACK!', side: r.defense }
  if (r.result === 'fgGood') return { text: 'FIELD GOAL IS GOOD!', side: r.offense, sound: 'cheer' }
  if (r.result === 'fgMiss') return { text: 'NO GOOD!', sub: 'Field goal missed', side: r.offense, sound: 'ohhh' }
  if (r.bigPlay) return { text: 'BIG PLAY!', sub: 'Doubles!', side: r.offense, sound: 'cheer' }
  return null
}

function toastText(r: PlayRecord): string {
  if (r.call) return r.call
  if (r.kind === 'kickoff') return r.headline
  if (r.kind === 'punt' || r.result === 'punt' || r.result === 'touchback') return r.result === 'touchback' ? 'Punt: touchback' : 'Punt'
  if (r.result === 'incomplete') return 'Incomplete'
  const y = `${signed(r.yards)} yard${Math.abs(r.yards) === 1 ? '' : 's'}`
  return r.firstDown ? `${y}, first down!` : y
}


export function ResultView({ setup, state, onNext, onUndo }: {
  setup: GameSetup; state: GameState; onNext: () => void; onUndo: () => void
}) {
  const r = state.log.at(-1)
  if (!r) return null
  const good = r.touchdown || r.bigPlay || r.firstDown || r.result === 'fgGood'
  const bad = r.turnover || r.result === 'sack' || r.safety || r.turnoverOnDowns
  const tone = good ? 'good' : bad ? 'bad' : ''
  const big = bigMoment(r)
  // Refill and Earn: a coach who earned a draw on this play (paper games too: it reminds them to draw)
  const earns = cardEarns(setup, r)
  const sound = big?.sound
  // Each time this screen opens for a play: one banner or toast, one whistle (even if it redraws).
  const [show, setShow] = useState(true)
  const played = useRef(false)
  useEffect(() => {
    if (played.current) return
    played.current = true
    sfx('whistle')
    if (sound) setTimeout(() => sfx(sound), 350)
  }, [sound])
  return (
    <main className={`screen result ${tone}`}>
      {show && big && (
        <Banner text={big.text} sub={big.sub} color={setup.teams[big.side].color} confetti={big.confetti} onDone={() => setShow(false)} />
      )}
      {show && !big && <Toast color={setup.teams[r.offense].color}>{toastText(r)}</Toast>}
      {earns.map((side) => (
        <Toast key={side} className="toast-card" color={setup.teams[side].color}>+1 card: {setup.teams[side].short}</Toast>
      ))}
      <div className="headline" style={big ? { color: tc(setup.teams[big.side].color) } : undefined}>{r.headline}</div>
      {r.detail && <div className="detail">{r.detail}</div>}

      {r.kind === 'play' && r.offenseParts && r.defenseParts && (
        <section className="card small">
          <div>{setup.teams[r.offense].short} {r.offenseParts.call} <b>{r.offenseParts.total}</b> vs {setup.teams[r.defense].short} {r.defenseParts.call} <b>{r.defenseParts.total}</b> → margin {r.margin! > 0 ? '+' : ''}{r.margin}{r.doubles ? ' · doubles!' : ''}</div>
          {r.offenseCard && <div>{r.offenseCard.name}: {r.offenseCard.note}</div>}
          {r.defenseCard && <div>{r.defenseCard.name}: {r.defenseCard.note}</div>}
        </section>
      )}
      {r.kind === 'kickoff' && r.kickDie !== undefined && (
        <section className="card small onside-roll">
          <Die3D value={r.kickDie} color={setup.teams[r.offense].color} size={56} />
          <div><b>Need a {r.kickNeed}!</b> Rolled {r.kickDie}: {r.result === 'onsideGood' ? 'recovered!' : 'no good.'}</div>
        </section>
      )}
      {r.kind === 'fieldGoal' && (
        <section className="card small">{r.kickDie} + KICK = {r.kickTotal} (needed {r.kickNeed})</section>
      )}

      {r.momentumChanges.filter((m) => !m.reason.startsWith('Paid')).length > 0 && (
        <section className="card small">
          {r.momentumChanges.filter((m) => !m.reason.startsWith('Paid')).map((m, i) => (
            <div key={i}>{setup.teams[m.team].short} {signed(m.amount)} Momentum: {m.reason}{m.wasted ? ` (${m.wasted} wasted, already full)` : ''}</div>
          ))}
        </section>
      )}
      {[...r.reminders, ...state.notices].map((n, i) => <p key={i} className="notice">{n}</p>)}

      {state.phase === 'over' ? (
        <p className="big-text">Game over!</p>
      ) : state.phase === 'shootout' ? (
        <p className="muted">Shootout: {setup.teams[state.possession].short} up next from the {setup.settings.shootoutSpot}.</p>
      ) : (
        <p className="muted">Next: {setup.teams[state.possession].short}, {downLabel(state)} on {ballSpotLabel(setup, state)}</p>
      )}

      <button className="huge primary" onClick={onNext}>{state.phase === 'over' ? 'Final score' : 'Next'}</button>
      <button className="big" onClick={onUndo}>↶ Oops, undo that play</button>
    </main>
  )
}
