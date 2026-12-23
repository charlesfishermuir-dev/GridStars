import { pickLabel } from './pickshown'
// Playtest numbers and the export row for the Playtest Log spreadsheet.

import { rookie } from '../rules/rookie-v0.3.1'
import type { Call, Team } from '../rules/types'
import { regularPlays, teamStats } from './stats'
import type { GameSetup, GameState, SavedGame, Side, Timer } from './types'

export function activeMs(timer: Timer, now = Date.now()): number {
  // While paused (or once ended) the clock stops at that moment.
  const end = timer.endedAt ?? timer.pausedAt ?? now
  return Math.max(0, end - timer.startedAt - timer.pausedMs)
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0)

export interface CardTally {
  team: Side
  name: string
  committed: number
  worked: number
  decoy: number
}

export interface PlaytestSummary {
  lengthMin: number
  minutesPerDrive: number[]
  playsPerDrive: { team: Side; number: number; plays: number }[]
  avgPlaysPerDrive: number
  /** per team: offense and defense call shares in % */
  callMix: [Record<string, number>, Record<string, number>]
  callCounts: [Record<string, number>, Record<string, number>]
  scrimmagePlays: number
  defenseGuessedPct: number
  offenseWonMatchupPct: number
  evenPct: number
  cards: CardTally[]
  cardsCommitted: [number, number]
  cardsWorked: [number, number]
  deadHands: [number, number]
  wasted: [number, number]
  spent: [number, number]
  turnovers: [number, number]
  bigPlays: [number, number]
  fourthDowns: [{ tries: number; made: number }, { tries: number; made: number }]
  punts: [number, number]
  fieldGoals: [{ tries: number; made: number }, { tries: number; made: number }]
  shootoutRounds: number
  settingsUsed: string
}

export function settingsLabel(setup: GameSetup): string {
  const s = setup.settings
  return `${setup.rulesVersion}; matchup +${s.matchupBonus}; ${s.drivesPerTeam} drives each; Momentum cap ${s.momentumCap}, +${s.momentumPerDrive}/drive`
}

export function summarize(game: SavedGame, state: GameState, now = Date.now()): PlaytestSummary {
  const { setup } = game
  const plays = regularPlays(state)
  const scrimmage = plays.filter((r) => r.kind === 'play')

  const callCounts: [Record<string, number>, Record<string, number>] = [{}, {}]
  const bump = (t: Side, call: Call) => (callCounts[t][call] = (callCounts[t][call] ?? 0) + 1)
  const pair = <T>(make: () => T): [T, T] => [make(), make()]
  const deadHands = pair(() => 0)
  const turnovers = pair(() => 0)
  const bigPlays = pair(() => 0)
  const punts = pair(() => 0)
  const fourthDowns = pair(() => ({ tries: 0, made: 0 }))
  const fieldGoals = pair(() => ({ tries: 0, made: 0 }))
  const cardsCommitted = pair(() => 0)
  const cardsWorked = pair(() => 0)
  const cardMap = new Map<string, CardTally>()
  let defGuess = 0
  let offWon = 0
  let even = 0

  for (const r of state.log) {
    if (r.kind !== 'play') continue
    if (r.offenseDeadHand) deadHands[r.offense] += 1
    if (r.defenseDeadHand) deadHands[r.defense] += 1
    for (const [use, team] of [[r.offenseCard, r.offense], [r.defenseCard, r.defense]] as const) {
      if (!use) continue
      const key = `${team}:${use.cardId}`
      const tally = cardMap.get(key) ?? { team, name: use.name, committed: 0, worked: 0, decoy: 0 }
      tally.committed += 1
      if (use.status === 'worked') tally.worked += 1
      else tally.decoy += 1
      cardMap.set(key, tally)
      cardsCommitted[team] += 1
      if (use.status === 'worked') cardsWorked[team] += 1
    }
  }

  for (const r of scrimmage) {
    bump(r.offense, r.offenseParts!.call)
    bump(r.defense, r.defenseParts!.call)
    if (r.matchupWinner === 'defense') defGuess += 1
    else if (r.matchupWinner === 'offense') offWon += 1
    else even += 1
    if (r.turnover) turnovers[r.offense] += 1
    if (r.bigPlay) bigPlays[r.offense] += 1
    if (r.fourthDownTry) {
      fourthDowns[r.offense].tries += 1
      if (r.fourthDownConverted) fourthDowns[r.offense].made += 1
    }
  }
  for (const r of plays) {
    if (r.kind === 'punt') punts[r.offense] += 1
    if (r.kind === 'fieldGoal') {
      fieldGoals[r.offense].tries += 1
      if (r.result === 'fgGood') fieldGoals[r.offense].made += 1
    }
  }

  const callMix = callCounts.map((counts) => {
    const out: Record<string, number> = {}
    const offTotal = (counts.RUN ?? 0) + (counts.SHORT ?? 0) + (counts.DEEP ?? 0)
    const defTotal = (counts['RUN STOP'] ?? 0) + (counts.BLITZ ?? 0) + (counts.COVER ?? 0)
    for (const c of ['RUN', 'SHORT', 'DEEP']) out[c] = pct(counts[c] ?? 0, offTotal)
    for (const c of ['RUN STOP', 'BLITZ', 'COVER']) out[c] = pct(counts[c] ?? 0, defTotal)
    return out
  }) as [Record<string, number>, Record<string, number>]

  // Minutes per drive, from the active-time stamp on each play.
  const minutesPerDrive = state.drives.map((_d, i) => {
    const last = plays.filter((r) => r.driveIndex === i).at(-1)
    const prevLast = i === 0 ? undefined : plays.filter((r) => r.driveIndex === i - 1).at(-1)
    if (last?.at === undefined) return 0
    return Math.round(((last.at - (prevLast?.at ?? 0)) / 60000) * 10) / 10
  })

  const drives = state.drives.filter((d) => d.plays > 0 || d.result !== 'In progress')
  const avg = drives.length ? drives.reduce((n, d) => n + d.plays, 0) / drives.length : 0

  return {
    lengthMin: Math.round(activeMs(game.timer, now) / 60000),
    minutesPerDrive,
    playsPerDrive: state.drives.map((d) => ({ team: d.team, number: d.number, plays: d.plays })),
    avgPlaysPerDrive: Math.round(avg * 10) / 10,
    callMix,
    callCounts,
    scrimmagePlays: scrimmage.length,
    defenseGuessedPct: pct(defGuess, scrimmage.length),
    offenseWonMatchupPct: pct(offWon, scrimmage.length),
    evenPct: pct(even, scrimmage.length),
    cards: [...cardMap.values()].sort((a, b) => a.team - b.team || b.committed - a.committed),
    cardsCommitted,
    cardsWorked,
    deadHands,
    wasted: [...state.wasted] as [number, number],
    spent: [...state.spent] as [number, number],
    turnovers,
    bigPlays,
    fourthDowns,
    punts,
    fieldGoals,
    shootoutRounds: state.shootout ? state.shootout.made[0].length : 0,
    settingsUsed: settingsLabel(setup),
  }
}

