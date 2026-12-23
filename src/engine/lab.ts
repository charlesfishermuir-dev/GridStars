// The Lab: play many computer-vs-computer games (both Normal) with the current Settings, and add up the results.
// Same seed + same teams + same settings = the same results, every time.

import { rookie } from '../rules/rookie-v0.3.1'
import type { Settings, Team } from '../rules/types'
import { autoAction, makeRng, mixSeed } from './ai'
import { applyAction, initialState } from './game'
import { toCsv } from './playtest'
import type { GameSetup, GameState, Side } from './types'

export interface LabOptions {
  teams: [Team, Team]
  settings: Settings
  games: number
  seed: number
}

const OFF = ['RUN', 'SHORT', 'DEEP'] as const
const DEF = ['RUN STOP', 'BLITZ', 'COVER'] as const

export interface LabResult {
  games: number
  seed: number
  teams: [string, string]
  wins: [number, number]
  ties: number
  winPct: [number, number]
  avgScore: [number, number]
  shootoutPct: number
  avgPlaysPerDrive: number
  offenseMix: Record<string, number>
  defenseMix: Record<string, number>
  /** yards per scrimmage play by offense call */
  yardsPerPlay: Record<string, number>
  /** % of coach-snaps (2 per play) with a dead hand */
  deadHandPct: number
  /** cards played per game, per team */
  cardsPerGame: [number, number]
  avgPlaysPerGame: number
  /** onside kicks per team: tried and recovered (all games); games won by a team that recovered one */
  onsideTries: [number, number]
  onsideRecovered: [number, number]
  onsideComebacks: number
  /** the settings this run used */
  onsideKick: boolean
}

export function labSetup(o: LabOptions, game: number): GameSetup {
  const rng = makeRng(mixSeed(o.seed, game, 99))
  return {
    id: `lab-${o.seed}-${game}`,
    createdAt: '2026-01-01T00:00:00',
    rulesVersion: rookie.version,
    mode: rookie.mode,
    settings: structuredClone(o.settings),
    teams: [structuredClone(o.teams[0]), structuredClone(o.teams[1])],
    coaches: ['Computer', 'Computer'],
    testerGroup: 'Lab',
    iCoached: false,
    firstGame: false,
    coinWinner: rng() < 0.5 ? 0 : 1,
    coinChoice: 'receive',
    computer: [
      { difficulty: 'normal', seed: mixSeed(o.seed, game, 0) },
      { difficulty: 'normal', seed: mixSeed(o.seed, game, 1) },
    ],
    hands: { seed: mixSeed(o.seed, game, 2), start: 0 },
  }
}

/** Play one computer-vs-computer game to the end. */
export function simulateGame(setup: GameSetup): GameState {
  let state = initialState(setup)
  for (let i = 0; i < 1000 && state.phase !== 'over'; i++) state = applyAction(setup, state, autoAction(setup, state))
  if (state.phase !== 'over') throw new Error('Simulated game did not finish')
  return state
}

export function runLab(o: LabOptions, onProgress?: (done: number) => void): LabResult {
  const acc = newAcc()
  for (let g = 0; g < o.games; g++) {
    addGame(acc, simulateGame(labSetup(o, g)))
    onProgress?.(g + 1)
  }
  return finish(acc, o)
}

/** Run in small batches so the screen stays responsive. */
export async function runLabAsync(o: LabOptions, onProgress: (done: number) => void): Promise<LabResult> {
  const acc = newAcc()
  for (let g = 0; g < o.games; g++) {
    addGame(acc, simulateGame(labSetup(o, g)))
    if ((g + 1) % 5 === 0 || g + 1 === o.games) {
      onProgress(g + 1)
      await new Promise((r) => setTimeout(r, 0))
    }
  }
  return finish(acc, o)
}

interface Acc {
  games: number
  wins: [number, number]
  ties: number
  score: [number, number]
  shootouts: number
  drives: number
  drivePlays: number
  offenseMix: Record<string, number>
  defenseMix: Record<string, number>
  yards: Record<string, number>
  snaps: Record<string, number>
  coachSnaps: number
  deadHands: number
  cards: [number, number]
  plays: number
  onsideTries: [number, number]
  onsideRecovered: [number, number]
  onsideComebacks: number
}

const newAcc = (): Acc => ({
  games: 0, wins: [0, 0], ties: 0, score: [0, 0], shootouts: 0, drives: 0, drivePlays: 0,
  offenseMix: Object.fromEntries(OFF.map((c) => [c, 0])), defenseMix: Object.fromEntries(DEF.map((c) => [c, 0])),
  yards: Object.fromEntries(OFF.map((c) => [c, 0])), snaps: Object.fromEntries(OFF.map((c) => [c, 0])),
  coachSnaps: 0, deadHands: 0, cards: [0, 0], plays: 0,
  onsideTries: [0, 0], onsideRecovered: [0, 0], onsideComebacks: 0,
})

