// The GridStars play-resolution engine. Pure functions: (setup, state, action) -> new state.
// A game is stored as its setup plus a list of actions, and rebuilt with `replay`. Undo = drop the last action.

import { HAND, ONSIDE, rookie } from '../rules/rookie-v0.3.1'
import type { Card, DefenseCall, OffenseCall, Outcome, Player, RatingKey, Settings, Team } from '../rules/types'
import { anchorFor, findPlayer, isEligible, kickerFor, pickerList, ratingFor, starters, startingTE } from './lineup'
import { playCall } from './callline'
import type {
  Action, CardUse, DriveResult, GameSetup, GameState, MomentumChange, PlayInput, PlayRecord, Side, SideParts,
} from './types'

export const other = (s: Side): Side => (s === 0 ? 1 : 0)

const clone = <T>(x: T): T => structuredClone(x)

// ---------- Momentum ----------

/** Adds (or removes) Momentum with the cap, counting gains lost at the cap. */
export function changeMomentum(
  state: GameState, settings: Settings, team: Side, amount: number, reason: string, log?: MomentumChange[],
): void {
  const before = state.momentum[team]
  const after = Math.max(0, Math.min(settings.momentumCap, before + amount))
  const wasted = amount > 0 ? amount - (after - before) : 0
  state.momentum[team] = after
  state.wasted[team] += wasted
  log?.push({ team, amount, reason, wasted })
}

// ---------- Drives and game end ----------

function endGame(setup: GameSetup, state: GameState, reason: 'drives' | 'early'): void {
  const [a, b] = state.score
  if (a === b) {
    state.phase = 'shootout'
    // The team that started the game on offense shoots first.
    const first = state.drives[0]?.team ?? 0
    state.shootout = { first, made: [[], []] }
    setShootoutSnap(setup, state, first)
    state.notices.push('Tied! SHOOTOUT: each team runs one play from the 10. 10+ yards scores.')
    return
  }
  state.phase = 'over'
  state.winner = a > b ? 0 : 1
  state.endReason = reason
}

function setShootoutSnap(setup: GameSetup, state: GameState, team: Side): void {
  state.possession = team
  state.ballOn = 100 - setup.settings.shootoutSpot
  state.down = 1
  state.lineToGain = 100
}

/**
 * Starts `team`'s next drive at `spot` (own yard line), or ends the game if no drive is left
 * (or the early-end rule applies).
 */
function startDrive(setup: GameSetup, state: GameState, team: Side, spot: number, extra = false): void {
  const st = setup.settings
  const totalDrives = st.drivesPerTeam * 2
  const started = state.drivesStarted[0] + state.drivesStarted[1]

  // An extra drive (recovered onside kick) always happens and doesn't count, so it skips the end checks.
  if (!extra && (started >= totalDrives || state.drivesStarted[team] >= st.drivesPerTeam)) {
    endGame(setup, state, 'drives')
    return
  }
  // Early end: the team about to start the game's final drive is already ahead.
  // (A team that just scored and may still try an onside kick never gets here: the game waits for its kickoff.)
  if (!extra && started === totalDrives - 1 && state.score[team] > state.score[other(team)]) {
    endGame(setup, state, 'early')
    return
  }

  for (const side of [0, 1] as Side[]) {
    changeMomentum(state, st, side, st.momentumPerDrive, 'New drive')
  }
  if (state.score[other(team)] - state.score[team] >= st.rallyDeficit) {
    changeMomentum(state, st, team, st.rallyBonus, 'Rally')
    state.notices.push(`Rally! ${setup.teams[team].short} gets +${st.rallyBonus} extra Momentum.`)
  }
  state.notices.push(st.handRule === 'refill'
    ? `New drive: both coaches draw up to ${HAND.refillTo} cards.`
    : `New drive: both coaches draw ${HAND.perDrive} card.`)

  if (!extra) state.drivesStarted[team] += 1
  state.possession = team
  state.ballOn = spot
  state.down = 1
  state.lineToGain = Math.min(100, spot + 10)
  state.drives.push({
    index: state.drives.length,
    team,
    number: state.drivesStarted[team],
    startSpot: spot,
    plays: 0,
    yards: 0,
    result: 'In progress',
    firstPlay: state.log.length,
    ...(extra ? { extra: true } : {}),
  })
}

