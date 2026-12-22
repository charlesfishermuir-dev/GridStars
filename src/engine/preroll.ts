// "Before the roll": head start, what each side needs, and the 6×6 dice grid.
// Everything here comes from resolvePlay, so it always matches the real result.

import { ballSpotLabel, downLabel, resolvePlay } from './game'
import type { GameSetup, GameState, PlayInput, PlayRecord, SideParts } from './types'

/** A play with calls, cards and Players chosen, but no dice yet. */
export type PreRollInput = Omit<PlayInput, 'offenseDie' | 'defenseDie'>

export const roll = (input: PreRollInput, offenseDie: number, defenseDie: number): PlayInput => ({ ...input, offenseDie, defenseDie })

export interface StartingTotals {
  offense: SideParts
  defense: SideParts
  /** total without the die */
  offenseStart: number
  defenseStart: number
  /** offenseStart - defenseStart */
  headStart: number
  /** a play record (any dice) for the card notes */
  sample: PlayRecord
}

export function startingTotals(setup: GameSetup, state: GameState, input: PreRollInput): StartingTotals {
  const sample = resolvePlay(setup, state, roll(input, 1, 2)).record
  const offense = sample.offenseParts!
  const defense = sample.defenseParts!
  const offenseStart = offense.total - offense.die
  const defenseStart = defense.total - defense.die
  return { offense, defense, offenseStart, defenseStart, headStart: offenseStart - defenseStart, sample }
}

export type Tone = 'great' | 'good' | 'gray' | 'bad'

export interface GridCell {
  offenseDie: number
  defenseDie: number
  doubles: boolean
  record: PlayRecord
  /** short label, e.g. "+7", "1st!", "TD!", "Sack −7" */
  label: string
  /** doubles note, e.g. "BIG ×2", "D ⚡+1", or "" */
  sub: string
  tone: Tone
  /** tap-to-see-more text */
  detail: string
}

