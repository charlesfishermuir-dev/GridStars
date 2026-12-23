import { ONSIDE } from '../rules/rookie-v0.3.1'
import type { GameSetup, PlayRecord } from './types'

/** Offense cards that get named at the start of the call. */
const NAMED_CARDS = ['WR Reverse', 'RB Screen', 'Jump Ball']

const yd = (n: number) => `${n}-yard`
const yds = (n: number) => `${n} yard${n === 1 ? '' : 's'}`
const known = (name: string | undefined | null): name is string => !!name && name !== '(none)'

/**
 * The play-by-play call for a play, using the Players on it:
 * "Cal Whitaker 10-yard pass to Abby Schiller, first down!"
 * Returns null when a Player it needs isn't known, so the screen can fall back to the headline.
 */
export function playCall(setup: GameSetup, r: PlayRecord): string | null {
  if (r.kind === 'punt') {
    return `${setup.teams[r.offense].short} punt${r.result === 'touchback' ? ', touchback' : ''}`
  }
  if (r.kind === 'kickoff') {
    const K = setup.teams[r.offense]
    const R = setup.teams[r.defense]
    if (r.result === 'onsideGood') return `ONSIDE KICK… RECOVERED by the ${K.name}!`
    if (r.result === 'onsideMiss') return `ONSIDE KICK… ${R.name} recover at the ${K.short} ${100 - ONSIDE.missSpot}`
    return `${K.short} kick it deep`
  }
  if (r.kind === 'fieldGoal') {
    if (!known(r.kicker?.name) || r.kickDistance === undefined) return null
    return r.result === 'fgGood'
      ? `${r.kicker.name} ${yd(r.kickDistance)} field goal is GOOD!`
      : `${r.kicker.name} ${yd(r.kickDistance)} field goal is no good`
  }

  const op = r.offenseParts
  const dp = r.defenseParts
  if (!op || !dp || !known(op.pick?.name) || !known(dp.pick?.name)) return null
  const pass = op.call !== 'RUN'
  const qb = pass && known(op.anchor?.name) ? op.anchor.name : null
  const who = op.pick.name
  const def = dp.pick.name
  const defTeam = setup.teams[r.defense].short
  const card = r.offenseCard?.status === 'worked' && NAMED_CARDS.includes(r.offenseCard.name) ? `${r.offenseCard.name}! ` : ''
  const n = Math.abs(r.yards)

  let line: string
  if (r.result === 'interception') {
    line = `Pass to ${who} INTERCEPTED by ${def}!`
  } else if (r.stripSack) {
    line = `Strip sack by ${def}! Fumble recovered by the ${defTeam}`
  } else if (r.result === 'sack') {
    line = r.yards < 0 ? `Sacked by ${def} for a ${yd(n)} loss` : `Sacked by ${def} for no gain`
  } else if (r.result === 'fumble') {
    line = `${who} FUMBLES! Forced by ${def}, recovered by the ${defTeam}`
  } else if (r.result === 'incomplete') {
    if (!pass) return null
    line = `Pass to ${who} incomplete, broken up by ${def}`
  } else if (r.touchdown) {
    if (pass && !qb) return null
    line = pass ? `${qb} ${yd(n)} TOUCHDOWN pass to ${who}!` : `${who} ${yd(n)} TOUCHDOWN run!`
  } else if (r.yards < 0) {
    line = `${who} stopped for a ${yd(n)} loss by ${def}`
  } else if (r.yards === 0) {
    line = `${who} stopped for no gain by ${def}`
  } else if (pass) {
    if (!qb) return null
    line = `${qb} ${yd(n)} pass to ${who}`
  } else {
    line = card ? `${who} ${yds(n)}` : `${who} runs for ${yds(n)}`
  }

  line = `${r.bigPlay ? 'BIG PLAY! ' : ''}${card}${line}`
  if (r.safety) line += `. SAFETY!`
  else if (r.turnoverOnDowns) line += `. Turnover on downs!`
  else if (r.firstDown && !r.touchdown) line += `, first down!`
  return line
}
