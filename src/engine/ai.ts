// The computer coach.
//
// How it thinks:
// 1. For every call it could make (and every card in its hand that fits), against each of the other coach's
//    3 calls, it works out the expected value of the play from the real rules: the same totals as resolvePlay
//    (ratings, matchup bonus, cards), every pair of dice, the Result chart, doubles, and where that leaves the
//    ball (down, distance, field position, scores and turnovers). The other coach is assumed to play no card.
// 2. Normal: it solves that small game (its options × their 3 calls) for the mix the other side can't exploit,
//    and picks from the mix. Easy: leans on its best-rated call and is predictable. Hard: also leans against the
//    other coach's habits, from the calls they've already made.
// 3. After the calls are revealed it picks the playmaker that gives it the best margin (that's how card
//    requirements like Jump Ball, WR Reverse, RB Screen and QB Power are respected).
//
// It never sees the other coach's call: decideCall only gets the game so far (setup + state), and the app asks
// it before the kid picks.

import type { Call, Card, DefenseCall, OffenseCall, Team } from '../rules/types'
import { fieldGoalInfo, findCard, other, outcomeFor, playTotals, puntLanding } from './game'
import { DEFENSE_CALLS, OFFENSE_CALLS, anchorFor, kickerFor, pickerList, ratingFor } from './lineup'
import type { Action, GameSetup, GameState, PlayInput, Side } from './types'
import { handCards, isDeadHand } from './hands'

export type Difficulty = 'easy' | 'normal' | 'hard'

export interface ComputerCoach {
  difficulty: Difficulty
  /** shuffles its deck and drives its choices; saved with the game so a refresh never changes a decision */
  seed: number
}

// ---------- seeded random numbers ----------

export type Rng = () => number

/** Small, fast, seeded random number generator (mulberry32). */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A seed made from several numbers (so each decision gets its own, repeatable stream). */
export function mixSeed(...parts: number[]): number {
  let h = 2166136261
  for (const p of parts) {
    h ^= p >>> 0
    h = Math.imul(h, 16777619)
    h ^= h >>> 13
  }
  return h >>> 0
}

export const rollDie = (rng: Rng) => 1 + Math.floor(rng() * 6)

// ---------- the computer's hand ----------

/** The deck as card ids, one per copy, shuffled by the seed. */
export function deckOrder(team: Team, seed: number): string[] {
  const ids = team.cards.flatMap((c) => Array.from({ length: c.copies }, () => c.id))
  const rng = makeRng(seed)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  return ids
}

/**
 * The computer's hand right now: its own real hand (see hands.ts). It only ever looks at its own side's hand.
 */
export function computerHand(setup: GameSetup, state: GameState, side: Side): Card[] {
  if (!setup.computer?.[side]) return [] // never the person's hand
  return handCards(setup, state, side)
}

// ---------- what a play is worth ----------

/** Rough expected points for the team with the ball (spot = yards from its own goal). */
export function expectedPoints(spot: number, down = 1, toGo = 10): number {
  const s = Math.min(99, Math.max(1, spot)) / 100
  return 6.2 * Math.pow(s, 1.4) - 0.45 * (down - 1) - 0.05 * Math.max(0, toGo - 3)
}

/** Value to the offense of one result (margin + doubles) from this spot. */
export function outcomeValue(
  setup: GameSetup, state: GameState, offCall: OffenseCall, defCall: DefenseCall, margin: number, doubles: boolean, strip = false,
): number {
  const st = setup.settings
  const out = outcomeFor(offCall, margin)
  let kind: 'gain' | 'turnover' | 'incomplete' = 'gain'
  let yards = 0
  if (out.kind === 'gain') yards = out.yards
  else if (out.kind === 'fumble' || out.kind === 'interception') kind = 'turnover'
  else if (out.kind === 'incomplete') kind = 'incomplete'
  else if (defCall === 'BLITZ') {
    yards = out.yards
    // Strip Sack: the sack is also a turnover where it ends (in the end zone it's still a safety).
    if (strip && state.phase === 'shootout') return 0
    if (strip && state.ballOn + yards > 0) return -expectedPoints(100 - (state.ballOn + yards))
  } else kind = 'incomplete'
  if (doubles && margin >= st.doublesWinBy && kind === 'gain' && yards > 0) yards *= 2

  if (state.phase === 'shootout') return kind !== 'turnover' && state.ballOn + yards >= 100 ? 1 : 0

  const kickoff = expectedPoints(st.startSpot)
  if (kind === 'turnover') return -expectedPoints(100 - state.ballOn)
  const spot = state.ballOn + yards
  if (spot >= 100) return st.touchdownPoints - kickoff
  if (spot <= 0) return -st.safetyPoints - kickoff
  if (spot >= state.lineToGain) return expectedPoints(spot, 1, Math.min(10, 100 - spot))
  if (state.down === 4) return -expectedPoints(100 - spot)
  return expectedPoints(spot, state.down + 1, state.lineToGain - spot)
}

