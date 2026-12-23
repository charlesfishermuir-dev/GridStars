import { useState } from 'react'
import type { Screen } from '../App'
import { applyAction, ballSpotLabel, downLabel, fieldGoalInfo, puntLanding } from '../engine/game'
import { ONSIDE } from '../rules/rookie-v0.3.1'
import { autoAction, decideFourthDown, decisionRng, rollDie } from '../engine/ai'
import { canRedraw as redrawAllowed, handCards, personSide, usesHands } from '../engine/hands'
import { activeMs } from '../engine/playtest'
import type { Action, GameState, SavedGame, Side } from '../engine/types'
import { DiePad, FieldBar, MomentumDots, fmtClock, useTick } from './common'
import { tc, teamVars } from './fx'
import { SpeakerIcon } from './icons'
import { CardZoom, PlayCard } from './PlayCard'
import type { Card } from '../rules/types'

interface Props {
  game: SavedGame
  state: GameState
  /** sound effects on? (the mute button on the scoreboard) */
  sound: boolean
  onSound: () => void
  onPlay: () => void
  onKick: (a: Action) => void
  /** add many actions at once (computer vs computer: "Sim to the end") */
  onSim: (a: Action[]) => void
  /** the person's one redraw before the first snap (vs the computer) */
  onRedraw: (side: Side) => void
  onUndo: () => void
  onPause: () => void
  onAbandon: () => void
  go: (s: Screen) => void
}

