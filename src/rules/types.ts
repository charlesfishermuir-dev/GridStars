// Shapes of the rules data. The numbers themselves live in rookie-v0.3.1.ts.

export type OffenseCall = 'RUN' | 'SHORT' | 'DEEP'
export type DefenseCall = 'RUN STOP' | 'BLITZ' | 'COVER'
export type Call = OffenseCall | DefenseCall

export type RatingKey =
  | 'SHORT' | 'DEEP' | 'RUN' | 'RUN STOP' | 'BLITZ' | 'COVER' | 'KICK'
  | 'READ' | 'YAC' | 'CONTEST' | 'BLOCK' | 'BALL'

export type Slot = 'QB' | 'RB' | 'WR' | 'TE' | 'OL' | 'K' | 'DL' | 'LB' | 'CB' | 'S'

export interface Player {
  id: string
  slot: Slot
  name: string
  club: string
  stars: number
  bench: boolean
  ratings: Partial<Record<RatingKey, number>>
  /** the name of the printed card's Pro ability, if it has one (counts +1 toward Stars) */
  pro?: string
}

/** What a Play card does once it "works" (fits the call and is paid for). */
export type CardEffect =
  | { kind: 'flat'; bonus: number }
  /** +bonus only if the other side made this call */
  | { kind: 'ifOpponentCall'; call: Call; bonus: number }
  /** the offense loses its matchup bonus if it called `offenseCall` */
  | { kind: 'cancelOffenseMatchup'; offenseCall: OffenseCall }
  /** +bonus; +qbBonus instead if the offense's RUN ball carrier is the QB */
  | { kind: 'qbSpy'; bonus: number; qbBonus: number }
  /** +bonus; +strongBonus instead if the defense's picked Player has COVER >= strongCover */
  | { kind: 'pressMan'; bonus: number; strongBonus: number; strongCover: number }
  /** +bonus, and only works at all when the ball carrier is the QB */
  | { kind: 'qbPower'; bonus: number }
  /** add the team's starting TE's BLOCK rating */
  | { kind: 'leadBlock' }
  /** add the team's starting TE's CONTEST rating; only works if that TE is the target (picked Player) */
  | { kind: 'jumpBall' }
  /** the RUN carrier must be a WR; add the WR's YAC; the defense loses its matchup bonus if it called `noMatchupFor` */
  | { kind: 'wrReverse'; noMatchupFor: DefenseCall }
  /** the target must be the starting RB, who uses his RUN rating; +bonus if the defense called `call` */
  | { kind: 'rbScreen'; call: DefenseCall; bonus: number }
  /** +bonus; if the defense wins by `winBy` or more, the offense loses `drain` Momentum */
  | { kind: 'avalanche'; bonus: number; winBy: number; drain: number }
  /** if the play is a sack, it's also a fumble: the defense gets the ball at the sack spot */
  | { kind: 'stripSack' }
  /** +bonus if the offense called DEEP; if the defense wins, remind to draw a card */
  | { kind: 'safetyOverTop'; bonus: number }

export interface Card {
  id: string
  name: string
  copies: number
  side: 'offense' | 'defense'
  useWith: Call[]
  cost: number
  text: string
  effect: CardEffect
}

export interface Team {
  id: string
  name: string
  /** short name for "Hawks 32" style ball spots */
  short: string
  color: string
  players: Player[]
  cards: Card[]
}

/** One row of the Result chart. `min`/`max` are margins (inclusive). */
export type Outcome =
  | { kind: 'gain'; yards: number }
  | { kind: 'fumble' }
  | { kind: 'interception' }
  | { kind: 'incomplete' }
  /** sack for `yards` (negative) if the defense called BLITZ, else incomplete */
  | { kind: 'sackOrIncomplete'; yards: number }

export interface ResultRow {
  min: number
  max: number
  RUN: Outcome
  SHORT: Outcome
  DEEP: Outcome
}

export interface FieldGoalBand {
  /** longest distance (yards) this band covers */
  maxDistance: number
  /** die + KICK must reach this */
  need: number
}

export interface Settings {
  /** bonus for the side whose call wins the matchup */
  matchupBonus: number
  momentumCap: number
  /** Momentum each coach gains at the start of every drive */
  momentumPerDrive: number
  drivesPerTeam: number
  /** a team starting a drive this many points behind (or more) gains rallyBonus extra */
  rallyDeficit: number
  rallyBonus: number
  /** field goal: distance = yards to goal + fieldGoalAdd. Longer than the last band = not allowed */
  fieldGoalAdd: number
  fieldGoal: FieldGoalBand[]
  puntYards: number
  touchbackSpot: number
  /** where a drive starts after a kickoff, score or safety (own yard line) */
  startSpot: number
  touchdownPoints: number
  fieldGoalPoints: number
  safetyPoints: number
  /** shootout: each team runs one play from the opponent's `shootoutSpot` yard line */
  shootoutSpot: number
  /** Momentum gains */
  momentumBigPlay: number
  momentumDefenseDoubles: number
  momentumSack: number
  momentumFourthDown: number
  momentumTurnover: number
  /** doubles count only when the winner wins by this much or more */
  doublesWinBy: number
  /** how coaches get cards: 'refill' = Refill and Earn; 'classic' (or missing, in older saved games) = draw 1 each drive */
  handRule?: 'refill' | 'classic'
  /** onside kicks after a touchdown by a team still behind (missing in older saved games = off) */
  onsideKick?: boolean
}

export interface RulesBook {
  version: string
  mode: string
  settings: Settings
  /** matchup[offenseCall][defenseCall] = who gets the matchup bonus */
  matchup: Record<OffenseCall, Record<DefenseCall, 'offense' | 'defense' | 'even'>>
  /** each call's fixed anchor slot and the slots the coach may pick from */
  lineup: Record<Call, { anchor: Slot; pick: Slot[] | 'anyWithRating' }>
  resultChart: ResultRow[]
  teams: Team[]
}