/** Average over all 36 dice pairs. Every non-doubles roll with the same difference gives the same margin. */
export function playValue(setup: GameSetup, state: GameState, offCall: OffenseCall, defCall: DefenseCall, headStart: number, strip = false): number {
  let v = 6 * outcomeValue(setup, state, offCall, defCall, headStart, true, strip)
  for (let d = 1; d <= 5; d++) {
    v += (6 - d) * outcomeValue(setup, state, offCall, defCall, headStart + d, false, strip)
    v += (6 - d) * outcomeValue(setup, state, offCall, defCall, headStart - d, false, strip)
  }
  return v / 36
}

/** Momentum has value later: a card's cost counts against it a little. */
const MOMENTUM_VALUE = 0.35

// ---------- choosing ----------

export interface Option {
  call: Call
  cardId: string | null
}

export interface CallDecision {
  call: Call
  cardId: string | null
  /** true when no card in its hand fits the call (the computer's "dead hand") */
  deadHand: boolean
  /** the options it chose between and how often it picks each (for tests and the curious) */
  options: Option[]
  mix: number[]
}

const callsFor = (role: 'offense' | 'defense'): readonly Call[] => (role === 'offense' ? OFFENSE_CALLS : DEFENSE_CALLS)

/** A full play input with these choices; the dice are 1–1, so totals minus 1 = totals before the dice. */
function inputFor(state: GameState, me: Side, myCall: Call, myCard: string | null, myPick: string, oppCall: Call, oppCard: string | null, oppPick: string): PlayInput {
  const off = state.possession === me
  return {
    offenseCall: (off ? myCall : oppCall) as OffenseCall,
    defenseCall: (off ? oppCall : myCall) as DefenseCall,
    offenseCardId: off ? myCard : oppCard,
    defenseCardId: off ? oppCard : myCard,
    offensePickId: off ? myPick : oppPick,
    defensePickId: off ? oppPick : myPick,
    offenseDie: 1,
    defenseDie: 1,
  }
}

/** Head start for the offense (totals before the dice). */
const headStartOf = (setup: GameSetup, state: GameState, input: PlayInput) => {
  const t = playTotals(setup, state, input)
  return { headStart: t.op.total - t.dp.total, t }
}

/** The other coach's best-rated legal Player for a call (used when we can't know their pick yet). */
const bestRated = (team: Team, call: Call) => pickerList(team, call)[0]?.player.id ?? ''

/**
 * The computer's best playmaker: the legal Player that gives it the best margin with its card
 * (so Jump Ball goes to the TE, WR Reverse to a WR, and so on).
 */
export function bestPick(
  setup: GameSetup, state: GameState, me: Side, myCall: Call, myCard: string | null,
  oppCall: Call, oppCard: string | null, oppPick?: string,
): string {
  const myTeam = setup.teams[me]
  const oppTeam = setup.teams[other(me)]
  const opp = oppPick ?? bestRated(oppTeam, oppCall)
  const sign = state.possession === me ? 1 : -1
  // Once a card is committed, it picks a Player the card works with (Jump Ball → TE, WR Reverse → a WR, ...),
  // best margin first. Only if no Player can make the card work does it just take the best margin.
  let best = ''
  let bestScore = -Infinity
  for (const { player } of pickerList(myTeam, myCall)) {
    const { headStart, t } = headStartOf(setup, state, inputFor(state, me, myCall, myCard, player.id, oppCall, oppCard, opp))
    const myCardEval = state.possession === me ? t.offCard : t.defCard
    const score = sign * headStart + (myCardEval?.status === 'worked' ? 1000 : 0)
    if (score > bestScore) {
      bestScore = score
      best = player.id
    }
  }
  return best
}