export function Scoreboard({ game, state, sound, onSound, onPlay, onKick, onSim, onRedraw, onUndo, onPause, onAbandon, go }: Props) {
  useTick()
  const { setup } = game
  const st = setup.settings
  const [fgOpen, setFgOpen] = useState(false)
  const [fgDie, setFgDie] = useState<number | null>(null)
  const [menu, setMenu] = useState(false)
  const paused = game.timer.pausedAt !== null
  const off = state.possession
  const last = state.log.at(-1)
  const fourth = state.phase === 'regular' && state.down === 4 && !state.onside
  const fg = fieldGoalInfo(st, state.ballOn)
  const punt = puntLanding(st, state.ballOn)
  const drive = state.drives.at(-1)
  const comp = setup.computer ?? [null, null]
  const bothComputer = !!comp[0] && !!comp[1]
  // The computer's 4th-down choice (made from the game so far; same game + same moment = same choice).
  const compFourth = fourth && comp[off] && !bothComputer ? decideFourthDown(setup, state) : null
  const compFgDie = compFourth === 'fieldGoal' ? rollDie(decisionRng(setup, state, off, 7)) : null
  // After a touchdown by a team still behind: its onside choice. The computer's is made from the game so far.
  const onsideTeam = state.onside?.team ?? null
  const compOnside = onsideTeam !== null && comp[onsideTeam] && !bothComputer ? autoAction(setup, state) : null
  const [onsideOpen, setOnsideOpen] = useState(false)
  const [onsideDie, setOnsideDie] = useState<number | null>(null)

  const simToEnd = () => {
    const actions: Action[] = []
    let st = state
    for (let i = 0; i < 2000 && st.phase !== 'over'; i++) {
      const a = autoAction(setup, st)
      actions.push(a)
      st = applyAction(setup, st, a)
    }
    onSim(actions)
  }

  const teamBox = (s: Side) => {
    const t = setup.teams[s]
    const used = state.drivesStarted[s]
    const ball = off === s && state.phase !== 'over'
    return (
      <div className={`teambox tv-team side${s} ${ball ? 'has-ball' : ''}`} style={teamVars(t.color)}>
        <div className="teamname">{t.name}</div>
        {ball && <span className="poss" aria-label="Has the ball"><span className="ball-shape" /></span>}
        <div className="coach">{setup.coaches[s]}</div>
        <div className="score">{state.score[s]}</div>
        <div className="drives">
          {Array.from({ length: st.drivesPerTeam }, (_, i) => (
            <span key={i} className={`drive-pip ${i < used ? 'used' : ''} ${i === used - 1 && off === s && state.phase === 'regular' ? 'now' : ''}`} />
          ))}
        </div>
        <div className="mom">
          <MomentumDots value={state.momentum[s]} cap={st.momentumCap} color={t.color} />
        </div>
      </div>
    )
  }

  return (
    <main className={`screen board ${paused ? 'is-paused' : ''}`}>
      <header className="topbar">
        <button className="ghost" onClick={() => setMenu(!menu)}>☰</button>
        <h1 className="clock">{fmtClock(activeMs(game.timer))}{paused ? ' paused' : ''}</h1>
        <button className="ghost" onClick={onPause}>{paused ? 'Resume' : 'Pause'}</button>
      </header>

      {menu && (
        <nav className="menu card">
          <button onClick={() => go({ name: 'stats' })}>Stats</button>
          <button onClick={() => go({ name: 'settings' })}>Settings</button>
          <button onClick={() => go({ name: 'home' })}>Home</button>
          <button className="danger" onClick={() => confirmAbandon(onAbandon)}>Quit this game</button>
        </nav>
      )}

      {paused && <div className="paused-banner" onClick={onPause}>Paused: tap to resume</div>}

      <section className="tvbar">
        <div className="scores">
          {teamBox(0)}
          <div className="tv-mid">
            {state.phase === 'over' ? <b>FINAL</b> : state.phase === 'shootout' ? <b>SHOOT<br />OUT</b> : state.onside ? <b>KICK<br />OFF</b> : drive?.extra ? (
              <>
                <small>DRIVE</small>
                <b>EXTRA</b>
              </>
            ) : drive ? (
              <>
                <small>DRIVE</small>
                <b>{drive.number}<span>/{st.drivesPerTeam}</span></b>
              </>
            ) : <b>KICK<br />OFF</b>}
          </div>
          {teamBox(1)}
        </div>
        {state.phase !== 'shootout' && (
          <div className="situation">
            {state.onside ? (
              <div className="down">Kickoff after the touchdown</div>
            ) : (
              <>
                <div className="down">{downLabel(state)}</div>
                <div className="spot">Ball on {ballSpotLabel(setup, state)}</div>
                {drive && <div className="tv-play">PLAY {drive.plays + 1}</div>}
              </>
            )}
            <button className="mute" onClick={onSound} aria-label={sound ? 'Sound on: tap to mute' : 'Sound off: tap to turn on'}><SpeakerIcon on={sound} /></button>
          </div>
        )}
      </section>

      {state.phase === 'shootout' && state.shootout && (
        <section className="card shootout">
          <h2>Shootout</h2>
          <p>{setup.teams[off].name} from the {st.shootoutSpot}. Gain {st.shootoutSpot}+ yards to score!</p>
          {([0, 1] as Side[]).map((s) => (
            <div key={s} className="tally">
              <b>{setup.teams[s].short}</b> {state.shootout!.made[s].map((m) => (m ? 'Good' : 'No good')).join(' · ') || '—'}
            </div>
          ))}
          <button className="mute inline" onClick={onSound}>{sound ? 'Sound on' : 'Sound off'}</button>
        </section>
      )}

      {!state.onside && <FieldBar setup={setup} state={state} />}

      {usesHands(setup) && <HandPanel game={game} state={state} onRedraw={onRedraw} />}

      {last && (
        <section className="lastplay">
          <b>Last play:</b> {last.call ?? last.headline} {last.detail}
        </section>
      )}
      {state.notices.length > 0 && (
        <section className="notices">
          {state.notices.map((n, i) => <div key={i}>{n}</div>)}
        </section>
      )}

      {bothComputer && state.phase !== 'over' ? (
        <section className="card compcard">
          <h2>Computer vs computer</h2>
          <button className="huge primary" onClick={() => onKick(autoAction(setup, state))}>Next play</button>
          <button className="big" onClick={simToEnd}>Sim to the end</button>
        </section>
      ) : state.onside && compOnside?.type === 'kickoff' ? (
        <section className="card fourth compcard">
          <h2>Touchdown! {setup.teams[onsideTeam!].short} still trail…</h2>
          {compOnside.onside ? (
            <>
              <p className="big-text">Onside kick! Need a {ONSIDE.need}!</p>
              <button className="big primary" onClick={() => onKick(compOnside)}>Roll for the kicker</button>
            </>
          ) : (
            <>
              <p className="big-text">They kick it deep (you get it at your {st.startSpot})</p>
              <button className="big primary" onClick={() => onKick(compOnside)}>OK</button>
            </>
          )}
        </section>
      ) : state.onside && !onsideOpen ? (
        <section className="card fourth">
          <h2>Onside kick?</h2>
          <p>{setup.teams[onsideTeam!].name} scored but still trail. Try an onside kick? Each team gets one try per game.</p>
          <p className="muted">Roll a {ONSIDE.need}: you keep the ball at the 50 with an extra drive. Miss: {setup.teams[1 - onsideTeam! as Side].short} get it at your {100 - ONSIDE.missSpot}.</p>
          <button className="big primary" onClick={() => setOnsideOpen(true)}>Try the onside kick</button>
          <button className="big" onClick={() => onKick({ type: 'kickoff', onside: false })}>
            Kick it deep (their {st.startSpot})
          </button>
        </section>
      ) : state.onside && onsideOpen ? (
        <section className="card">
          <h2>Onside kick</h2>
          <p className="big-text">Need a {ONSIDE.need}!</p>
          <DiePad label={`${setup.teams[onsideTeam!].short} kicker's die`} value={onsideDie} onPick={setOnsideDie} />
          {setup.appRollsAll && <button className="ghost" onClick={() => setOnsideDie(1 + Math.floor(Math.random() * 6))}>Roll it for me</button>}
          <div className="row">
            <button className="big" onClick={() => { setOnsideOpen(false); setOnsideDie(null) }}>Cancel</button>
            <button className="big primary" disabled={onsideDie === null} onClick={() => {
              onKick({ type: 'kickoff', onside: true, die: onsideDie! })
              setOnsideOpen(false)
              setOnsideDie(null)
            }}>Kick it!</button>
          </div>
        </section>
      ) : compFourth ? (
        <section className="card fourth compcard">
          <h2>4th down! {setup.teams[off].short} decide…</h2>
          {compFourth === 'go' && (
            <>
              <p className="big-text">Going for it!</p>
              <button className="big primary" onClick={onPlay}>Run the play</button>
            </>
          )}
          {compFourth === 'punt' && (
            <>
              <p className="big-text">Punt {punt.touchback ? '(touchback, your 20)' : `(you get it at your ${punt.receiverSpot})`}</p>
              <button className="big primary" onClick={() => onKick({ type: 'punt' })}>OK</button>
            </>
          )}
          {compFourth === 'fieldGoal' && (
            <>
              <p className="big-text">{fg.distance}-yard field goal: needs {fg.need}+</p>
              <button className="big primary" onClick={() => onKick({ type: 'fieldGoal', die: compFgDie! })}>Roll for the kicker</button>
            </>
          )}
        </section>
      ) : fourth && !fgOpen ? (
        <section className="card fourth">
          <h2>4th down! What will {setup.teams[off].short} do?</h2>
          <button className="big primary" onClick={onPlay}>Go for it</button>
          <button className="big" onClick={() => onKick({ type: 'punt' })}>
            Punt {punt.touchback ? '(touchback, their 20)' : `(their ${punt.receiverSpot})`}
          </button>
          <button className="big" disabled={fg.need === null} onClick={() => setFgOpen(true)}>
            Field goal: {fg.distance} yds {fg.need === null ? '(too far)' : `(roll + KICK needs ${fg.need}+)`}
          </button>
        </section>
      ) : fgOpen ? (
        <section className="card">
          <h2>{fg.distance}-yard field goal: need {fg.need}+</h2>
          <DiePad label={`${setup.teams[off].short} kicker's die`} value={fgDie} onPick={setFgDie} />
          {setup.appRollsAll && <button className="ghost" onClick={() => setFgDie(1 + Math.floor(Math.random() * 6))}>Roll it for me</button>}
          <div className="row">
            <button className="big" onClick={() => { setFgOpen(false); setFgDie(null) }}>Cancel</button>
            <button className="big primary" disabled={fgDie === null} onClick={() => {
              onKick({ type: 'fieldGoal', die: fgDie! })
              setFgOpen(false)
              setFgDie(null)
            }}>Kick it!</button>
          </div>
        </section>
      ) : (
        state.phase !== 'over' && <button className="huge primary" onClick={onPlay}>Run a play</button>
      )}

      <div className="row bottom">
        <button className="big" disabled={game.actions.length === 0} onClick={onUndo}>↶ Undo last play</button>
        <button className="big" onClick={() => go({ name: 'stats' })}>Stats</button>
      </div>
    </main>
  )
}