// ---------- Export row ----------

export const EXPORT_COLUMNS = [
  'Date', 'Tester group', 'Mode', 'Venue', 'I coached?', 'First game?', 'Teach (min)', 'Length (min)',
  'Team A', 'Team B', 'Winner', 'Dead hands A', 'Dead hands B', 'Kid plays again?', 'Parent plays again?',
  'Emails', 'Notes',
] as const

const yn = (b: boolean) => (b ? 'Yes' : 'No')

const localDate = (iso: string) => {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function mixText(mix: Record<string, number>, calls: string[]) {
  return calls.map((c) => `${c} ${mix[c]}%`).join('/')
}

export function autoNotes(game: SavedGame, state: GameState, sum: PlaytestSummary): string {
  const [a, b] = game.setup.teams
  const ts = teamStats(state)
  const parts = [
    `Final ${a.short} ${state.score[0]}–${state.score[1]} ${b.short}` +
      (state.endReason === 'shootout' ? ` (${game.setup.teams[state.winner!].short} won shootout)` : '') +
      (state.endReason === 'early' ? ' (early end)' : '') + '.',
    `Offense calls: ${a.short} ${mixText(sum.callMix[0], ['RUN', 'SHORT', 'DEEP'])}; ${b.short} ${mixText(sum.callMix[1], ['RUN', 'SHORT', 'DEEP'])}.`,
    `Plays/drive avg ${sum.avgPlaysPerDrive} (${a.short} ${ts[0].playsPerDrive.join(',')}; ${b.short} ${ts[1].playsPerDrive.join(',')}).`,
    `Wasted Momentum ${a.short} ${sum.wasted[0]}, ${b.short} ${sum.wasted[1]}; spent ${sum.spent[0]}/${sum.spent[1]}.`,
    `Cards played ${sum.cardsCommitted[0] + sum.cardsCommitted[1]} (${sum.cardsWorked[0] + sum.cardsWorked[1]} worked).`,
    `D guessed matchup ${sum.defenseGuessedPct}%.`,
    `Matchup +${game.setup.settings.matchupBonus}, ${game.setup.settings.drivesPerTeam} drives.`,
  ]
  const typed = game.info.notes.trim()
  return parts.join(' ') + (typed ? ` Notes: ${typed}` : '')
}

/** The team's name as written in the rules file (the Playtest Log expects these exactly), even if renamed in Settings. */
export const officialName = (team: Team): string => rookie.teams.find((t) => t.id === team.id)?.name ?? team.name

export function exportRow(game: SavedGame, state: GameState, now = Date.now()): string[] {
  const { setup, info } = game
  const sum = summarize(game, state, now)
  const winner = state.winner === null ? 'Tie' : officialName(setup.teams[state.winner])
  return [
    localDate(setup.createdAt),
    setup.testerGroup,
    setup.mode,
    info.venue || 'Home',
    yn(setup.iCoached),
    yn(setup.firstGame),
    info.teachMin,
    String(sum.lengthMin),
    officialName(setup.teams[0]),
    officialName(setup.teams[1]),
    winner,
    String(sum.deadHands[0]),
    String(sum.deadHands[1]),
    info.kidAgain,
    info.parentAgain,
    info.emails.trim() || '0',
    autoNotes(game, state, sum),
  ]
}

/** One line, tab-separated, ready to paste into a spreadsheet row. */
export const toTsvLine = (cells: string[]) => cells.map((c) => c.replace(/[\t\r\n]+/g, ' ')).join('\t')

const csvCell = (c: string | number) => {
  const s = String(c)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCsv = (rows: (string | number)[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'

export const exportCsv = (game: SavedGame, state: GameState, now = Date.now()) =>
  toCsv([[...EXPORT_COLUMNS], exportRow(game, state, now)])

// ---------- Full play-by-play ----------

export const PLAY_COLUMNS = [
  'Play', 'Phase', 'Drive', 'Offense', 'Down', 'Distance', 'Ball on', 'Off call', 'Def call',
  'Off card', 'Off card result', 'Def card', 'Def card result', 'Off anchor', 'Off Player', 'Def anchor', 'Def Player',
  'Off die', 'Def die', 'Off total', 'Def total', 'Margin', 'Result', 'Yards', 'Headline',
  'Score A', 'Score B', 'Momentum A', 'Momentum B', 'Minute', 'Call',
]

export function playByPlayCsv(setup: GameSetup, state: GameState): string {
  const rows = state.log.map((r) => {
    const drive = state.drives[r.driveIndex]
    const op = r.offenseParts
    const dp = r.defenseParts
    const spot = r.ballOn <= 50 ? `own ${r.ballOn}` : `opp ${100 - r.ballOn}`
    return [
      r.index + 1,
      r.phase,
      r.phase === 'shootout' ? 'Shootout' : `${setup.teams[drive.team].short} drive ${drive.number}`,
      setup.teams[r.offense].short,
      r.phase === 'shootout' ? '' : r.down,
      r.phase === 'shootout' ? '' : r.goal ? 'Goal' : r.distance,
      spot,
      r.kind === 'play' ? op!.call : r.kind === 'punt' ? 'PUNT' : r.kind === 'kickoff' ? (r.result === 'kickoff' ? 'KICKOFF' : 'ONSIDE KICK') : 'FIELD GOAL',
      dp?.call ?? '',
      r.offenseCard?.name ?? (r.offenseDeadHand ? '(dead hand)' : ''),
      r.offenseCard ? r.offenseCard.status : '',
      r.defenseCard?.name ?? (r.defenseDeadHand ? '(dead hand)' : ''),
      r.defenseCard ? r.defenseCard.status : '',
      op ? `${op.anchor.name} +${op.anchor.rating}` : '',
      op ? pickLabel(op, r.offenseCard).replace('−', '-') : '',
      dp ? `${dp.anchor.name} +${dp.anchor.rating}` : '',
      dp ? `${dp.pick.name} +${dp.pick.rating}` : '',
      op?.die ?? r.kickDie ?? '',
      dp?.die ?? '',
      op?.total ?? r.kickTotal ?? '',
      dp?.total ?? (r.kickNeed !== undefined ? `need ${r.kickNeed}` : ''),
      r.margin ?? '',
      r.stripSack ? 'strip sack' : r.result === 'onsideGood' ? 'onside recovered' : r.result === 'onsideMiss' ? 'onside missed' : r.result,
      r.yards,
      r.headline,
      r.scoreAfter[0],
      r.scoreAfter[1],
      r.momentumAfter[0],
      r.momentumAfter[1],
      r.at !== undefined ? Math.round((r.at / 60000) * 10) / 10 : '',
      r.call ?? r.headline,
    ]
  })
  return toCsv([PLAY_COLUMNS, ...rows])
}