/** Payoff table for the computer: rows = its options, columns = the other coach's calls (no card, best Player). */
export function payoffTable(setup: GameSetup, state: GameState, me: Side): { options: Option[]; oppCalls: readonly Call[]; table: number[][] } {
  const role = state.possession === me ? 'offense' : 'defense'
  const myCalls = callsFor(role)
  const oppCalls = callsFor(role === 'offense' ? 'defense' : 'offense')
  const hand = computerHand(setup, state, me)
  const momentum = state.momentum[me]
  const options: Option[] = []
  for (const call of myCalls) {
    options.push({ call, cardId: null })
    const seen = new Set<string>()
    for (const c of hand) {
      if (seen.has(c.id) || c.side !== role || !c.useWith.includes(call) || c.cost > momentum) continue
      seen.add(c.id)
      options.push({ call, cardId: c.id })
    }
  }
  const oppTeam = setup.teams[other(me)]
  const memo = new Map<string, number>()
  const table = options.map((o) =>
    oppCalls.map((oc) => {
      const oppPick = bestRated(oppTeam, oc)
      const pick = bestPick(setup, state, me, o.call, o.cardId, oc, null, oppPick)
      const input = inputFor(state, me, o.call, o.cardId, pick, oc, null, oppPick)
      const { headStart, t } = headStartOf(setup, state, input)
      const strip = t.defCard?.status === 'worked' && findCard(setup.teams[state.possession === me ? other(me) : me], t.defCard.cardId)?.effect.kind === 'stripSack'
      const key = `${input.offenseCall}|${input.defenseCall}|${headStart}|${strip}`
      let v = memo.get(key)
      if (v === undefined) {
        v = playValue(setup, state, input.offenseCall, input.defenseCall, headStart, strip)
        memo.set(key, v)
      }
      const myCard = role === 'offense' ? t.offCard : t.defCard
      const cost = myCard?.status === 'worked' ? myCard.cost * MOMENTUM_VALUE : 0
      return (role === 'offense' ? v : -v) - cost
    }),
  )
  return { options, oppCalls, table }
}

// ---------- solving the little game ----------

/** Solve a small linear system (Gaussian elimination). Returns null if it has no single answer. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r
    if (Math.abs(m[p][c]) < 1e-12) return null
    ;[m[c], m[p]] = [m[p], m[c]]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = m[r][c] / m[c][c]
      for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k]
    }
  }
  return m.map((row, i) => row[n] / row[i])
}

function subsets(n: number, k: number): number[][] {
  const out: number[][] = []
  const rec = (start: number, acc: number[]) => {
    if (acc.length === k) return void out.push([...acc])
    for (let i = start; i < n; i++) rec(i + 1, [...acc, i])
  }
  rec(0, [])
  return out
}

/**
 * The row player's safest mix for a zero-sum game (rows maximize, columns minimize): the mix whose worst
 * case is as good as possible. Exact, by trying every small support (fine for a handful of rows × 3 columns).
 */
export function solveGame(table: number[][]): { mix: number[]; value: number } {
  const rows = table.length
  const cols = table[0].length
  const eps = 1e-9
  for (let k = 1; k <= Math.min(rows, cols); k++) {
    for (const R of subsets(rows, k)) {
      for (const C of subsets(cols, k)) {
        // Row mix x on R: every column in C gives the same value v; sum x = 1.
        const ax = [...C.map((c) => [...R.map((r) => table[r][c]), -1]), [...R.map(() => 1), 0]]
        const x = solve(ax, [...C.map(() => 0), 1])
        if (!x || x.slice(0, k).some((p) => p < -eps)) continue
        const v = x[k]
        // Column mix y on C: every row in R gives v; sum y = 1.
        const ay = [...R.map((r) => [...C.map((c) => table[r][c]), -1]), [...C.map(() => 1), 0]]
        const y = solve(ay, [...R.map(() => 0), 1])
        if (!y || y.slice(0, k).some((p) => p < -eps)) continue
        const mix = new Array(rows).fill(0)
        R.forEach((r, i) => (mix[r] = Math.max(0, x[i])))
        const colMix = new Array(cols).fill(0)
        C.forEach((c, i) => (colMix[c] = Math.max(0, y[i])))
        // Check: no column does better than v against x, no row does better than v against y.
        const colOk = table[0].every((_, c) => table.reduce((s, row, r) => s + mix[r] * row[c], 0) >= v - 1e-7)
        const rowOk = table.every((row) => row.reduce((s, val, c) => s + colMix[c] * val, 0) <= v + 1e-7)
        if (colOk && rowOk) return { mix: normalize(mix), value: v }
      }
    }
  }
  // Fallback (degenerate tables): fictitious play.
  return fictitious(table)
}