/** The Onside kick rule is on, the team is still behind after its touchdown, and it hasn't tried one yet. */
export const onsideAvailable = (setup: GameSetup, state: GameState, team: Side): boolean =>
  !!setup.settings.onsideKick && state.phase === 'regular' && !state.onsideUsed[team] &&
  state.score[team] < state.score[other(team)]

/** After a touchdown: kick off to the other team, or wait for the scoring team's onside choice. */
function kickoffAfterTouchdown(setup: GameSetup, state: GameState, scorer: Side): void {
  if (onsideAvailable(setup, state, scorer)) {
    state.onside = { team: scorer }
    state.possession = scorer
    state.notices.push(`${setup.teams[scorer].short} still trail: onside kick?`)
    return
  }
  startDrive(setup, state, other(scorer), setup.settings.startSpot)
}

export function initialState(setup: GameSetup): GameState {
  const receiver: Side = setup.coinChoice === 'receive' ? setup.coinWinner : other(setup.coinWinner)
  const state: GameState = {
    phase: 'regular',
    score: [0, 0],
    momentum: [0, 0],
    wasted: [0, 0],
    spent: [0, 0],
    possession: receiver,
    ballOn: setup.settings.startSpot,
    down: 1,
    lineToGain: setup.settings.startSpot + 10,
    drivesStarted: [0, 0],
    drives: [],
    log: [],
    shootout: null,
    winner: null,
    endReason: null,
    notices: [],
    onside: null,
    onsideUsed: [false, false],
  }
  startDrive(setup, state, receiver, setup.settings.startSpot)
  return state
}

// ---------- Cards ----------

export interface CardContext {
  myCall: OffenseCall | DefenseCall
  oppCall: OffenseCall | DefenseCall
  momentum: number
  offenseTeam: Team
  offensePickSlot?: string
  /** the offense's picked Player (Jump Ball checks it's the starting TE) */
  offensePickId?: string
  defensePickCover?: number
}