function confirmAbandon(onAbandon: () => void) {
  // A real confirm here protects the game from a stray tap.
  if (window.confirm('Quit this game? It will not be saved to History.')) onAbandon()
}

/** Vs the computer: the person's real hand (and only a count for the computer's). */
function HandPanel({ game, state, onRedraw }: { game: SavedGame; state: GameState; onRedraw: (s: Side) => void }) {
  const { setup } = game
  const me = personSide(setup)
  const count = (s: Side) => handCards(setup, state, s).length
  const cards = (n: number) => `${n} card${n === 1 ? '' : 's'}`
  const [zoom, setZoom] = useState<Card | null>(null)
  if (me === null) {
    return (
      <section className="card hands">
        <p className="muted">{setup.teams[0].short}: {cards(count(0))} · {setup.teams[1].short}: {cards(count(1))}</p>
      </section>
    )
  }
  const hand = handCards(setup, state, me)
  const canRedraw = redrawAllowed(setup, game.actions.length, me)
  return (
    <section className="card hands">
      <h2 style={{ color: tc(setup.teams[me].color) }}>Your hand: {cards(hand.length)}</h2>
      <div className="handrow">
        {hand.length === 0 && <span className="muted">No cards right now.</span>}
        {hand.map((c, i) => (
          <PlayCard key={i} card={c} color={setup.teams[me].color} label="see it big" onClick={() => setZoom(c)} />
        ))}
      </div>
      {zoom && <CardZoom card={zoom} color={setup.teams[me].color} onClose={() => setZoom(null)} />}
      <p className="muted">Computer: {cards(count(me === 0 ? 1 : 0))} (face down)</p>
      {canRedraw && (
        <button className="ghost" onClick={() => {
          if (window.confirm('Redraw your starting hand? Your 3 starting cards are shuffled back and you draw 3 new ones. You only get one redraw, before the first snap.')) onRedraw(me)
        }}>Redraw my starting hand</button>
      )}
    </section>
  )
}