const minus = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`)

export function cellFor(rec: PlayRecord, offenseDie: number, defenseDie: number): GridCell {
  let label: string
  let tone: Tone
  if (rec.phase === 'shootout') {
    if (rec.touchdown) [label, tone] = ['Score!', 'great']
    else if (rec.result === 'interception') [label, tone] = ['INT!', 'bad']
    else if (rec.result === 'fumble') [label, tone] = ['Fumble!', 'bad']
    else if (rec.stripSack) [label, tone] = ['Strip! Ball', 'bad']
    else [label, tone] = ['No', 'bad']
  } else if (rec.touchdown) [label, tone] = ['TD!', 'great']
  else if (rec.safety) [label, tone] = ['Safety!', 'bad']
  else if (rec.result === 'interception') [label, tone] = ['INT!', 'bad']
  else if (rec.result === 'fumble') [label, tone] = ['Fumble!', 'bad']
  else if (rec.stripSack) [label, tone] = ['Strip! Ball', 'bad']
  else if (rec.turnoverOnDowns) [label, tone] = ['Stop!', 'bad']
  else if (rec.result === 'sack') [label, tone] = [`Sack ${minus(rec.yards)}`, 'bad']
  else if (rec.result === 'incomplete') [label, tone] = ['Miss', 'gray']
  else if (rec.firstDown) [label, tone] = ['1st!', 'great']
  else if (rec.yards < 0) [label, tone] = [minus(rec.yards), 'bad']
  else [label, tone] = [minus(rec.yards), rec.yards >= 7 ? 'good' : 'gray']

  const doubles = offenseDie === defenseDie
  const defDoubles = rec.momentumChanges.some((m) => m.reason === 'Defense doubles')
  const sub = !doubles ? '' : rec.bigPlay ? 'BIG ×2' : defDoubles ? 'D ⚡+1' : 'dbl'

  const extra = [
    rec.turnoverOnDowns ? `${rec.result === 'incomplete' ? 'Incomplete' : minus(rec.yards) + ' yards'}, short of the line: turnover on downs.` : '',
    rec.detail,
    doubles ? (rec.bigPlay ? 'Doubles: BIG PLAY, yards doubled!' : defDoubles ? 'Doubles: defense gains 1 Momentum.' : 'Doubles, but nobody won by 2+: no bonus.') : '',
  ].filter(Boolean).join(' ')
  const detail = `Offense ${offenseDie}, defense ${defenseDie} → margin ${minus(rec.margin!)}: ${rec.headline}${extra ? ' ' + extra : ''}`
  return { offenseDie, defenseDie, doubles, record: rec, label, sub, tone, detail }
}

/** grid[defenseDie - 1][offenseDie - 1] */
export function diceGrid(setup: GameSetup, state: GameState, input: PreRollInput): GridCell[][] {
  const rows: GridCell[][] = []
  for (let dd = 1; dd <= 6; dd++) {
    const row: GridCell[] = []
    for (let od = 1; od <= 6; od++) row.push(cellFor(resolvePlay(setup, state, roll(input, od, dd)).record, od, dd))
    rows.push(row)
  }
  return rows
}

// ---------- chances ----------

type Category = 'touchdown' | 'firstDown' | 'firstOrBetter' | 'turnover' | 'interception' | 'fumble' | 'downs' | 'safety' | 'sack'

const is = (rec: PlayRecord, c: Category): boolean => {
  switch (c) {
    case 'touchdown': return rec.touchdown
    case 'firstDown': return rec.firstDown && !rec.touchdown
    case 'firstOrBetter': return rec.firstDown || rec.touchdown
    case 'interception': return rec.result === 'interception'
    case 'fumble': return rec.result === 'fumble'
    case 'turnover': return rec.result === 'interception' || rec.result === 'fumble' || !!rec.stripSack || rec.turnoverOnDowns
    case 'downs': return rec.turnoverOnDowns
    case 'safety': return rec.safety
    case 'sack': return rec.result === 'sack'
  }
}

export interface Chances {
  /** out of 36 */
  counts: { firstDown: number; touchdown: number; turnover: number; safety: number; sack: number }
  pct: { firstDown: number; touchdown: number; turnover: number; safety: number; sack: number }
  text: string
}

export function chances(grid: GridCell[][]): Chances {
  const cells = grid.flat()
  const count = (c: Category) => cells.filter((x) => is(x.record, c)).length
  const counts = {
    firstDown: count('firstDown'), touchdown: count('touchdown'), turnover: count('turnover'),
    safety: count('safety'), sack: count('sack'),
  }
  const p = (n: number) => Math.round((n / cells.length) * 100)
  const pct = {
    firstDown: p(counts.firstDown), touchdown: p(counts.touchdown), turnover: p(counts.turnover),
    safety: p(counts.safety), sack: p(counts.sack),
  }
  const shootout = cells[0].record.phase === 'shootout'
  const off = shootout ? [`${pct.touchdown}% score`] : [`${pct.firstDown}% first down`, `${pct.touchdown}% touchdown`]
  const def = [`${pct.turnover}% turnover`]
  const strip = cells.some((x) => x.record.stripSack)
  if (counts.sack) def.push(`${pct.sack}% ${strip ? 'strip sack' : 'sack'}`)
  if (counts.safety) def.push(`${pct.safety}% safety`)
  return { counts, pct, text: `Offense: ${off.join(', ')}. Defense: ${def.join(', ')}.` }
}

// ---------- what you need ----------

const DIFFS = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5] // offense die minus defense die, when not doubles

/** Which non-doubles die differences give this result? (Same difference = same margin = same result.) */
function diffsWhere(grid: GridCell[][], c: Category): number[] {
  return DIFFS.filter((d) => {
    const cell = grid.flat().find((x) => !x.doubles && x.offenseDie - x.defenseDie === d)!
    return is(cell.record, c)
  })
}

function offenseLine(name: string, ds: number[], all: boolean): string | null {
  if (!ds.length) return null
  if (all) return `${name} on any roll!`
  const m = Math.min(...ds)
  if (ds.length !== DIFFS.filter((d) => d >= m).length) {
    return contiguous(ds) ? `${name} if ${band(m, Math.max(...ds))}.` : `${name} on ${rollsFor(ds)} of 36 rolls.`
  }
  if (m === 1) return `${name} if the offense beats the defense's roll by 1 or more!`
  if (m > 1) return `${name}: offense needs to roll ${m} more than the defense, or better.`
  return `${name} even if the offense rolls up to ${-m} less than the defense!`
}