export interface CardEval extends CardUse {
  cancelOffenseMatchup: boolean
  /** WR Reverse: the defense loses its matchup bonus */
  cancelDefenseMatchup: boolean
  /** RB Screen: the picked Player uses this rating instead of the call's */
  pickRatingKey?: RatingKey
  /** decoy because the card needs a different playmaker (shown on the Playmakers screen) */
  pickRule?: boolean
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`)

export const JUMP_BALL_NEEDS_TE = 'your TE must be the target.'
export const WR_REVERSE_NEEDS_WR = 'a WR must carry the ball.'
export const RB_SCREEN_NEEDS_RB = 'your RB must be the target.'
export const QB_POWER_NEEDS_QB = 'the QB must carry the ball.'

export const findCard = (team: Team, id: string | null): Card | undefined =>
  id ? team.cards.find((c) => c.id === id) : undefined

/** Does a committed card work (fits the call and is paid for)? If so, what does it add? */
export function evaluateCard(card: Card, side: 'offense' | 'defense', ctx: CardContext): CardEval {
  const decoy = (note: string, pickRule = false): CardEval => ({
    cardId: card.id, name: card.name, status: 'decoy', note, cost: 0, bonus: 0,
    cancelOffenseMatchup: false, cancelDefenseMatchup: false, pickRule,
  })
  if (card.side !== side) return decoy(`Decoy, no effect (it's a ${card.side} card)`)
  if (!card.useWith.includes(ctx.myCall)) return decoy(`Decoy, no effect (needs ${card.useWith.join(' or ')})`)
  if (ctx.momentum < card.cost) return decoy('Decoy, no effect (not enough Momentum)')

  const e = card.effect
  let bonus = 0
  let cancel = false
  let cancelDef = false
  let pickRatingKey: RatingKey | undefined
  let note = ''
  let fixedNote = false
  switch (e.kind) {
    case 'flat':
      bonus = e.bonus
      break
    case 'ifOpponentCall':
      bonus = ctx.oppCall === e.call ? e.bonus : 0
      if (!bonus) note = `no bonus: they didn't call ${e.call}`
      break
    case 'cancelOffenseMatchup':
      cancel = ctx.oppCall === e.offenseCall
      note = cancel ? 'offense loses its matchup bonus' : `no effect: offense didn't call ${e.offenseCall}`
      break
    case 'qbSpy':
      bonus = ctx.oppCall === 'RUN' && ctx.offensePickSlot === 'QB' ? e.qbBonus : e.bonus
      break
    case 'pressMan':
      bonus = (ctx.defensePickCover ?? 0) >= e.strongCover ? e.strongBonus : e.bonus
      break
    case 'qbPower':
      if (ctx.offensePickSlot !== 'QB') return decoy(QB_POWER_NEEDS_QB, true)
      bonus = e.bonus
      break
    case 'leadBlock':
    case 'jumpBall': {
      const rating = e.kind === 'leadBlock' ? 'BLOCK' : 'CONTEST'
      const te = startingTE(ctx.offenseTeam)
      // Jump Ball works like QB Power: if the TE isn't the target, it's a decoy and costs nothing.
      if (e.kind === 'jumpBall' && (!te || ctx.offensePickId !== te.id)) return decoy(JUMP_BALL_NEEDS_TE, true)
      bonus = ratingFor(te, rating)
      note = te ? `${te.name}'s ${rating}` : 'no TE on the team'
      break
    }
    case 'wrReverse': {
      const carrier = findPlayer(ctx.offenseTeam, ctx.offensePickId)
      if (!carrier || carrier.slot !== 'WR') return decoy(WR_REVERSE_NEEDS_WR, true)
      bonus = ratingFor(carrier, 'YAC')
      cancelDef = ctx.oppCall === e.noMatchupFor
      note = `${signed(bonus)} (${carrier.name}'s YAC)${cancelDef ? `; ${e.noMatchupFor} gets no matchup bonus` : ''}`
      fixedNote = true
      break
    }
    case 'rbScreen': {
      const rb = starters(ctx.offenseTeam).find((pl) => pl.slot === 'RB')
      if (!rb || ctx.offensePickId !== rb.id) return decoy(RB_SCREEN_NEEDS_RB, true)
      pickRatingKey = 'RUN'
      bonus = ctx.oppCall === e.call ? e.bonus : 0
      note = `${rb.name} uses his RUN number ${signed(ratingFor(rb, 'RUN'))}` +
        (bonus ? `, and +${bonus} vs ${e.call}` : ` (no +${e.bonus}: they didn't call ${e.call})`)
      fixedNote = true
      break
    }
    case 'avalanche':
      bonus = e.bonus
      break
    case 'safetyOverTop':
      bonus = ctx.oppCall === 'DEEP' ? e.bonus : 0
      break
    case 'stripSack':
      note = "If it's a sack, the ball comes loose: your ball!"
      break
  }
  if (fixedNote) { /* note already says it all */ } else if (!note) note = bonus ? `+${bonus}` : 'no bonus'
  else if (bonus) note = `+${bonus} (${note})`
  return {
    cardId: card.id, name: card.name, status: 'worked', note, cost: card.cost, bonus,
    cancelOffenseMatchup: cancel, cancelDefenseMatchup: cancelDef, pickRatingKey,
  }
}

// ---------- Playmakers list with a card ----------

export interface PickerEntry {
  player: Player
  /** the number this Player would add for the call, after any rating swap from the card */
  rating: number
  /** set when the card changes which number the Player shows (RB Screen: RUN instead of SHORT; WR Reverse: YAC) */
  key?: string
  /** the call's own number, shown crossed out next to a swapped one */
  callRating: number
}

/**
 * The legal picks for a call, each with the number they'd really add once the chosen card is applied.
 * Uses evaluateCard, so it always matches the play math.
 */
export function pickerWithCard(
  team: Team, call: OffenseCall | DefenseCall, side: 'offense' | 'defense',
  card: Card | undefined, ctx: Omit<CardContext, 'offensePickSlot' | 'offensePickId' | 'myCall'>,
): PickerEntry[] {
  return pickerList(team, call)
    .map(({ player, rating }) => {
      const ev = card && side === 'offense' ? evaluateCard(card, 'offense', {
        ...ctx, myCall: call, offensePickId: player.id, offensePickSlot: call === 'RUN' ? player.slot : undefined,
      }) : undefined
      // WR Reverse: the carrier's YAC is the card's bonus, shown on the carrier (see pickshown.ts)
      if (ev?.status === 'worked' && card!.effect.kind === 'wrReverse') {
        return { player, rating: rating + ev.bonus, key: rating ? 'RUN + YAC' : 'YAC', callRating: rating }
      }
      const key = ev?.status === 'worked' ? ev.pickRatingKey : undefined
      return key ? { player, rating: ratingFor(player, key), key, callRating: rating } : { player, rating, callRating: rating }
    })
    .sort((a, b) => b.rating - a.rating)
}

// ---------- Result chart ----------

export const outcomeFor = (call: OffenseCall, margin: number): Outcome => {
  const row = rookie.resultChart.find((r) => margin >= r.min && margin <= r.max)
  if (!row) throw new Error(`No Result chart row for margin ${margin}`)
  return row[call]
}

export function fieldGoalInfo(settings: Settings, ballOn: number): { distance: number; need: number | null } {
  const distance = 100 - ballOn + settings.fieldGoalAdd
  const band = settings.fieldGoal.find((b) => distance <= b.maxDistance)
  return { distance, need: band ? band.need : null }
}

export const puntLanding = (settings: Settings, ballOn: number) => {
  const spot = ballOn + settings.puntYards
  return spot >= 100
    ? { touchback: true, receiverSpot: settings.touchbackSpot }
    : { touchback: false, receiverSpot: 100 - spot }
}

// ---------- Resolving a play ----------

function baseRecord(state: GameState, kind: PlayRecord['kind']): PlayRecord {
  const offense = state.possession
  return {
    index: state.log.length,
    kind,
    phase: state.phase === 'shootout' ? 'shootout' : 'regular',
    driveIndex: state.drives.length - 1,
    offense,
    defense: other(offense),
    down: state.down,
    distance: state.lineToGain - state.ballOn,
    goal: state.lineToGain >= 100,
    ballOn: state.ballOn,
    result: 'gain',
    yards: 0,
    bigPlay: false,
    touchdown: false,
    safety: false,
    firstDown: false,
    turnover: false,
    turnoverOnDowns: false,
    fourthDownTry: false,
    fourthDownConverted: false,
    points: null,
    headline: '',
    detail: '',
    reminders: [],
    momentumChanges: [],
    momentumAfter: [0, 0],
    scoreAfter: [0, 0],
  }
}

/** "Cyclones ball at their 30." Only said if the game goes on (it may have just ended). */
function handOver(setup: GameSetup, state: GameState, rec: PlayRecord, team: Side, spot: number, text: string): void {
  startDrive(setup, state, team, spot)
  rec.detail = state.phase === 'regular' ? text : rec.detail
}

function finishDrive(state: GameState, result: DriveResult): void {
  const drive = state.drives[state.drives.length - 1]
  if (drive && drive.result === 'In progress') drive.result = result
}

function countPlay(state: GameState, yards: number): void {
  const drive = state.drives[state.drives.length - 1]
  if (drive && state.phase === 'regular') {
    drive.plays += 1
    drive.yards += yards
  }
}

function assertPlayable(state: GameState, kickoff = false): void {
  if (state.phase === 'over') throw new Error('The game is over')
  if (!kickoff && state.onside) throw new Error('Kick off first: onside kick or a normal kickoff')
}

const yardsWord = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} yard${Math.abs(n) === 1 ? '' : 's'}`

/** Works out a play without saving it: the totals, the result and the new state. */
export interface PlayTotals {
  offCard: CardEval | null
  defCard: CardEval | null
  op: SideParts
  dp: SideParts
  winner: 'offense' | 'defense' | 'even'
  cancelled: boolean
}

/**
 * Cards, matchup and both totals for a play, without changing anything. resolvePlay uses this, and so does
 * the computer coach, so they can never disagree. Momentum is what each coach holds before the play.
 */
export function playTotals(setup: GameSetup, state: GameState, input: PlayInput): PlayTotals {
  const st = setup.settings
  const off = state.possession
  const def = other(off)
  const offTeam = setup.teams[off]
  const defTeam = setup.teams[def]

  // Players
  const offPick = findPlayer(offTeam, input.offensePickId)
  const defPick = findPlayer(defTeam, input.defensePickId)
  if (!offPick || !isEligible(offTeam, input.offenseCall, offPick)) throw new Error('Offense picked an ineligible Player')
  if (!defPick || !isEligible(defTeam, input.defenseCall, defPick)) throw new Error('Defense picked an ineligible Player')
  const offAnchor = anchorFor(offTeam, input.offenseCall)
  const defAnchor = anchorFor(defTeam, input.defenseCall)

  // Snap: cards work only if they fit the call and are paid for (with Momentum held before the play).
  const evalSide = (side: 'offense' | 'defense'): CardEval | null => {
    const team = side === 'offense' ? offTeam : defTeam
    const card = findCard(team, side === 'offense' ? input.offenseCardId : input.defenseCardId)
    if (!card) return null
    return evaluateCard(card, side, {
      myCall: side === 'offense' ? input.offenseCall : input.defenseCall,
      oppCall: side === 'offense' ? input.defenseCall : input.offenseCall,
      momentum: state.momentum[side === 'offense' ? off : def],
      offenseTeam: offTeam,
      offensePickSlot: input.offenseCall === 'RUN' ? offPick.slot : undefined,
      offensePickId: offPick.id,
      defensePickCover: ratingFor(defPick, 'COVER'),
    })
  }
  const offCard = evalSide('offense')
  const defCard = evalSide('defense')

  // Matchup
  const winner = rookie.matchup[input.offenseCall][input.defenseCall]
  // Stunt / Fire Zone take away the offense's whole bonus; WR Reverse takes away RUN STOP's.
  const cancelled = (winner === 'offense' && !!defCard?.cancelOffenseMatchup) ||
    (winner === 'defense' && !!offCard?.cancelDefenseMatchup)
  const offMatch = winner === 'offense' && !cancelled ? st.matchupBonus : 0
  const defMatch = winner === 'defense' && !cancelled ? st.matchupBonus : 0

  const parts = (
    team: Side, call: SideParts['call'], die: number, anchor: typeof offAnchor, pick: typeof offPick,
    matchup: number, card: number, pickKey?: RatingKey,
  ): SideParts => {
    const anchorRating = ratingFor(anchor, call)
    const pickRating = ratingFor(pick, pickKey ?? call)
    return {
      team, call, die,
      anchor: { id: anchor?.id ?? null, name: anchor?.name ?? '(none)', rating: anchorRating },
      pick: { id: pick!.id, name: pick!.name, rating: pickRating, ...(pickKey ? { key: pickKey } : {}) },
      matchup, card,
      total: die + anchorRating + pickRating + matchup + card,
    }
  }
  const op = parts(off, input.offenseCall, input.offenseDie, offAnchor, offPick, offMatch, offCard?.bonus ?? 0,
    offCard?.status === 'worked' ? offCard.pickRatingKey : undefined)
  const dp = parts(def, input.defenseCall, input.defenseDie, defAnchor, defPick, defMatch, defCard?.bonus ?? 0)
  return { offCard, defCard, op, dp, winner, cancelled }
}

export function resolvePlay(setup: GameSetup, prev: GameState, input: PlayInput): { state: GameState; record: PlayRecord } {
  assertPlayable(prev)
  const st = setup.settings
  const state = clone(prev)
  state.notices = []
  const rec = baseRecord(state, 'play')
  const off = rec.offense
  const def = rec.defense
  const defTeam = setup.teams[def]
  const mc = rec.momentumChanges

  for (const die of [input.offenseDie, input.defenseDie]) {
    if (!Number.isInteger(die) || die < 1 || die > 6) throw new Error(`Bad die: ${die}`)
  }

  const { offCard, defCard, op, dp, winner, cancelled } = playTotals(setup, state, input)
  for (const [c, side] of [[offCard, off], [defCard, def]] as const) {
    if (c && c.status === 'worked' && c.cost > 0) {
      state.momentum[side] -= c.cost
      state.spent[side] += c.cost
      mc.push({ team: side, amount: -c.cost, reason: `Paid for ${c.name}`, wasted: 0 })
    }
  }
  const margin = op.total - dp.total
  const doubles = input.offenseDie === input.defenseDie

  Object.assign(rec, {
    offenseParts: op, defenseParts: dp, matchupWinner: winner, matchupCancelled: cancelled,
    offenseCard: offCard ? stripEval(offCard) : null, defenseCard: defCard ? stripEval(defCard) : null,
    offenseDeadHand: !!input.offenseDeadHand, defenseDeadHand: !!input.defenseDeadHand,
    margin, doubles,
  })

  // Result chart
  const outcome = outcomeFor(input.offenseCall, margin)
  let yards = 0
  let kind: PlayRecord['result'] = 'gain'
  if (outcome.kind === 'gain') {
    yards = outcome.yards
  } else if (outcome.kind === 'fumble') {
    kind = 'fumble'
  } else if (outcome.kind === 'interception') {
    kind = 'interception'
  } else if (outcome.kind === 'incomplete') {
    kind = 'incomplete'
  } else if (input.defenseCall === 'BLITZ') {
    kind = 'sack'
    yards = outcome.yards
  } else {
    kind = 'incomplete'
  }

  // Doubles
  if (doubles && margin >= st.doublesWinBy && kind === 'gain' && yards > 0) {
    rec.bigPlay = true
    yards *= 2
    changeMomentum(state, st, off, st.momentumBigPlay, 'BIG PLAY', mc)
  }
  if (doubles && margin <= -st.doublesWinBy) {
    changeMomentum(state, st, def, st.momentumDefenseDoubles, 'Defense doubles', mc)
  }
  if (kind === 'sack') changeMomentum(state, st, def, st.momentumSack, 'Sack', mc)

  // Card after-effects
  if (defCard?.status === 'worked') {
    const card = findCard(defTeam, defCard.cardId)!
    if (card.effect.kind === 'avalanche' && -margin >= card.effect.winBy) {
      changeMomentum(state, st, off, -card.effect.drain, `${card.name}`, mc)
    }
    if (card.effect.kind === 'safetyOverTop' && margin < 0) {
      rec.reminders.push(`${setup.teams[def].short}: ${card.name} won the play, draw a card!`)
    }
  }

  rec.result = kind
  rec.yards = yards
  // Strip Sack: a sack is also a fumble; the defense takes over where the sack ended.
  // (A sack that ends in the offense's end zone is still a safety: 2 points, and the defense gets the ball anyway.)
  const strip = kind === 'sack' && defCard?.status === 'worked' && findCard(defTeam, defCard.cardId)?.effect.kind === 'stripSack' &&
    (state.phase === 'shootout' || state.ballOn + yards > 0)
  if (strip) rec.stripSack = true
  const isTurnover = kind === 'fumble' || kind === 'interception' || strip

  if (state.phase === 'shootout') {
    resolveShootout(setup, state, rec, isTurnover)
  } else {
    moveBall(setup, state, rec, isTurnover)
  }

  rec.headline = rec.headline || headlineFor(rec)
  setCall(setup, rec)
  rec.momentumAfter = [...state.momentum] as [number, number]
  rec.scoreAfter = [...state.score] as [number, number]
  state.log.push(rec)
  return { state, record: rec }
}

const stripEval = ({ cancelOffenseMatchup: _c, cancelDefenseMatchup: _d, pickRatingKey: _k, pickRule: _p, ...use }: CardEval): CardUse => use

function setCall(setup: GameSetup, rec: PlayRecord): void {
  const call = playCall(setup, rec)
  if (call) rec.call = call
}

function headlineFor(rec: PlayRecord): string {
  const big = rec.bigPlay ? 'BIG PLAY! ' : ''
  if (rec.touchdown) return `${big}TOUCHDOWN!`
  if (rec.safety) return 'SAFETY!'
  if (rec.result === 'interception') return 'Picked off!'
  if (rec.result === 'fumble') return 'FUMBLE!'
  if (rec.stripSack) return 'STRIP SACK! The ball comes loose!'
  if (rec.result === 'sack') return 'SACK!'
  if (rec.turnoverOnDowns) return 'Stopped on 4th down!'
  if (rec.result === 'incomplete') return 'Incomplete'
  if (rec.firstDown) return `${big}First down! ${yardsWord(rec.yards)}!`
  return `${big}${yardsWord(rec.yards)}${rec.bigPlay ? '!' : ''}`
}

function moveBall(setup: GameSetup, state: GameState, rec: PlayRecord, isTurnover: boolean): void {
  const st = setup.settings
  const off = rec.offense
  const def = rec.defense
  const mc = rec.momentumChanges
  const fourth = state.down === 4
  rec.fourthDownTry = fourth

  if (isTurnover) {
    rec.turnover = true
    // A strip sack loses the sack yards first; fumbles and interceptions change hands at the spot.
    const lost = rec.stripSack ? rec.yards : 0
    countPlay(state, lost)
    changeMomentum(state, st, def, st.momentumTurnover, 'Forced turnover', mc)
    finishDrive(state, 'Turnover')
    handOver(setup, state, rec, def, 100 - (state.ballOn + lost), `${setup.teams[def].short} ball at the spot.`)
    return
  }

  const newSpot = state.ballOn + rec.yards
  countPlay(state, rec.yards)

  if (newSpot >= 100) {
    rec.touchdown = true
    rec.yards = 100 - state.ballOn // yards that count are the yards to the goal line
    score(state, rec, off, st.touchdownPoints)
    if (fourth) {
      rec.fourthDownConverted = true
      changeMomentum(state, st, off, st.momentumFourthDown, '4th-down conversion', mc)
    }
    finishDrive(state, 'Touchdown')
    rec.detail = `${setup.teams[off].short} +${st.touchdownPoints}`
    kickoffAfterTouchdown(setup, state, off)
    return
  }
  if (newSpot <= 0) {
    rec.safety = true
    score(state, rec, def, st.safetyPoints)
    finishDrive(state, 'Safety')
    rec.detail = `${setup.teams[def].short} +${st.safetyPoints} and gets the ball.`
    startDrive(setup, state, def, st.startSpot)
    return
  }
  if (newSpot >= state.lineToGain) {
    rec.firstDown = true
    if (fourth) {
      rec.fourthDownConverted = true
      changeMomentum(state, st, off, st.momentumFourthDown, '4th-down conversion', mc)
    }
    state.ballOn = newSpot
    state.down = 1
    state.lineToGain = Math.min(100, newSpot + 10)
    return
  }
  if (fourth) {
    rec.turnoverOnDowns = true
    changeMomentum(state, st, def, st.momentumFourthDown, '4th-down stop', mc)
    finishDrive(state, 'Downs')
    handOver(setup, state, rec, def, 100 - newSpot, `${setup.teams[def].short} ball at the spot.`)
    return
  }
  state.ballOn = newSpot
  state.down += 1
}

function score(state: GameState, rec: PlayRecord, team: Side, points: number): void {
  state.score[team] += points
  rec.points = { team, points }
}

function resolveShootout(setup: GameSetup, state: GameState, rec: PlayRecord, isTurnover: boolean): void {
  const so = state.shootout!
  const off = rec.offense
  const scored = !isTurnover && state.ballOn + rec.yards >= 100
  rec.turnover = isTurnover
  if (scored) {
    rec.touchdown = true
    rec.yards = 100 - state.ballOn
  }
  so.made[off].push(scored)
  rec.detail = scored ? `${setup.teams[off].short} score in the shootout!` : `No score for ${setup.teams[off].short}.`
  const second = other(so.first)
  if (so.made[0].length === so.made[1].length) {
    const round = so.made[0].length - 1
    const a = so.made[0][round]
    const b = so.made[1][round]
    if (a !== b) {
      state.phase = 'over'
      state.winner = a ? 0 : 1
      state.endReason = 'shootout'
      return
    }
    state.notices.push('Still tied: another shootout round!')
    setShootoutSnap(setup, state, so.first)
  } else {
    setShootoutSnap(setup, state, second)
  }
}

// ---------- 4th-down kicks ----------

export function resolvePunt(setup: GameSetup, prev: GameState): { state: GameState; record: PlayRecord } {
  assertPlayable(prev)
  if (prev.phase !== 'regular') throw new Error('No punting in a shootout')
  const st = setup.settings
  const state = clone(prev)
  state.notices = []
  const rec = baseRecord(state, 'punt')
  const land = puntLanding(st, state.ballOn)
  rec.result = land.touchback ? 'touchback' : 'punt'
  rec.headline = land.touchback ? 'Punt: touchback!' : 'PUNT!'
  countPlay(state, 0)
  finishDrive(state, 'Punt')
  handOver(setup, state, rec, rec.defense, land.receiverSpot, `${setup.teams[rec.defense].short} ball at their ${land.receiverSpot}.`)
  setCall(setup, rec)
  rec.momentumAfter = [...state.momentum] as [number, number]
  rec.scoreAfter = [...state.score] as [number, number]
  state.log.push(rec)
  return { state, record: rec }
}

export function resolveFieldGoal(setup: GameSetup, prev: GameState, die: number): { state: GameState; record: PlayRecord } {
  assertPlayable(prev)
  if (prev.phase !== 'regular') throw new Error('No field goals in a shootout')
  if (!Number.isInteger(die) || die < 1 || die > 6) throw new Error(`Bad die: ${die}`)
  const st = setup.settings
  const state = clone(prev)
  state.notices = []
  const rec = baseRecord(state, 'fieldGoal')
  const { distance, need } = fieldGoalInfo(st, state.ballOn)
  if (need === null) throw new Error(`A ${distance}-yard field goal is not allowed`)
  const kicker = kickerFor(setup.teams[rec.offense])
  const total = die + ratingFor(kicker, 'KICK')
  Object.assign(rec, { kickDie: die, kickTotal: total, kickNeed: need, kickDistance: distance })
  if (kicker) rec.kicker = { id: kicker.id, name: kicker.name }
  countPlay(state, 0)
  if (total >= need) {
    rec.result = 'fgGood'
    score(state, rec, rec.offense, st.fieldGoalPoints)
    rec.headline = `FIELD GOAL! It's good from ${distance}!`
    rec.detail = `${setup.teams[rec.offense].short} +${st.fieldGoalPoints}`
    finishDrive(state, 'Field goal')
    startDrive(setup, state, rec.defense, st.startSpot)
  } else {
    rec.result = 'fgMiss'
    rec.headline = 'No good! Field goal missed.'
    finishDrive(state, 'Missed FG')
    handOver(setup, state, rec, rec.defense, 100 - state.ballOn, `${setup.teams[rec.defense].short} ball at the spot.`)
  }
  setCall(setup, rec)
  rec.momentumAfter = [...state.momentum] as [number, number]
  rec.scoreAfter = [...state.score] as [number, number]
  state.log.push(rec)
  return { state, record: rec }
}