function fictitious(table: number[][]): { mix: number[]; value: number } {
  const rows = table.length
  const cols = table[0].length
  const rowCount = new Array(rows).fill(0)
  const colCount = new Array(cols).fill(0)
  let r = 0
  let c = 0
  for (let i = 0; i < 4000; i++) {
    rowCount[r] += 1
    colCount[c] += 1
    r = argmax(table.map((row) => row.reduce((s, v, j) => s + v * colCount[j], 0)))
    c = argmin(table[0].map((_, j) => table.reduce((s, row, k) => s + row[j] * rowCount[k], 0)))
  }
  const mix = normalize(rowCount)
  const value = Math.min(...table[0].map((_, j) => table.reduce((s, row, k) => s + row[j] * mix[k], 0)))
  return { mix, value }
}

const normalize = (xs: number[]) => {
  const s = xs.reduce((a, b) => a + b, 0)
  return s > 0 ? xs.map((x) => x / s) : xs.map(() => 1 / xs.length)
}
const argmax = (xs: number[]) => xs.reduce((best, x, i) => (x > xs[best] ? i : best), 0)
const argmin = (xs: number[]) => xs.reduce((best, x, i) => (x < xs[best] ? i : best), 0)

const pickFromMix = (mix: number[], rng: Rng): number => {
  let u = rng()
  for (let i = 0; i < mix.length; i++) {
    u -= mix[i]
    if (u <= 0) return i
  }
  return mix.length - 1
}

/** The other coach's past calls in this role (completed plays only), RUN/SHORT/DEEP or RUN STOP/BLITZ/COVER order. */
export function opponentHabits(state: GameState, me: Side): number[] {
  const oppOnOffense = state.possession !== me
  const calls = callsFor(oppOnOffense ? 'offense' : 'defense')
  const counts = calls.map(() => 0)
  for (const r of state.log) {
    if (r.kind !== 'play' || !r.offenseParts || !r.defenseParts) continue
    const parts = oppOnOffense ? (r.offense !== me ? r.offenseParts : null) : (r.defense !== me ? r.defenseParts : null)
    if (parts) counts[calls.indexOf(parts.call)] += 1
  }
  return counts
}

/** The computer's secret call and card. Uses only the game so far: it can't know the other coach's call. */
export function decideCall(setup: GameSetup, state: GameState, me: Side, rng: Rng): CallDecision {
  const coach = setup.computer?.[me]
  const difficulty: Difficulty = coach?.difficulty ?? 'normal'
  const { options, table } = payoffTable(setup, state, me)
  let mix: number[]

  if (difficulty === 'easy') {
    // Predictable: its best-rated call (anchor + best Player) 60% of the time, the others 20% each.
    const role = state.possession === me ? 'offense' : 'defense'
    const team = setup.teams[me]
    const calls = callsFor(role)
    const rated = calls.map((c) => {
      return ratingFor(anchorFor(team, c), c) + (pickerList(team, c)[0]?.rating ?? 0)
    })
    const favorite = calls[argmax(rated)]
    // Within a call, Easy plays its best card option (or none).
    mix = options.map(() => 0)
    for (const call of calls) {
      const rowsForCall = options.map((o, i) => (o.call === call ? i : -1)).filter((i) => i >= 0)
      const bestRow = rowsForCall.reduce((b, i) => (avgRow(table[i]) > avgRow(table[b]) ? i : b), rowsForCall[0])
      mix[bestRow] = call === favorite ? 0.6 : 0.2
    }
  } else {
    mix = solveGame(table).mix
    if (difficulty === 'hard') {
      const habits = opponentHabits(state, me)
      const n = habits.reduce((a, b) => a + b, 0)
      if (n >= 3) {
        // Lean against their habits: best answer to what they usually call, blended with the safe mix.
        const guess = habits.map((h) => (h + 1) / (n + habits.length))
        const br = argmax(table.map((row) => row.reduce((s, v, j) => s + v * guess[j], 0)))
        const w = Math.min(0.5, n / 12)
        mix = mix.map((p, i) => (1 - w) * p + (i === br ? w : 0))
      }
    }
  }

  const chosen = options[pickFromMix(mix, rng)]
  const role = state.possession === me ? 'offense' : 'defense'
  // Dead hand: it has cards, but none fit its call (an empty hand isn't a dead hand).
  const dead = !chosen.cardId && isDeadHand(computerHand(setup, state, me), role, chosen.call)
  return { call: chosen.call, cardId: chosen.cardId, deadHand: dead, options, mix }
}

