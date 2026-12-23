import type { Call, DefenseCall, OffenseCall, RatingKey, Settings, Team } from '../rules/types'
import type { ComputerCoach } from './ai'

/** 0 = Team A, 1 = Team B */
export type Side = 0 | 1

export const TESTER_GROUPS = [
  'Kid + parent (7–9)',
  'Kid + parent (10–12)',
  'Teens',
  'Adult card gamers',
] as const

/** Everything chosen before kickoff. Saved with the game, so a game always replays the same way. */
export interface GameSetup {
  id: string
  createdAt: string
  rulesVersion: string
  mode: string
  settings: Settings
  teams: [Team, Team]
  coaches: [string, string]
  testerGroup: string
  iCoached: boolean
  firstGame: boolean
  coinWinner: Side
  coinChoice: 'receive' | 'kick'
  /** a computer coach for Team A and/or Team B (null = a person) */
  computer?: [ComputerCoach | null, ComputerCoach | null]
  /** the app rolls the person's die too (playing vs the computer) */
  appRollsAll?: boolean
  /** real hands (vs the computer): deck seed, when hands were dealt, redraws used. See hands.ts */
  hands?: import('./hands').HandSetup
}

export interface PlayInput {
  offenseCall: OffenseCall
  defenseCall: DefenseCall
  offenseCardId: string | null
  defenseCardId: string | null
  offenseDeadHand?: boolean
  defenseDeadHand?: boolean
  offensePickId: string
  defensePickId: string
  offenseDie: number
  defenseDie: number
}

export type Action =
  | { type: 'play'; input: PlayInput; at?: number }
  | { type: 'punt'; at?: number }
  | { type: 'fieldGoal'; die: number; at?: number }
  /** the kickoff after a touchdown, when the scoring team could try an onside kick (die only for an onside try) */
  | { type: 'kickoff'; onside: boolean; die?: number; at?: number }

export interface CardUse {
  cardId: string
  name: string
  status: 'worked' | 'decoy'
  /** why it was a decoy, or what it did */
  note: string
  cost: number
  bonus: number
}

export interface SideParts {
  team: Side
  call: Call
  die: number
  anchor: { id: string | null; name: string; rating: number }
  /** `key` is set when a card makes the Player use a different number than the call (RB Screen: RUN) */
  pick: { id: string; name: string; rating: number; key?: RatingKey }
  matchup: number
  card: number
  total: number
}

export interface MomentumChange {
  team: Side
  amount: number
  reason: string
  /** points lost because the coach was at the cap */
  wasted: number
}

export type PlayKind = 'play' | 'punt' | 'fieldGoal' | 'kickoff'

export interface PlayRecord {
  index: number
  kind: PlayKind
  phase: 'regular' | 'shootout'
  driveIndex: number
  offense: Side
  defense: Side
  down: number
  distance: number
  /** goal-to-go */
  goal: boolean
  /** ball spot before the play, yards from the offense's own goal line */
  ballOn: number
  // scrimmage plays
  offenseParts?: SideParts
  defenseParts?: SideParts
  matchupWinner?: 'offense' | 'defense' | 'even'
  matchupCancelled?: boolean
  offenseCard?: CardUse | null
  defenseCard?: CardUse | null
  offenseDeadHand?: boolean
  defenseDeadHand?: boolean
  margin?: number
  doubles?: boolean
  // kicks
  kickDie?: number
  kickTotal?: number
  kickNeed?: number
  kickDistance?: number
  /** the kicker on a field goal */
  kicker?: { id: string; name: string }
  // result
  result:
    | 'gain' | 'incomplete' | 'sack' | 'fumble' | 'interception'
    | 'punt' | 'touchback' | 'fgGood' | 'fgMiss'
    | 'kickoff' | 'onsideGood' | 'onsideMiss'
  yards: number
  bigPlay: boolean
  touchdown: boolean
  safety: boolean
  firstDown: boolean
  turnover: boolean
  /** Strip Sack: the sack was also a fumble (result stays 'sack'; turnover is true) */
  stripSack?: boolean
  turnoverOnDowns: boolean
  fourthDownTry: boolean
  fourthDownConverted: boolean
  points: { team: Side; points: number } | null
  /** big kid-friendly words */
  headline: string
  /** play-by-play call with the Players' names (see callline.ts); missing on a record the call can't name */
  call?: string
  detail: string
  reminders: string[]
  momentumChanges: MomentumChange[]
  momentumAfter: [number, number]
  scoreAfter: [number, number]
  at?: number
}

export type DriveResult =
  | 'Touchdown' | 'Field goal' | 'Punt' | 'Turnover' | 'Downs' | 'Missed FG' | 'Safety' | 'In progress'

export interface DriveRecord {
  index: number
  team: Side
  /** 1-based count for this team */
  number: number
  startSpot: number
  plays: number
  yards: number
  result: DriveResult
  /** index into the play log of this drive's first play */
  firstPlay: number
  /** an extra drive from a recovered onside kick: doesn't count against the team's drives */
  extra?: boolean
}

export interface ShootoutState {
  first: Side
  made: [boolean[], boolean[]]
}

export interface GameState {
  phase: 'regular' | 'shootout' | 'over'
  score: [number, number]
  momentum: [number, number]
  wasted: [number, number]
  spent: [number, number]
  possession: Side
  ballOn: number
  down: number
  /** yard line (offense's view) needed for a first down; 100 = goal */
  lineToGain: number
  drivesStarted: [number, number]
  drives: DriveRecord[]
  log: PlayRecord[]
  shootout: ShootoutState | null
  winner: Side | null
  endReason: 'drives' | 'early' | 'shootout' | null
  /** shown on the scoreboard, e.g. "Both coaches draw a card." */
  notices: string[]
  /** a team that just scored a touchdown and may try an onside kick: the next action must be its kickoff */
  onside: { team: Side } | null
  /** each team may try one onside kick per game */
  onsideUsed: [boolean, boolean]
}

// ---------- Saved games ----------

export interface Timer {
  startedAt: number
  /** set while paused */
  pausedAt: number | null
  pausedMs: number
  endedAt: number | null
}

export type YesNo = 'Yes' | 'No' | 'n/a'

/** Filled in on the Game Over screen. */
export interface GameOverInfo {
  venue: string
  teachMin: string
  kidAgain: YesNo
  parentAgain: YesNo
  emails: string
  notes: string
}

export interface SavedGame {
  setup: GameSetup
  actions: Action[]
  timer: Timer
  info: GameOverInfo
  finished: boolean
}
