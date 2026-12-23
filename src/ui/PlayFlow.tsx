import { shownPick } from '../engine/pickshown'
import { useEffect, useMemo, useState } from 'react'
import { Portrait } from './Portrait'
import { rookie } from '../rules/rookie-v0.3.1'
import type { Call, Card, DefenseCall, OffenseCall, Team } from '../rules/types'
import { evaluateCard, findCard, pickerWithCard, resolvePlay } from '../engine/game'
import { DEFENSE_CALLS, OFFENSE_CALLS, anchorFor, findPlayer, pickerList, starters, startingTE } from '../engine/lineup'
import type { Action, CardUse, GameSetup, GameState, PlayInput, SideParts } from '../engine/types'
import type { PickerEntry } from '../engine/game'
import { DiePad, NumberPad, TopBar, signed } from './common'
import { DiceGrid, PreRollView, usePreRoll } from './PreRoll'
import type { PreRollInput } from '../engine/preroll'
import { bestPick, decisionRng, makeRng, mixSeed, rollDie } from '../engine/ai'
import { handCards, isDeadHand, usesHands } from '../engine/hands'
import { canStepBack, computerHuddle, playSteps, type FlowStep } from '../engine/huddle'
import { startingTotals } from '../engine/preroll'
import { CountUp, Die3D, shakeScreen, tc, teamVars } from './fx'
import { CallIcon } from './icons'
import { setPlayInProgress } from '../swUpdate'
import { CardZoom, PlayCard } from './PlayCard'

type Step = FlowStep
const STEP_NAMES: Record<Step, string> = {
  calls: '1 · Huddle', cards: '1 · Play cards', snap: '2 · Snap', players: '3 · Playmakers', preroll: '4 · Before the roll', dice: '4 · Roll', math: '5 · Result',
}

interface CardPick {
  id: string | null
  dead: boolean
}

interface Props {
  setup: GameSetup
  state: GameState
  checkMath: boolean
  setCheckMath: (v: boolean) => void
  showDiceGrid: boolean
  onCommit: (a: Action) => void
  onCancel: () => void
}