const avgRow = (row: number[]) => row.reduce((a, b) => a + b, 0) / row.length

// ---------- 4th down ----------

export type FourthDownChoice = 'go' | 'punt' | 'fieldGoal'

export function decideFourthDown(setup: GameSetup, state: GameState): FourthDownChoice {
  const st = setup.settings
  const me = state.possession
  const coach = setup.computer?.[me]
  const fg = fieldGoalInfo(st, state.ballOn)
  const kick = ratingFor(kickerFor(setup.teams[me]), 'KICK')
  const pMake = fg.need === null ? 0 : [1, 2, 3, 4, 5, 6].filter((d) => d + kick >= fg.need!).length / 6

  // Last drive of the game: never punt; kick only if 3 points is enough.
  const finalDrive = state.drivesStarted[0] + state.drivesStarted[1] >= st.drivesPerTeam * 2
  const behind = state.score[other(me)] - state.score[me]
  if (finalDrive && behind >= 0) {
    if (fg.need !== null && behind <= st.fieldGoalPoints && behind > 0 && pMake >= 0.5) return 'fieldGoal'
    return 'go'
  }

  if (coach?.difficulty === 'easy') {
    if (fg.need !== null && pMake >= 0.66) return 'fieldGoal'
    if (state.lineToGain - state.ballOn <= 2 || state.ballOn >= 60) return 'go'
    return 'punt'
  }

  const kickoff = expectedPoints(st.startSpot)
  const go = solveGame(payoffTable(setup, state, me).table).value
  const punt = -expectedPoints(puntLanding(st, state.ballOn).receiverSpot)
  const fieldGoal = fg.need === null ? -Infinity : pMake * (st.fieldGoalPoints - kickoff) + (1 - pMake) * -expectedPoints(100 - state.ballOn)
  if (fieldGoal >= go && fieldGoal >= punt) return 'fieldGoal'
  return punt > go ? 'punt' : 'go'
}

// ---------- a whole play, for computer vs computer and the Lab ----------

/** Seeded stream for one decision: same game + same moment = same choice (a refresh can't change it). */
export const decisionRng = (setup: GameSetup, state: GameState, side: Side, salt: number) =>
  makeRng(mixSeed(setup.computer?.[side]?.seed ?? 1, state.log.length, side, salt))

/** Both coaches are computers: make the next action (4th-down choice, or a full play with dice). */
/**
 * The computer's onside choice after its touchdown (still behind). It tries only when it's late: it has no regular
 * drive left, or one left and needs more than a touchdown. Otherwise it kicks deep (a miss gives the ball away at its 45).
 */
export function decideOnside(setup: GameSetup, state: GameState): boolean {
  const me = state.onside?.team ?? state.possession
  const st = setup.settings
  const left = st.drivesPerTeam - state.drivesStarted[me]
  const behind = state.score[other(me)] - state.score[me]
  return left <= 0 || (left <= 1 && behind > st.touchdownPoints)
}

export function autoAction(setup: GameSetup, state: GameState): Action {
  const off = state.possession
  const def = other(off)
  if (state.onside) {
    const me = state.onside.team
    return decideOnside(setup, state)
      ? { type: 'kickoff', onside: true, die: rollDie(decisionRng(setup, state, me, 11)) }
      : { type: 'kickoff', onside: false }
  }
  if (state.phase === 'regular' && state.down === 4) {
    const choice = decideFourthDown(setup, state)
    if (choice === 'punt') return { type: 'punt' }
    if (choice === 'fieldGoal') return { type: 'fieldGoal', die: rollDie(decisionRng(setup, state, off, 7)) }
  }
  const o = decideCall(setup, state, off, decisionRng(setup, state, off, 1))
  const d = decideCall(setup, state, def, decisionRng(setup, state, def, 1))
  const offensePickId = bestPick(setup, state, off, o.call, o.cardId, d.call, d.cardId)
  const defensePickId = bestPick(setup, state, def, d.call, d.cardId, o.call, o.cardId)
  return {
    type: 'play',
    input: {
      offenseCall: o.call as OffenseCall, defenseCall: d.call as DefenseCall,
      offenseCardId: o.cardId, defenseCardId: d.cardId,
      offenseDeadHand: o.deadHand, defenseDeadHand: d.deadHand,
      offensePickId, defensePickId,
      offenseDie: rollDie(decisionRng(setup, state, off, 3)),
      defenseDie: rollDie(decisionRng(setup, state, def, 3)),
    },
  }
}