/**
 * The kickoff after a touchdown when an onside kick was possible. A normal kickoff gives the other team its drive
 * from the usual spot. An onside try rolls one die: a 6 (ONSIDE.need) keeps the ball at the 50 with an extra drive;
 * 1-5 gives the other team its normal drive at the kicking team's 45.
 */
export function resolveKickoff(setup: GameSetup, prev: GameState, onside: boolean, die?: number): { state: GameState; record: PlayRecord } {
  assertPlayable(prev, true)
  const pending = prev.onside
  if (!pending) throw new Error('No kickoff choice right now')
  const state = clone(prev)
  state.notices = []
  state.onside = null
  state.possession = pending.team
  const kicker = pending.team
  const receiver = other(kicker)
  const rec = baseRecord(state, 'kickoff')
  const K = setup.teams[kicker]
  const R = setup.teams[receiver]
  if (!onside) {
    rec.result = 'kickoff'
    rec.headline = 'Kickoff!'
    startDrive(setup, state, receiver, setup.settings.startSpot)
    if (state.phase === 'regular') rec.detail = `${R.short} ball at their ${setup.settings.startSpot}.`
  } else {
    if (die === undefined || !Number.isInteger(die) || die < 1 || die > 6) throw new Error(`Bad die: ${die}`)
    state.onsideUsed[kicker] = true
    Object.assign(rec, { kickDie: die, kickTotal: die, kickNeed: ONSIDE.need })
    if (die >= ONSIDE.need) {
      rec.result = 'onsideGood'
      rec.headline = `ONSIDE KICK… RECOVERED by the ${K.name}!`
      startDrive(setup, state, kicker, ONSIDE.recoverSpot, true)
      rec.detail = `${K.short} ball at the 50: an extra drive!`
    } else {
      rec.result = 'onsideMiss'
      rec.headline = `ONSIDE KICK… the ${R.name} recover it.`
      startDrive(setup, state, receiver, ONSIDE.missSpot)
      if (state.phase === 'regular') rec.detail = `${R.short} ball at the ${K.short} ${100 - ONSIDE.missSpot}.`
    }
  }
  setCall(setup, rec)
  rec.momentumAfter = [...state.momentum] as [number, number]
  rec.scoreAfter = [...state.score] as [number, number]
  state.log.push(rec)
  return { state, record: rec }
}