function addGame(a: Acc, s: GameState): void {
  a.games += 1
  if (s.winner === null) a.ties += 1
  else a.wins[s.winner] += 1
  a.score[0] += s.score[0]
  a.score[1] += s.score[1]
  if (s.endReason === 'shootout') a.shootouts += 1
  for (const d of s.drives) {
    a.drives += 1
    a.drivePlays += d.plays
  }
  const recovered = new Set<Side>()
  for (const r of s.log) {
    if (r.kind === 'kickoff' && r.result !== 'kickoff') {
      a.onsideTries[r.offense] += 1
      if (r.result === 'onsideGood') {
        a.onsideRecovered[r.offense] += 1
        recovered.add(r.offense)
      }
    }
  }
  if (s.winner !== null && recovered.has(s.winner)) a.onsideComebacks += 1
  for (const r of s.log) {
    if (r.kind !== 'play' || !r.offenseParts || !r.defenseParts) continue
    a.coachSnaps += 2
    if (r.offenseDeadHand) a.deadHands += 1
    if (r.defenseDeadHand) a.deadHands += 1
    if (r.offenseCard) a.cards[r.offense as Side] += 1
    if (r.defenseCard) a.cards[r.defense as Side] += 1
    if (r.phase !== 'regular') continue
    a.plays += 1
    a.offenseMix[r.offenseParts.call] += 1
    a.defenseMix[r.defenseParts.call] += 1
    a.snaps[r.offenseParts.call] += 1
    if (r.result === 'gain' || r.result === 'sack') a.yards[r.offenseParts.call] += r.yards
  }
}

const r1 = (n: number) => Math.round(n * 10) / 10
const pct = (n: number, d: number) => (d ? r1((n / d) * 100) : 0)

function finish(a: Acc, o: LabOptions): LabResult {
  const n = Math.max(1, a.games)
  const mixPct = (m: Record<string, number>) => {
    const t = Object.values(m).reduce((x, y) => x + y, 0)
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, pct(v, t)]))
  }
  return {
    games: a.games,
    seed: o.seed,
    teams: [o.teams[0].name, o.teams[1].name],
    wins: a.wins,
    ties: a.ties,
    winPct: [pct(a.wins[0], a.games), pct(a.wins[1], a.games)],
    avgScore: [r1(a.score[0] / n), r1(a.score[1] / n)],
    shootoutPct: pct(a.shootouts, a.games),
    avgPlaysPerDrive: a.drives ? r1(a.drivePlays / a.drives) : 0,
    offenseMix: mixPct(a.offenseMix),
    defenseMix: mixPct(a.defenseMix),
    yardsPerPlay: Object.fromEntries(OFF.map((c) => [c, a.snaps[c] ? r1(a.yards[c] / a.snaps[c]) : 0])),
    deadHandPct: pct(a.deadHands, a.coachSnaps),
    cardsPerGame: [r1(a.cards[0] / n), r1(a.cards[1] / n)],
    avgPlaysPerGame: r1(a.plays / n),
    onsideTries: a.onsideTries,
    onsideRecovered: a.onsideRecovered,
    onsideComebacks: a.onsideComebacks,
    onsideKick: !!o.settings.onsideKick,
  }
}

/** Two runs with the same teams and seed, onside kicks on and off, side by side. */
export function labCompareCsv(on: LabResult, off: LabResult): string {
  return toCsv([
    ['GridStars Lab: onside kicks on vs off'],
    ['Games', on.games], ['Seed', on.seed], ['Team A', on.teams[0]], ['Team B', on.teams[1]],
    [],
    ['Stat', 'Onside on', 'Onside off'],
    [`${on.teams[0]} win %`, on.winPct[0], off.winPct[0]],
    [`${on.teams[1]} win %`, on.winPct[1], off.winPct[1]],
    [`${on.teams[0]} average score`, on.avgScore[0], off.avgScore[0]],
    [`${on.teams[1]} average score`, on.avgScore[1], off.avgScore[1]],
    ['Ties', on.ties, off.ties],
    ['Games to a shootout %', on.shootoutPct, off.shootoutPct],
    ['Onside kicks tried', on.onsideTries[0] + on.onsideTries[1], 0],
    ['Onside kicks recovered', on.onsideRecovered[0] + on.onsideRecovered[1], 0],
    ['Games won after recovering an onside kick', on.onsideComebacks, 0],
  ])
}

export function labCsv(r: LabResult, s: Settings): string {
  const rows: (string | number)[][] = [
    ['GridStars Lab'],
    ['Games', r.games], ['Seed', r.seed], ['Team A', r.teams[0]], ['Team B', r.teams[1]],
    ['Matchup bonus', s.matchupBonus], ['Drives per team', s.drivesPerTeam], ['Momentum cap', s.momentumCap], ['Momentum per drive', s.momentumPerDrive],
    ['Onside kicks', r.onsideKick ? 'On' : 'Off'], ['Card rule', s.handRule === 'refill' ? 'Refill and Earn' : 'Draw 1 per drive'],
    [],
    ['Stat', r.teams[0], r.teams[1]],
    ['Win %', r.winPct[0], r.winPct[1]],
    ['Wins', r.wins[0], r.wins[1]],
    ['Average score', r.avgScore[0], r.avgScore[1]],
    ['Cards played per game', r.cardsPerGame[0], r.cardsPerGame[1]],
    ['Onside kicks tried', r.onsideTries[0], r.onsideTries[1]],
    ['Onside kicks recovered', r.onsideRecovered[0], r.onsideRecovered[1]],
    [],
    ['Games won after recovering an onside kick', r.onsideComebacks],
    ['Ties', r.ties], ['Games to a shootout %', r.shootoutPct], ['Plays per drive', r.avgPlaysPerDrive], ['Plays per game', r.avgPlaysPerGame],
    ['Dead hand % (of coach-snaps)', r.deadHandPct],
    [],
    ['Offense call', 'Mix %', 'Yards per play'],
    ...OFF.map((c) => [c, r.offenseMix[c], r.yardsPerPlay[c]]),
    [],
    ['Defense call', 'Mix %'],
    ...DEF.map((c) => [c, r.defenseMix[c]]),
  ]
  return toCsv(rows)
}
