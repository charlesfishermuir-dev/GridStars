// Who can be on a play, and their ratings for a call.

import { rookie } from '../rules/rookie-v0.3.1'
import type { Call, Player, RatingKey, Slot, Team } from '../rules/types'

export const OFFENSE_CALLS = ['RUN', 'SHORT', 'DEEP'] as const
export const DEFENSE_CALLS = ['RUN STOP', 'BLITZ', 'COVER'] as const

/** A Player with no rating for the call counts as 0. */
export const ratingFor = (player: Player | undefined, call: RatingKey): number =>
  player?.ratings[call] ?? 0

export const starters = (team: Team): Player[] => team.players.filter((pl) => !pl.bench)

/** The team's starting TE (first non-bench TE), if it has one. Lead Block and Jump Ball use this Player. */
export const startingTE = (team: Team): Player | undefined => starters(team).find((pl) => pl.slot === 'TE')

/** The call's fixed Player (first starter in the anchor slot), or undefined if the roster has none. */
export const anchorFor = (team: Team, call: Call): Player | undefined =>
  starters(team).find((pl) => pl.slot === rookie.lineup[call].anchor)

/** Who can ever be an offense or defense playmaker. */
export const OFFENSE_SLOTS: readonly Slot[] = ['QB', 'RB', 'WR', 'TE']
export const DEFENSE_SLOTS: readonly Slot[] = ['DL', 'LB', 'CB', 'S']
const isOffenseCall = (call: Call) => (OFFENSE_CALLS as readonly string[]).includes(call)

/** Can this Player be the picked playmaker for this call? */
export const isEligible = (team: Team, call: Call, player: Player): boolean => {
  if (player.bench) return false // Rookie: no bench Players
  if (player.id === anchorFor(team, call)?.id) return false // the anchor is already on the play
  if (!(isOffenseCall(call) ? OFFENSE_SLOTS : DEFENSE_SLOTS).includes(player.slot)) return false
  const rule = rookie.lineup[call].pick
  if (rule === 'anyWithRating') return ratingFor(player, call) > 0
  return rule.includes(player.slot)
}

/** For the picker: only the Players who can legally be picked, best rating for the call first (+0 included). */
export const pickerList = (team: Team, call: Call) =>
  team.players
    .filter((player) => isEligible(team, call, player))
    .map((player) => ({ player, eligible: true as const, rating: ratingFor(player, call) }))
    .sort((a, b) => b.rating - a.rating)

export const kickerFor = (team: Team): Player | undefined => starters(team).find((pl) => pl.slot === 'K')

export const findPlayer = (team: Team, id: string | null | undefined): Player | undefined =>
  team.players.find((pl) => pl.id === id)