// ---------- Actions ----------

export function applyAction(setup: GameSetup, state: GameState, action: Action): GameState {
  let res
  if (action.type === 'play') res = resolvePlay(setup, state, action.input)
  else if (action.type === 'punt') res = resolvePunt(setup, state)
  else if (action.type === 'kickoff') res = resolveKickoff(setup, state, action.onside, action.die)
  else res = resolveFieldGoal(setup, state, action.die)
  if (action.at !== undefined) res.record.at = action.at
  return res.state
}

export function replay(setup: GameSetup, actions: Action[]): GameState {
  let state = initialState(setup)
  for (const a of actions) state = applyAction(setup, state, a)
  return state
}

// ---------- Display helpers ----------

/** "Hawks 32" / "Cyclones 40" / "50" */
export function ballSpotLabel(setup: GameSetup, state: GameState): string {
  const off = state.possession
  if (state.ballOn === 50) return '50'
  if (state.ballOn < 50) return `${setup.teams[off].short} ${state.ballOn}`
  return `${setup.teams[other(off)].short} ${100 - state.ballOn}`
}

export function downLabel(state: GameState): string {
  const ord = ['', '1st', '2nd', '3rd', '4th'][state.down] ?? `${state.down}th`
  const dist = state.lineToGain >= 100 ? 'Goal' : String(state.lineToGain - state.ballOn)
  return `${ord} & ${dist}`
}