function defenseLine(noun: string, ds: number[], all: boolean): string | null {
  if (!ds.length) return null
  if (all) return `${cap(noun)} on any roll!`
  const m = Math.max(...ds)
  if (ds.length !== DIFFS.filter((d) => d <= m).length) {
    return contiguous(ds) ? `${cap(noun)} if ${band(Math.min(...ds), m)}.` : `${cap(noun)} on ${rollsFor(ds)} of 36 rolls.`
  }
  if (m === -1) return `Defense gets ${noun} by beating the offense's roll by 1 or more!`
  if (m < -1) return `Defense needs to roll ${-m} more for ${noun}.`
  if (m === 5) return `${cap(noun)} on every roll except doubles!`
  return `Watch out: ${noun} unless the offense beats the defense's roll by ${m + 1} or more!`
}

/** "the offense rolls 1–2 more than the defense" for a band of die differences */
function band(lo: number, hi: number): string {
  const range = (a: number, b: number) => (a === b ? `${a}` : `${a}–${b}`)
  if (lo > 0) return `the offense rolls ${range(lo, hi)} more than the defense`
  if (hi < 0) return `the defense rolls ${range(-hi, -lo)} more than the offense`
  return `the offense rolls up to ${hi} more or the defense rolls up to ${-lo} more`
}
const contiguous = (ds: number[]) => {
  const lo = Math.min(...ds)
  const hi = Math.max(...ds)
  return ds.length === DIFFS.filter((d) => d >= lo && d <= hi).length
}

const rollsFor = (ds: number[]) => ds.reduce((n, d) => n + 6 - Math.abs(d), 0)

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function whatYouNeed(setup: GameSetup, state: GameState, grid: GridCell[][]): string[] {
  const lines: string[] = []
  const shootout = state.phase === 'shootout'
  const toGoal = 100 - state.ballOn
  if (shootout) {
    lines.push(`Shootout: gain ${toGoal} yards to score.`)
  } else {
    const toGo = state.lineToGain - state.ballOn
    lines.push(state.lineToGain >= 100
      ? `${downLabel(state)} on ${ballSpotLabel(setup, state)}: ${toGoal} yards for a touchdown.`
      : `${downLabel(state)} on ${ballSpotLabel(setup, state)}: ${toGo} yards for a first down, ${toGoal} for a touchdown.`)
    if (state.down === 4) lines.push('4th down: come up short and the defense takes over.')
  }

  const allCells = grid.flat()
  const every = (c: Category) => allCells.every((x) => is(x.record, c))
  const td = diffsWhere(grid, 'touchdown')
  lines.push(offenseLine(shootout ? 'Score' : 'Touchdown', td, every('touchdown')) ?? '')
  if (!shootout) {
    const first = diffsWhere(grid, 'firstOrBetter')
    // Skip the first-down line when it says the same as the touchdown line.
    if (first.length !== td.length && state.lineToGain < 100) {
      lines.push(offenseLine('First down', first, every('firstOrBetter')) ?? '')
    }
  }
  const defense: [Category, string][] = [
    ['interception', 'an interception'], ['fumble', 'a fumble'],
    ['sack', allCells.some((x) => x.record.stripSack) ? `a Strip Sack (${setup.teams[1 - state.possession].short} ball!)` : 'a sack'],
    ['safety', 'a safety'],
    ['downs', 'a stop on 4th down (turnover on downs)'],
  ]
  for (const [c, noun] of defense) lines.push(defenseLine(noun, diffsWhere(grid, c), every(c)) ?? '')

  // Every doubles roll has the same margin (the head start), so one line covers them all.
  const dbl = grid[0][0]
  const dblText = dbl.record.bigPlay ? dbl.record.headline :
    dbl.sub === 'D ⚡+1' ? `${dbl.record.headline} And the defense gets +1 Momentum.` : `${dbl.record.headline} (no doubles bonus)`
  lines.push(`Doubles: ${dblText}`)
  return lines.filter(Boolean)
}

/** "Hawks start +5 ahead. Roll to see!" */
export function headStartLine(setup: GameSetup, state: GameState, t: StartingTotals): string {
  const off = setup.teams[state.possession].short
  const def = setup.teams[1 - state.possession].short
  if (t.headStart > 0) return `${off} start +${t.headStart} ahead. Roll to see!`
  if (t.headStart < 0) return `${def} start +${-t.headStart} ahead. Roll to see!`
  return 'Dead even. Roll to see!'
}