export function PlayFlow({ setup, state, checkMath, setCheckMath, showDiceGrid, onCommit, onCancel }: Props) {
  const off = state.possession
  const def = (1 - off) as 0 | 1
  const offTeam = setup.teams[off]
  const defTeam = setup.teams[def]

  const [step, setStep] = useState<Step>('calls')
  // A new app version waits until this play is entered (see swUpdate.ts).
  useEffect(() => {
    setPlayInProgress(true)
    return () => setPlayInProgress(false)
  }, [])
  // What the person (or people) tapped. A computer side's choices come from the engine instead (below).
  const [offCallP, setOffCall] = useState<OffenseCall | null>(null)
  const [defCallP, setDefCall] = useState<DefenseCall | null>(null)
  const [offCardP, setOffCard] = useState<CardPick | null>(null)
  const [defCardP, setDefCard] = useState<CardPick | null>(null)
  const [offPickP, setOffPick] = useState<string | null>(null)
  const [defPickP, setDefPick] = useState<string | null>(null)
  const [offDieP, setOffDie] = useState<number | null>(null)
  const [defDieP, setDefDie] = useState<number | null>(null)
  const [rolled, setRolled] = useState(false)

  // ---- the computer coach ----
  // Its call and card are decided from the game so far, the moment the huddle opens: before anyone taps a
  // call or card, so it can't see the kid's. They're face down until the Snap, after the kid locks in both.
  const comp = setup.computer ?? [null, null]
  const cOff = !!comp[off]
  const cDef = !!comp[def]
  const vsComp = cOff || cDef
  const offDecision = useMemo(() => computerHuddle(setup, state, off), [setup, state, off])
  const defDecision = useMemo(() => computerHuddle(setup, state, def), [setup, state, def])
  const offCall = offDecision ? (offDecision.call as OffenseCall) : offCallP
  const defCall = defDecision ? (defDecision.call as DefenseCall) : defCallP
  // Vs the computer the person plays from a real hand, and a dead hand is worked out for them
  // (cards in hand, but none fit the call). Two-player games keep the whole deck: players hold paper cards.
  const hands = usesHands(setup)
  const myHand = (s: 0 | 1) => (hands ? handCards(setup, state, s) : setup.teams[s].cards)
  const personPick = (p: CardPick | null, s: 0 | 1, role: 'offense' | 'defense', call: Call | null): CardPick | null =>
    !p || !hands ? p : { id: p.id, dead: !p.id && !!call && isDeadHand(myHand(s), role, call) }
  const offCard: CardPick | null = offDecision ? { id: offDecision.cardId, dead: offDecision.deadHand } : personPick(offCardP, off, 'offense', offCall)
  const defCard: CardPick | null = defDecision ? { id: defDecision.cardId, dead: defDecision.deadHand } : personPick(defCardP, def, 'defense', defCall)
  // Its playmaker: chosen after the calls and cards are face up, like a person would (it doesn't wait for the kid's pick).
  const offPick = cOff
    ? (offCall && defCall && offCard && defCard ? bestPick(setup, state, off, offCall, offCard.id, defCall, defCard.id) : null)
    : offPickP
  const defPick = cDef
    ? (offCall && defCall && offCard && defCard ? bestPick(setup, state, def, defCall, defCard.id, offCall, offCard.id) : null)
    : defPickP
  // Dice: the app rolls the computer's die (and the kid's too, with "App rolls my die too").
  const appRolls = (s: 0 | 1) => !!comp[s] || !!setup.appRollsAll
  const appDie = (s: 0 | 1) => comp[s]
    ? rollDie(decisionRng(setup, state, s, 3))
    : rollDie(makeRng(mixSeed(comp[other01(s)]?.seed ?? 1, state.log.length, s, 5)))
  const offDie = appRolls(off) ? (rolled ? appDie(off) : null) : offDieP
  const defDie = appRolls(def) ? (rolled ? appDie(def) : null) : defDieP

  const input: PlayInput | null =
    offCall && defCall && offCard && defCard && offPick && defPick && offDie && defDie
      ? {
          offenseCall: offCall, defenseCall: defCall,
          offenseCardId: offCard.id, defenseCardId: defCard.id,
          offenseDeadHand: offCard.dead, defenseDeadHand: defCard.dead,
          offensePickId: offPick, defensePickId: defPick,
          offenseDie: offDie, defenseDie: defDie,
        }
      : null

  // Everything but the dice: used by the "Before the roll" screen and the dice grid.
  const preInput: PreRollInput | null = useMemo(
    () => offCall && defCall && offCard && defCard && offPick && defPick
      ? {
          offenseCall: offCall, defenseCall: defCall,
          offenseCardId: offCard.id, defenseCardId: defCard.id,
          offenseDeadHand: offCard.dead, defenseDeadHand: defCard.dead,
          offensePickId: offPick, defensePickId: defPick,
        }
      : null,
    [offCall, defCall, offCard, defCard, offPick, defPick],
  )
  // The dice grid shows only when Check my math is off (kids add it up themselves when it's on).
  const showPreroll = !checkMath && showDiceGrid
  const pre = usePreRoll(setup, state, showPreroll ? preInput : null)

  // Head start before the dice (shown counting up to the total after the roll; hidden while Check my math is on).
  const starts = useMemo(() => {
    if (checkMath || !preInput) return null
    try {
      const t = startingTotals(setup, state, preInput)
      return [t.offenseStart, t.defenseStart] as const
    } catch {
      return null
    }
  }, [checkMath, preInput, setup, state])
  // The dice grid lights up the rolled box (and doubles shake) once both dice have landed.
  const [landedKey, setLandedKey] = useState('')
  const diceKey = offDie && defDie ? `${offDie}-${defDie}` : ''
  const landed = diceKey !== '' && landedKey === diceKey

  const preview = useMemo(() => {
    if (!input) return null
    try {
      return resolvePlay(setup, state, input).record
    } catch {
      return null
    }
  }, [setup, state, input])

  // Cards that need a certain playmaker (Jump Ball, WR Reverse, RB Screen, QB Power): warn if the pick doesn't fit.
  const pickWarning = (() => {
    const card = findCard(offTeam, offCard?.id ?? null)
    if (!card || !offCall || !defCall || !offPick) return null
    const ev = evaluateCard(card, 'offense', {
      myCall: offCall, oppCall: defCall, momentum: state.momentum[off], offenseTeam: offTeam,
      offensePickSlot: offCall === 'RUN' ? findPlayer(offTeam, offPick)?.slot : undefined, offensePickId: offPick,
    })
    return ev.status === 'decoy' && ev.pickRule ? `${card.name}: ${ev.note}` : null
  })()

  // Vs the computer there's no separate card step: call and card are picked together in the Huddle.
  const steps = playSteps(setup, showPreroll)
  // If Check my math is switched on while on the Before the roll screen, go to the dice.
  const current: Step = steps.includes(step) ? step : step === 'preroll' ? 'dice' : step
  const idx = steps.indexOf(current)
  const next = () => {
    if (current === 'dice' && !checkMath) return commit()
    setStep(steps[idx + 1])
  }
  // Vs the computer, no going back from the Snap: the calls and cards are locked in and face up.
  const backOk = canStepBack(setup, current)
  const back = () => { if (!backOk) return; if (idx === 0) onCancel(); else setStep(steps[idx - 1]) }
  const commit = () => input && onCommit({ type: 'play', input })

  const canNext =
    (current === 'calls' && offCall && defCall && (!vsComp || (offCard && defCard))) ||
    (current === 'cards' && offCard && defCard) ||
    current === 'snap' ||
    (current === 'players' && offPick && defPick) ||
    current === 'preroll' ||
    (current === 'dice' && offDie && defDie && preview)

  const offName = `${offTeam.short} (${setup.coaches[off]})`
  const defName = `${defTeam.short} (${setup.coaches[def]})`

  return (
    <main className="screen play">
      <TopBar
        title={STEP_NAMES[current]}
        onBack={backOk ? back : undefined}
        right={
          <label className="mathtoggle">
            <input type="checkbox" checked={checkMath} onChange={(e) => setCheckMath(e.target.checked)} /> Check my math
          </label>
        }
      />
      <div className="progress">{steps.map((s, i) => <span key={s} className={i <= idx ? 'on' : ''} />)}</div>

      {current === 'calls' && (vsComp ? (
        <>
          <p className="hint">The computer has picked its call and its card in secret. Pick your call and your card (or No card), then lock in. Everything is shown at the Snap.</p>
          {cOff
            ? <ComputerSecret title={`Offense: ${offName}`} color={offTeam.color} />
            : <>
                <CallPicker title={`Offense: ${offName}`} color={offTeam.color} calls={OFFENSE_CALLS} value={offCall} onPick={(c) => setOffCall(c as OffenseCall)} />
                <CardPicker title={`Your card: ${offTeam.short}`} color={offTeam.color} cards={myHand(off)} side="offense" value={offCard} onPick={setOffCard} hand={hands} />
              </>}
          {cDef
            ? <ComputerSecret title={`Defense: ${defName}`} color={defTeam.color} />
            : <>
                <CallPicker title={`Defense: ${defName}`} color={defTeam.color} calls={DEFENSE_CALLS} value={defCall} onPick={(c) => setDefCall(c as DefenseCall)} />
                <CardPicker title={`Your card: ${defTeam.short}`} color={defTeam.color} cards={myHand(def)} side="defense" value={defCard} onPick={setDefCard} hand={hands} />
              </>}
        </>
      ) : (
        <>
          <p className="hint">Each coach picks a call in secret. Then reveal and tap both.</p>
          <CallPicker title={`Offense: ${offName}`} color={offTeam.color} calls={OFFENSE_CALLS} value={offCall} onPick={(c) => setOffCall(c as OffenseCall)} />
          <CallPicker title={`Defense: ${defName}`} color={defTeam.color} calls={DEFENSE_CALLS} value={defCall} onPick={(c) => setDefCall(c as DefenseCall)} />
        </>
      ))}

      {current === 'cards' && (
        <>
          <p className="hint">Offense commits a card first, then defense. Not playing one? Tap No card, or Dead hand if you had nothing you wanted.</p>
          <CardPicker title={`Offense: ${offName}`} color={offTeam.color} cards={myHand(off)} side="offense" value={offCard} onPick={setOffCard} />
          <CardPicker title={`Defense: ${defName}`} color={defTeam.color} cards={myHand(def)} side="defense" value={defCard} onPick={setDefCard} />
        </>
      )}

      {current === 'snap' && offCall && defCall && (
        <SnapView setup={setup} state={state} offCall={offCall} defCall={defCall} offCard={offCard!} defCard={defCard!} />
      )}

      {current === 'players' && offCall && defCall && (
        <>
          {pickWarning && (
            <p className="warn">{pickWarning} With this pick it's a decoy: no effect, no Momentum paid.</p>
          )}
          {cOff ? <ComputerPick title={`Offense: ${offTeam.short} ${offCall}`} team={offTeam} call={offCall} pickId={offPick} /> : (
            <PlayerPicker
              title={`Offense: ${offTeam.short} ${offCall}`} team={offTeam} call={offCall} value={offPick} onPick={setOffPick}
              list={pickerWithCard(offTeam, offCall, 'offense', findCard(offTeam, offCard?.id ?? null), {
                oppCall: defCall, momentum: state.momentum[off], offenseTeam: offTeam,
              })}
              cardName={findCard(offTeam, offCard?.id ?? null)?.name}
            />
          )}
          {cDef
            ? <ComputerPick title={`Defense: ${defTeam.short} ${defCall}`} team={defTeam} call={defCall} pickId={defPick} />
            : <PlayerPicker title={`Defense: ${defTeam.short} ${defCall}`} team={defTeam} call={defCall} value={defPick} onPick={setDefPick} />}
        </>
      )}

      {current === 'preroll' && (pre
        ? <PreRollView setup={setup} state={state} data={pre} />
        : <p className="warn">Couldn't work out the totals. Go back and check the Players.</p>)}

      {current === 'dice' && (
        <>
          {(appRolls(off) || appRolls(def)) && (
            <section className="card compcard">
              <h2>The app's {appRolls(off) && appRolls(def) ? 'dice' : 'die'}</h2>
              {!rolled ? (
                <button className="big primary" onClick={() => setRolled(true)}>
                  Roll {appRolls(off) && appRolls(def) ? 'both dice' : `for ${setup.teams[appRolls(off) ? off : def].short} (${comp[appRolls(off) ? off : def] ? 'Computer' : setup.coaches[appRolls(off) ? off : def]})`}
                </button>
              ) : (
                <p className="compdie">
                  {appRolls(off) && <>{offTeam.short} rolled {offDie}. </>}
                  {appRolls(def) && <>{defTeam.short} rolled {defDie}.</>}
                </p>
              )}
            </section>
          )}
          {!appRolls(off) && <DiePad label={`Offense die: ${offTeam.short}`} value={offDie} onPick={setOffDie} />}
          {!appRolls(def) && <DiePad label={`Defense die: ${defTeam.short}`} value={defDie} onPick={setDefDie} />}
          {(offDie || defDie) && (
            <RollStage
              setup={setup} state={state} offDie={offDie} defDie={defDie}
              totals={starts && preview?.offenseParts && preview.defenseParts
                ? { offStart: starts[0], defStart: starts[1], off: preview.offenseParts.total, def: preview.defenseParts.total }
                : null}
              onLanded={() => {
                if (diceKey === landedKey) return
                setLandedKey(diceKey)
                if (offDie === defDie) shakeScreen()
              }}
            />
          )}
          {landed && offDie === defDie && <p className="big-text doubles-pop">DOUBLES!</p>}
          {pre && (
            <DiceGrid
              setup={setup} state={state} grid={pre.grid} chancesText={pre.chances.text}
              rolled={landed ? { offenseDie: offDie!, defenseDie: defDie! } : null}
            />
          )}
        </>
      )}

      {current === 'math' && preview && (
        <MathCheck
          setup={setup} offParts={preview.offenseParts!} defParts={preview.defenseParts!}
          offCard={preview.offenseCard?.name} defCard={preview.defenseCard?.name} offCardUse={preview.offenseCard}
          checkMath={checkMath} onDone={commit}
        />
      )}

      {current !== 'math' && (
        <div className="row bottom">
          <button className="big" disabled={!backOk} onClick={back}>‹ Back</button>
          <button className="big primary" disabled={!canNext} onClick={next}>
            {current === 'calls' && vsComp ? 'Lock in my call & card' :
              current === 'dice' ? (checkMath ? 'Do the math' : 'See the result') : current === 'snap' ? 'Pick Players' :
              current === 'preroll' ? 'Roll the dice!' : 'Next'}
          </button>
        </div>
      )}
    </main>
  )
}


/** The two calls slide in from each side, clash, and the matchup winner flashes. Tap to skip. */
function Reveal({ setup, state, offCall, defCall, cancelled = false, still = false }: {
  setup: GameSetup; state: GameState; offCall: OffenseCall; defCall: DefenseCall; cancelled?: boolean; still?: boolean
}) {
  const offTeam = setup.teams[state.possession]
  const defTeam = setup.teams[1 - state.possession]
  const winner = rookie.matchup[offCall][defCall]
  const wTeam = winner === 'offense' ? offTeam : winner === 'defense' ? defTeam : null
  return (
    <div className={`reveal ${still ? 'still' : ''}`}>
      <div className="rv-call rv-left" style={teamVars(offTeam.color)}><CallIcon call={offCall} />{offCall}</div>
      <div className="rv-clash" aria-hidden>VS</div>
      <div className="rv-call rv-right" style={teamVars(defTeam.color)}><CallIcon call={defCall} />{defCall}</div>
      {wTeam && !cancelled
        ? <div className="rv-flash" style={teamVars(wTeam.color)}>MATCHUP! +{setup.settings.matchupBonus}</div>
        : winner === 'even' ? <div className="rv-flash even">EVEN MATCHUP</div> : null}
    </div>
  )
}

/** The dice tumble and land; then each side's total counts up from its head start. */
function RollStage({ setup, state, offDie, defDie, totals, onLanded }: {
  setup: GameSetup; state: GameState; offDie: number | null; defDie: number | null
  totals: { offStart: number; defStart: number; off: number; def: number } | null
  onLanded: () => void
}) {
  const offTeam = setup.teams[state.possession]
  const defTeam = setup.teams[1 - state.possession]
  const [down, setDown] = useState<{ o: number | null; d: number | null }>({ o: null, d: null })
  const both = offDie !== null && defDie !== null && down.o === offDie && down.d === defDie
  useEffect(() => {
    if (both) onLanded()
  }, [both, onLanded])
  const side = (team: typeof offTeam, die: number | null, isOff: boolean) => {
    const settled = die !== null && (isOff ? down.o : down.d) === die
    const start = totals ? (isOff ? totals.offStart : totals.defStart) : null
    const total = totals ? (isOff ? totals.off : totals.def) : null
    return (
      <div className="rollside" style={teamVars(team.color)}>
        <div className="rollteam">{team.short} {isOff ? 'OFFENSE' : 'DEFENSE'}</div>
        {die !== null
          ? <Die3D value={die} color={team.color} onLanded={() => setDown((x) => (isOff ? { ...x, o: die } : { ...x, d: die }))} />
          : <div className="d3-wait">?</div>}
        {start !== null && total !== null && both && settled
          ? <div className="rolltotal">{start} + {die} = <b><CountUp from={start} to={total} /></b></div>
          : <div className="rolltotal muted">{settled ? `rolled ${die}` : die !== null ? 'rolling…' : 'waiting'}</div>}
      </div>
    )
  }
  return (
    <section className="card rollstage">
      {side(offTeam, offDie, true)}
      {side(defTeam, defDie, false)}
    </section>
  )
}
const other01 = (s: 0 | 1): 0 | 1 => (s === 0 ? 1 : 0)

/** The computer's call and card during the huddle: face down until the Snap. */
function ComputerSecret({ title, color }: { title: string; color: string }) {
  return (
    <section className="card compcard teamcard" style={teamVars(color)}>
      <h2 style={{ color: tc(color) }}>{title}</h2>
      <p className="big-text">Call and card picked. It's a secret!</p>
    </section>
  )
}

/** The computer's playmaker. */
function ComputerPick({ title, team, call, pickId }: { title: string; team: Team; call: OffenseCall | DefenseCall; pickId: string | null }) {
  const anchor = anchorFor(team, call)
  const entry = pickerList(team, call).find((x) => x.player.id === pickId)
  return (
    <section className="card compcard teamcard" style={teamVars(team.color)}>
      <h2 style={{ color: tc(team.color) }}>{title}</h2>
      <p className="anchor">{anchor ? `${anchor.slot} ${anchor.name} ${signed(anchor.ratings[call] ?? 0)}` : 'no anchor on roster (+0)'} (automatic)</p>
      <p className="big-text pick-line">{entry && <Portrait name={entry.player.name} slot={entry.player.slot} size={44} color={team.color} />}Computer picks {entry ? `${entry.player.slot} ${entry.player.name}` : 'no one'}</p>
    </section>
  )
}


function CallPicker({ title, color, calls, value, onPick }: {
  title: string; color: string; calls: readonly string[]; value: string | null; onPick: (c: string) => void
}) {
  return (
    <section className="card teamcard" style={teamVars(color)}>
      <h2 style={{ color: tc(color) }}>{title}</h2>
      <div className="callgrid">
        {calls.map((c) => (
          <button key={c} className={`call ${value === c ? 'on' : ''}`} aria-pressed={value === c} onClick={() => onPick(c)}>
            <span className="call-icon"><CallIcon call={c} /></span>
            <span className="call-name">{c}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

function CardPicker({ title, color, cards, side, value, onPick, hand = false }: {
  title: string; color: string; cards: Card[]; side: 'offense' | 'defense'; value: CardPick | null; onPick: (p: CardPick) => void
  /** a real hand (vs the computer): only these cards, and dead hands are worked out automatically */
  hand?: boolean
}) {
  const [open, setOpen] = useState(!!value?.id || (hand && cards.length > 0))
  // Vs the computer: tap a card to see it big, then play it. Two-player (recording paper cards): tap = pick.
  const [zoom, setZoom] = useState<Card | null>(null)
  const sorted = [...cards].sort((a, b) => Number(b.side === side) - Number(a.side === side))
  return (
    <section className="card teamcard" style={teamVars(color)}>
      <h2 style={{ color: tc(color) }}>{title}</h2>
      {hand && <p className="muted">Your hand: {cards.length} card{cards.length === 1 ? '' : 's'}. Tap a card to see it big.</p>}
      <div className={`seg ${hand ? '' : 'three'}`}>
        <button className={value && !value.id && (hand || !value.dead) ? 'on' : ''} onClick={() => { onPick({ id: null, dead: false }); setOpen(false) }}>No card</button>
        <button className={open || value?.id ? 'on' : ''} disabled={cards.length === 0} onClick={() => setOpen(true)}>Card played</button>
        {!hand && <button className={value?.dead ? 'on' : ''} onClick={() => { onPick({ id: null, dead: true }); setOpen(false) }}>Dead hand</button>}
      </div>
      {open && (
        <div className="cardlist">
          {sorted.map((c, i) => (
            <PlayCard
              key={`${c.id}-${i}`} card={c} color={color} selected={value?.id === c.id} dim={c.side !== side}
              label={hand ? 'see it big' : 'play this card'}
              onClick={() => (hand ? setZoom(c) : onPick({ id: c.id, dead: false }))}
            />
          ))}
        </div>
      )}
      {zoom && (
        <CardZoom
          card={zoom} color={color} onClose={() => setZoom(null)}
          onPlay={() => onPick({ id: zoom.id, dead: false })}
          playLabel={zoom.side === side ? 'Play this card' : `Play it anyway (${zoom.side} card)`}
        />
      )}
    </section>
  )
}

/** Before Players are picked: the playmaker a card needs, so the snap can say what it will do. */
function assumedPick(team: Team, card: Card): { offensePickSlot?: string; offensePickId?: string } {
  switch (card.effect.kind) {
    case 'qbPower': return { offensePickSlot: 'QB' }
    case 'jumpBall': return { offensePickId: startingTE(team)?.id }
    case 'wrReverse': return { offensePickSlot: 'WR', offensePickId: starters(team).find((p) => p.slot === 'WR')?.id }
    case 'rbScreen': return { offensePickId: starters(team).find((p) => p.slot === 'RB')?.id }
    default: return {}
  }
}

function SnapView({ setup, state, offCall, defCall, offCard, defCard }: {
  setup: GameSetup; state: GameState; offCall: OffenseCall; defCall: DefenseCall; offCard: CardPick; defCard: CardPick
}) {
  const off = state.possession
  const def = (1 - off) as 0 | 1
  const winner = rookie.matchup[offCall][defCall]
  const bonus = setup.settings.matchupBonus
  // Stunt / Fire Zone: does the defense's card take away the offense's matchup bonus?
  const defCardObj = findCard(setup.teams[def], defCard.id)
  const cancelsBonus = defCardObj && evaluateCard(defCardObj, 'defense', {
    myCall: defCall, oppCall: offCall, momentum: state.momentum[def], offenseTeam: setup.teams[off],
  }).cancelOffenseMatchup ? defCardObj.name : null
  // WR Reverse: does the offense's card take away the defense's matchup bonus (if a WR carries)?
  const offCardObj = findCard(setup.teams[off], offCard.id)
  const cancelsDefBonus = offCardObj && evaluateCard(offCardObj, 'offense', {
    myCall: offCall, oppCall: defCall, momentum: state.momentum[off], offenseTeam: setup.teams[off],
    ...assumedPick(setup.teams[off], offCardObj),
  }).cancelDefenseMatchup ? offCardObj.name : null
  const status = (pick: CardPick, s: 'offense' | 'defense') => {
    const team = setup.teams[s === 'offense' ? off : def]
    const card = findCard(team, pick.id)
    if (!card) return pick.dead ? 'Dead hand' : 'No card'
    const ev = evaluateCard(card, s, {
      myCall: s === 'offense' ? offCall : defCall,
      oppCall: s === 'offense' ? defCall : offCall,
      momentum: state.momentum[s === 'offense' ? off : def],
      offenseTeam: setup.teams[off],
      // Players aren't picked yet: assume the card's playmaker will be picked, and say so below.
      ...(s === 'offense' ? assumedPick(team, card) : {}),
    })
    if (ev.status === 'decoy') return `${card.name}: ${ev.note}`
    if (card.effect.kind === 'wrReverse') {
      return `${card.name} works if a WR carries! Pay ${ev.cost} Momentum. Adds the WR's YAC` +
        (ev.cancelDefenseMatchup ? `, and ${defCall} gets no matchup bonus.` : '.')
    }
    const extra = card.effect.kind === 'qbPower' ? ' (only if the QB carries)' :
      card.effect.kind === 'jumpBall' ? ` (only if ${startingTE(team)?.name ?? 'your TE'} is the target)` :
      card.effect.kind === 'rbScreen' ? ` (only if ${starters(team).find((p) => p.slot === 'RB')?.name ?? 'your RB'} is the target)` :
      card.effect.kind === 'qbSpy' || card.effect.kind === 'pressMan' ? ' (bonus set after Players are picked)' : ''
    return `${card.name} works! ${ev.cost ? `Pay ${ev.cost} Momentum. ` : ''}${ev.note}${extra}`
  }
  const who = (s: 0 | 1) => `${setup.teams[s].short}${setup.computer?.[s] ? ' (computer)' : ''}`
  return (
    <section className="card snap">
      <Reveal setup={setup} state={state} offCall={offCall} defCall={defCall} cancelled={!!(winner === 'offense' ? cancelsBonus : winner === 'defense' ? cancelsDefBonus : null)} />
      <p className="big-text">
        {winner === 'even' ? 'Even matchup: no bonus.' :
          winner === 'offense' && cancelsBonus ? `${setup.teams[off].short} win the matchup, but ${cancelsBonus} takes away the whole +${bonus}!` :
          winner === 'defense' && cancelsDefBonus ? `${cancelsDefBonus} takes away ${defCall}'s +${bonus}!` :
          `${setup.teams[winner === 'offense' ? off : def].short} win the matchup: +${bonus}!`}
      </p>
      <p>Offense, {who(off)}: {status(offCard, 'offense')}</p>
      <p>Defense, {who(def)}: {status(defCard, 'defense')}</p>
    </section>
  )
}

function PlayerPicker({ title, team, call, value, onPick, list: given, cardName }: {
  title: string; team: GameSetup['teams'][0]; call: OffenseCall | DefenseCall; value: string | null; onPick: (id: string) => void
  /** offense: the list with the card's rating swaps applied */
  list?: PickerEntry[]; cardName?: string
}) {
  const anchor = anchorFor(team, call)
  const list: PickerEntry[] = given ?? pickerList(team, call).map((x) => ({ ...x, callRating: x.rating }))
  return (
    <section className="card teamcard" style={teamVars(team.color)}>
      <h2 style={{ color: tc(team.color) }}>{title}</h2>
      <p className="anchor">{anchor ? `${anchor.slot} ${anchor.name} ${signed(anchor.ratings[call] ?? 0)}` : 'no anchor on roster (+0)'} (automatic)</p>
      <p className="muted">Pick one more:</p>
      {list.length === 0 && <p className="warn">No one on the roster can make this play. Check the roster in Settings.</p>}
      <div className="playerlist">
        {list.map(({ player, rating, key, callRating }) => (
          <button
            key={player.id}
            className={`player ${value === player.id ? 'on' : ''}`}
            onClick={() => onPick(player.id)}
          >
            <span className="pname"><Portrait name={player.name} slot={player.slot} size={36} color={team.color} />{player.name}</span>
            <span className="prating">
              {key && (key.includes('+')
                ? <span className="swap" title={`${cardName}: adds ${key}`}>{key} </span>
                : <span className="swap" title={`${cardName}: uses ${key} instead of ${call}`}><s>{call} {signed(callRating)}</s> {key} </span>)}
              {signed(rating)}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

/** "Check my math": show the parts, hide the totals until a kid answers. */
function MathCheck({ setup, offParts, defParts, offCard, defCard, offCardUse, checkMath, onDone }: {
  setup: GameSetup; offParts: SideParts; defParts: SideParts; offCard?: string; defCard?: string; offCardUse?: CardUse | null
  checkMath: boolean; onDone: () => void
}) {
  type Stage = 'off' | 'def' | 'who' | 'by' | 'done'
  const [stage, setStage] = useState<Stage>(checkMath ? 'off' : 'done')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [who, setWho] = useState<'off' | 'def' | 'tie' | null>(null)
  const margin = offParts.total - defParts.total
  const winnerSide = margin > 0 ? 'off' : margin < 0 ? 'def' : 'tie'
  const revealOff = stage !== 'off'
  const revealDef = stage !== 'off' && stage !== 'def'

  const answer = (n: number, correct: number, nextStage: Stage) => {
    if (n === correct) {
      setFeedback(`Yes! ${correct}!`)
      setStage(nextStage)
    } else setFeedback(`Not quite. Count again!`)
  }

  return (
    <>
      <PartsCard setup={setup} parts={offParts} label="Offense" card={offCard} cardUse={offCardUse} reveal={revealOff} />
      <PartsCard setup={setup} parts={defParts} label="Defense" card={defCard} reveal={revealDef} />
      {feedback && <p className="feedback">{feedback}</p>}

      {stage === 'off' && (
        <section className="card ask">
          <h2>What's the offense total?</h2>
          <NumberPad max={25} onPick={(n) => answer(n, offParts.total, 'def')} />
          <button className="ghost" onClick={() => { setFeedback(null); setStage('def') }}>Show me</button>
        </section>
      )}
      {stage === 'def' && (
        <section className="card ask">
          <h2>What's the defense total?</h2>
          <NumberPad max={25} onPick={(n) => answer(n, defParts.total, 'who')} />
          <button className="ghost" onClick={() => { setFeedback(null); setStage('who') }}>Show me</button>
        </section>
      )}
      {stage === 'who' && (
        <section className="card ask">
          <h2>Who's higher?</h2>
          <div className="seg three">
            <button onClick={() => {
              setWho('off')
              if (winnerSide === 'off') { setFeedback('Yes!'); setStage('by') } else setFeedback('Look again!')
            }}>Offense</button>
            <button onClick={() => {
              setWho('tie')
              if (winnerSide === 'tie') { setFeedback('Yes! A tie, margin 0.'); setStage('done') } else setFeedback('Look again!')
            }}>Tie</button>
            <button onClick={() => {
              setWho('def')
              if (winnerSide === 'def') { setFeedback('Yes!'); setStage('by') } else setFeedback('Look again!')
            }}>Defense</button>
          </div>
          <button className="ghost" onClick={() => { setFeedback(null); setStage('done') }}>Show me</button>
        </section>
      )}
      {stage === 'by' && (
        <section className="card ask">
          <h2>{who === 'off' ? 'Offense' : 'Defense'} wins by how much?</h2>
          <NumberPad max={25} onPick={(n) => answer(n, Math.abs(margin), 'done')} />
          <button className="ghost" onClick={() => { setFeedback(null); setStage('done') }}>Show me</button>
        </section>
      )}
      {stage === 'done' && (
        <>
          <section className="card margin">
            {offParts.total} − {defParts.total} = <b>{margin > 0 ? `+${margin}` : margin}</b>
            <div className="muted">{margin > 0 ? 'Offense wins the play' : margin < 0 ? 'Defense wins the play' : 'Tie goes to the chart’s 0 row'}</div>
          </section>
          <button className="huge primary" onClick={onDone}>See what happens!</button>
        </>
      )}
    </>
  )
}

function PartsCard({ setup, parts, label, card, cardUse, reveal }: {
  setup: GameSetup; parts: SideParts; label: string; card?: string; cardUse?: CardUse | null; reveal: boolean
}) {
  const team = setup.teams[parts.team]
  const shown = shownPick(parts, cardUse)
  const rows: [string, number][] = [
    ['Die', parts.die],
    [`${parts.anchor.name}`, parts.anchor.rating],
    [`${parts.pick.name}${shown.key ? ` (${shown.key})` : ''}`, shown.rating],
  ]
  if (parts.matchup) rows.push(['Matchup', parts.matchup])
  if (shown.card) rows.push([`${card ?? 'Card'}`, shown.card])
  return (
    <section className="card parts teamcard" style={teamVars(team.color)}>
      <h2 style={{ color: tc(team.color) }}>{label}: {team.short} {parts.call}</h2>
      {rows.map(([k, v], i) => (
        <div className="partrow" key={i}><span>{k}</span><b>{i === 0 ? v : signed(v)}</b></div>
      ))}
      <div className="partrow total"><span>Total</span><b>{reveal ? parts.total : '?'}</b></div>
    </section>
  )
}
