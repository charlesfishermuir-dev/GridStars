// GridStars Rookie rules, v0.3.1 (playtest).
// EVERY number the game uses lives in this file. Change a number here, not in the engine.
// The most common test knobs (matchup bonus, drives per team) can also be changed in the app's Settings screen.

import type { Card, Player, RatingKey, RulesBook, Settings, Team } from './types'

/**
 * Hands (the app tracks these only for a computer coach): 3 cards to start.
 * Refill and Earn (settings.handRule 'refill', the default since Dec 23 2026): at every new drive both coaches draw
 * up to `refillTo`; the offense draws `earn` after a first down or touchdown; the defense draws `earn` after a sack,
 * turnover or 4th-down stop. The old rule ('classic'): both coaches draw `perDrive` at every new drive, nothing earned.
 */
export const HAND = { start: 3, perDrive: 1, refillTo: 4, earn: 1 }

export const settings: Settings = {
  matchupBonus: 3, // was +2 until Dec 22 2026; older saved games keep their own
  momentumCap: 3,
  momentumPerDrive: 1,
  drivesPerTeam: 4,
  rallyDeficit: 8,
  rallyBonus: 1,

  fieldGoalAdd: 17,
  fieldGoal: [
    { maxDistance: 34, need: 3 },
    { maxDistance: 44, need: 5 },
    { maxDistance: 54, need: 7 },
    // 55+ yards: not allowed
  ],
  puntYards: 40,
  touchbackSpot: 20,
  startSpot: 25,

  touchdownPoints: 7,
  fieldGoalPoints: 3,
  safetyPoints: 2,
  shootoutSpot: 10,

  momentumBigPlay: 1,
  momentumDefenseDoubles: 1,
  momentumSack: 1,
  momentumFourthDown: 1,
  momentumTurnover: 2,
  doublesWinBy: 2,

  handRule: 'refill', // Refill and Earn since Dec 23 2026; games saved before keep the old rule (no handRule = 'classic')
  onsideKick: true, // since Dec 23 2026; games saved before have no onside kicks
}

/**
 * Onside kick (settings.onsideKick): right after a touchdown, a team that's still behind may try one, once per game.
 * Roll one die: `need` or more and the kicking team gets the ball at `recoverSpot` (own yard line) with an extra drive
 * that doesn't count against its drives. Otherwise the other team starts its normal drive at `missSpot`
 * (its own 55 = the kicking team's 45).
 */
export const ONSIDE = { need: 6, recoverSpot: 50, missSpot: 55 }

const p = (
  id: string, slot: Player['slot'], name: string, club: string, stars: number,
  ratings: Player['ratings'], bench = false,
): Player => ({ id, slot, name, club, stars, bench, ratings })

/** The Player's named Pro ability, as printed on the card (+1 toward Stars; the ability itself isn't used in Rookie). */
const pro = (ability: string, pl: Player): Player => ({ ...pl, pro: ability })

const card = (
  id: string, name: string, copies: number, side: Card['side'], useWith: Card['useWith'],
  cost: number, text: string, effect: Card['effect'],
): Card => ({ id, name, copies, side, useWith, cost, text, effect })

export const thunderHawks: Team = {
  id: 'hawks',
  name: 'Thunder Hawks',
  short: 'Hawks',
  color: '#e8a317',
  players: [
    pro('Quick Rhythm', p('hawks-qb', 'QB', 'Everest Muir', 'Dragons', 5, { SHORT: 3, DEEP: 2, RUN: 1, READ: 2 })),
    p('hawks-rb', 'RB', 'Milo Grant', 'Bighorns', 3, { RUN: 1, SHORT: 2, BLOCK: 1 }),
    pro('Slot Technician', p('hawks-wr1', 'WR', 'Tre Kestrel', 'Dragons', 4, { SHORT: 3, YAC: 2 })),
    // Maddox starts and Rio goes to the bench (Dec 22 2026): Hawks DEEP was Everest +2 + 0 = +2, now +5.
    // Ids are unchanged, so saved games still find both Players.
    pro('Deep Threat', p('hawks-bwr1', 'WR', 'Maddox Muir', 'Dragons', 4, { SHORT: 1, DEEP: 3 })),
    p('hawks-ol', 'OL', 'Gideon Pryor', 'Dragons', 1, { RUN: 1, BLOCK: 1 }),
    p('hawks-k', 'K', 'Pip Laurent', 'Dragons', 1, { KICK: 1 }),
    p('hawks-dl', 'DL', 'Bram Osei', 'Bighorns', 2, { 'RUN STOP': 2, BLITZ: 1 }),
    // BLITZ +1 added Dec 22 2026 (balance: Hawks BLITZ +1 → +2).
    pro('Thumper', p('hawks-lb', 'LB', 'Kenji Vale', 'Dragons', 4, { 'RUN STOP': 2, BLITZ: 1, COVER: 1 })),
    pro('Ball Hawk', p('hawks-cb1', 'CB', 'Nia Castillo', 'Dragons', 3, { COVER: 2, BALL: 2 })),
    p('hawks-cb2', 'CB', 'Ari Moss', 'Glaciers', 1, { COVER: 1, BALL: 1 }),
    pro('Robber', p('hawks-s', 'S', 'Jude Rennick', 'Gales', 3, { COVER: 2, 'RUN STOP': 1, BALL: 1 })),
    p('hawks-wr2', 'WR', 'Rio Banks', 'Gales', 3, { SHORT: 2, RUN: 1, YAC: 2 }, true),
    p('hawks-bwr2', 'WR', 'Dez Harlan', 'Bighorns', 3, { SHORT: 1, DEEP: 1, CONTEST: 3 }, true),
    p('hawks-bcb', 'CB', 'Lucas Pell', 'Gales', 2, { COVER: 2, BLITZ: 1 }, true),
  ],
  cards: [
    card('quick-slant', 'Quick Slant', 2, 'offense', ['SHORT'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('hot-route', 'Hot Route', 2, 'offense', ['SHORT'], 0, '+2 if the defense called BLITZ',
      { kind: 'ifOpponentCall', call: 'BLITZ', bonus: 2 }),
    card('draw-play', 'Draw Play', 2, 'offense', ['RUN'], 0, '+2 if the defense called BLITZ',
      { kind: 'ifOpponentCall', call: 'BLITZ', bonus: 2 }),
    card('go-route', 'Go Route', 2, 'offense', ['DEEP'], 1, '+2', { kind: 'flat', bonus: 2 }),
    card('play-action', 'Play Action', 1, 'offense', ['SHORT', 'DEEP'], 1, '+3 if the defense called RUN STOP',
      { kind: 'ifOpponentCall', call: 'RUN STOP', bonus: 3 }),
    card('wr-reverse', 'WR Reverse', 1, 'offense', ['RUN'], 1, "A WR carries the ball. Add the WR's YAC. RUN STOP gets no matchup bonus.",
      { kind: 'wrReverse', noMatchupFor: 'RUN STOP' }),
    card('cover-2', 'Cover 2', 3, 'defense', ['COVER'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('gap-control', 'Gap Control', 2, 'defense', ['RUN STOP'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('qb-spy', 'QB Spy', 2, 'defense', ['RUN STOP'], 1, "+1; +3 instead if the offense's ball carrier is the QB",
      { kind: 'qbSpy', bonus: 1, qbBonus: 3 }),
    card('press-man', 'Press Man', 1, 'defense', ['COVER'], 1, '+1; +2 instead if your picked Player has COVER +2 or more',
      { kind: 'pressMan', bonus: 1, strongBonus: 2, strongCover: 2 }),
    card('fire-zone', 'Fire Zone', 2, 'defense', ['BLITZ'], 1, "If the offense called SHORT, it doesn't get its matchup bonus",
      { kind: 'cancelOffenseMatchup', offenseCall: 'SHORT' }),
  ],
}

export const cyclones: Team = {
  id: 'cyclones',
  name: 'Cyclones',
  short: 'Cyclones',
  color: '#3b82f6',
  players: [
    // DEEP +1 → +2 Dec 22 2026 (balance: Cyclones DEEP +2 → +3).
    pro('Read Master', p('cyc-qb', 'QB', 'Mateo Reyes', 'Glaciers', 5, { SHORT: 1, DEEP: 2, RUN: 2, READ: 3 })),
    pro('Downhill', p('cyc-rb', 'RB', 'Brooks Muir', 'Dragons', 4, { RUN: 3, SHORT: 1 })),
    // SHORT +2 → +3 Dec 22 2026 (balance: Cyclones SHORT +3 → +4; closes the Cyclones–Ironclads gap).
    p('cyc-wr', 'WR', 'Eli Strand', 'Glaciers', 3, { SHORT: 3, CONTEST: 1 }),
    p('cyc-te', 'TE', 'Bo Mattson', 'Bighorns', 2, { SHORT: 1, DEEP: 1, BLOCK: 2 }),
    pro('Road Grader', p('cyc-ol', 'OL', 'Anders Wahl', 'Glaciers', 3, { RUN: 2, BLOCK: 1 })),
    p('cyc-k', 'K', 'Finn Aas', 'Glaciers', 1, { KICK: 1 }),
    pro('Strip Rush', p('cyc-dl', 'DL', 'Nova Sterling', 'Gales', 3, { BLITZ: 3 })),
    pro('Heat', p('cyc-lb', 'LB', 'Rook Halvorsen', 'Glaciers', 4, { 'RUN STOP': 2, BLITZ: 2 })),
    p('cyc-cb1', 'CB', 'Theo Brandt', 'Bighorns', 2, { COVER: 2, BALL: 1 }),
    p('cyc-cb2', 'CB', 'Ines Calloway', 'Bighorns', 2, { COVER: 1, BLITZ: 2 }),
    p('cyc-s', 'S', 'Mara Lind', 'Glaciers', 3, { COVER: 2, 'RUN STOP': 1, BLITZ: 1 }),
    p('cyc-brb', 'RB', 'Juno Price', 'Gales', 3, { RUN: 2, SHORT: 2 }, true),
    pro('Spy', p('cyc-blb', 'LB', 'Gus Varga', 'Bighorns', 3, { 'RUN STOP': 1, COVER: 2 }, true)),
    pro('Run Stuffer', p('cyc-bdl', 'DL', 'Ike Frostad', 'Glaciers', 3, { 'RUN STOP': 2, BLITZ: 1 }, true)),
  ],
  cards: [
    card('inside-zone', 'Inside Zone', 2, 'offense', ['RUN'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('counter', 'Counter', 1, 'offense', ['RUN'], 1, '+2 if the defense called BLITZ',
      { kind: 'ifOpponentCall', call: 'BLITZ', bonus: 2 }),
    card('qb-power', 'QB Power', 1, 'offense', ['RUN'], 1, '+2; only works if the ball carrier is the QB',
      { kind: 'qbPower', bonus: 2 }),
    card('lead-block', 'Lead Block', 2, 'offense', ['RUN'], 0, "Add your TE's BLOCK rating", { kind: 'leadBlock' }),
    card('bootleg', 'Bootleg', 1, 'offense', ['SHORT'], 1, '+3 if the defense called RUN STOP',
      { kind: 'ifOpponentCall', call: 'RUN STOP', bonus: 3 }),
    card('check-down', 'Check-Down', 2, 'offense', ['SHORT'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('rb-screen', 'RB Screen', 2, 'offense', ['SHORT'], 1, 'Your RB is the target. Use his RUN number. +2 if the defense called RUN STOP.',
      { kind: 'rbScreen', call: 'RUN STOP', bonus: 2 }),
    card('avalanche-blitz', 'Avalanche Blitz', 2, 'defense', ['BLITZ'], 0,
      '+1; if you win by 4 or more, the offense loses 1 Momentum',
      { kind: 'avalanche', bonus: 1, winBy: 4, drain: 1 }),
    card('stunt', 'Stunt', 2, 'defense', ['BLITZ'], 1, "If the offense called SHORT, it doesn't get its matchup bonus",
      { kind: 'cancelOffenseMatchup', offenseCall: 'SHORT' }),
    card('safety-over-top', 'Safety Over the Top', 2, 'defense', ['COVER'], 1,
      '+1 if the offense called DEEP; if you win the play, draw a card',
      { kind: 'safetyOverTop', bonus: 1 }),
    card('gap-control', 'Gap Control', 3, 'defense', ['RUN STOP'], 0, '+1', { kind: 'flat', bonus: 1 }),
  ],
}

// Night Owls. Stars and clubs match the printed cards (Stars aren't used in Rookie play).
export const nightOwls: Team = {
  id: 'owls',
  name: 'Night Owls',
  short: 'Owls',
  color: '#5B2A86',
  players: [
    p('owls-qb', 'QB', 'Cal Whitaker', 'Gales', 4, { SHORT: 2, DEEP: 2, RUN: 1, READ: 1 }),
    p('owls-rb', 'RB', 'Dante Ruiz', 'Bighorns', 2, { RUN: 2, SHORT: 1 }),
    p('owls-wr', 'WR', 'Jonah Pike', 'Glaciers', 3, { SHORT: 1, DEEP: 2, YAC: 1 }),
    p('owls-te', 'TE', 'Abby Schiller', 'Gales', 4, { SHORT: 2, DEEP: 2, CONTEST: 3, BLOCK: 1 }),
    p('owls-ol', 'OL', 'Hank Doyle', 'Bighorns', 2, { RUN: 2, BLOCK: 1 }),
    p('owls-k', 'K', 'Lars Pettit', 'Glaciers', 1, { KICK: 1 }),
    p('owls-dl', 'DL', 'Marcus Kane', 'Dragons', 2, { 'RUN STOP': 2, BLITZ: 1 }),
    p('owls-lb', 'LB', 'Noah Schiller', 'Gales', 4, { 'RUN STOP': 2, BLITZ: 2, COVER: 1 }),
    p('owls-cb1', 'CB', 'Zoe Lindqvist', 'Glaciers', 2, { COVER: 2, BALL: 1 }),
    p('owls-cb2', 'CB', 'Ruby Okoro', 'Bighorns', 2, { COVER: 1, BLITZ: 1 }),
    p('owls-s', 'S', 'Wes Calder', 'Dragons', 2, { COVER: 2, 'RUN STOP': 1 }),
    p('owls-bwr', 'WR', 'Kit Navarro', 'Gales', 2, { SHORT: 2, YAC: 2 }, true),
    p('owls-brb', 'RB', 'Arlo Fenn', 'Glaciers', 3, { RUN: 2, SHORT: 2 }, true),
    p('owls-blb', 'LB', 'Sully Boone', 'Bighorns', 2, { 'RUN STOP': 1, COVER: 2 }, true),
  ],
  cards: [
    card('jump-ball', 'Jump Ball', 1, 'offense', ['DEEP'], 1, 'Your TE must be the target. Add your TE\'s CONTEST number.', { kind: 'jumpBall' }),
    card('quick-slant', 'Quick Slant', 2, 'offense', ['SHORT'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('screen-pass', 'Screen Pass', 2, 'offense', ['SHORT'], 0, '+2 if the defense called BLITZ',
      { kind: 'ifOpponentCall', call: 'BLITZ', bonus: 2 }),
    card('inside-zone', 'Inside Zone', 2, 'offense', ['RUN'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('draw-play', 'Draw Play', 1, 'offense', ['RUN'], 0, '+2 if the defense called BLITZ',
      { kind: 'ifOpponentCall', call: 'BLITZ', bonus: 2 }),
    card('play-action', 'Play Action', 1, 'offense', ['SHORT', 'DEEP'], 1, '+3 if the defense called RUN STOP',
      { kind: 'ifOpponentCall', call: 'RUN STOP', bonus: 3 }),
    card('wr-reverse', 'WR Reverse', 1, 'offense', ['RUN'], 1, "A WR carries the ball. Add the WR's YAC. RUN STOP gets no matchup bonus.",
      { kind: 'wrReverse', noMatchupFor: 'RUN STOP' }),
    card('cover-2', 'Cover 2', 2, 'defense', ['COVER'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('bracket-coverage', 'Bracket Coverage', 2, 'defense', ['COVER'], 1, '+2 if the offense called DEEP',
      { kind: 'ifOpponentCall', call: 'DEEP', bonus: 2 }),
    card('gap-control', 'Gap Control', 2, 'defense', ['RUN STOP'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('qb-spy', 'QB Spy', 1, 'defense', ['RUN STOP'], 1, "+1; +3 instead if the offense's ball carrier is the QB",
      { kind: 'qbSpy', bonus: 1, qbBonus: 3 }),
    card('zone-blitz', 'Zone Blitz', 2, 'defense', ['BLITZ'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('stunt', 'Stunt', 1, 'defense', ['BLITZ'], 1, "If the offense called SHORT, it doesn't get its matchup bonus",
      { kind: 'cancelOffenseMatchup', offenseCall: 'SHORT' }),
  ],
}

// Ironclads (added Dec 22 2026). Stars and clubs match the printed cards (Stars aren't used in Rookie play).
export const ironclads: Team = {
  id: 'ironclads',
  name: 'Ironclads',
  short: 'Ironclads',
  color: '#B4530F',
  players: [
    p('iron-qb', 'QB', 'Cole Brannigan', 'Bighorns', 2, { SHORT: 1, DEEP: 1, RUN: 1 }),
    p('iron-rb', 'RB', 'Tank Okafor', 'Bighorns', 3, { RUN: 3, SHORT: 1 }),
    // SHORT +2 → +3 Dec 22 2026 (balance: Ironclads SHORT +3 → +4; Lab version A).
    p('iron-wr', 'WR', 'Jalen Frost', 'Glaciers', 4, { SHORT: 3, DEEP: 2, YAC: 1 }),
    p('iron-te', 'TE', 'Hollis Grey', 'Dragons', 2, { SHORT: 1, DEEP: 1, BLOCK: 2 }),
    p('iron-ol', 'OL', 'Ed Lund', 'Glaciers', 1, { RUN: 1, BLOCK: 1 }),
    p('iron-k', 'K', 'Nils Ekberg', 'Glaciers', 1, { KICK: 2 }),
    p('iron-dl', 'DL', 'Bruno Vance', 'Dragons', 4, { 'RUN STOP': 2, BLITZ: 3 }),
    // RUN STOP +1 (lowered from +2 before release).
    p('iron-lb', 'LB', 'Dakota Rhee', 'Gales', 2, { 'RUN STOP': 1, BLITZ: 2 }),
    p('iron-cb1', 'CB', 'Sage Whitfield', 'Gales', 3, { COVER: 2, BLITZ: 1, BALL: 1 }),
    p('iron-cb2', 'CB', 'Remy Cole', 'Bighorns', 2, { COVER: 1, BALL: 2 }),
    p('iron-s', 'S', 'Quinn Mercer', 'Dragons', 2, { COVER: 2, 'RUN STOP': 1 }),
    p('iron-bdl', 'DL', 'Ty Abara', 'Gales', 2, { BLITZ: 2, 'RUN STOP': 1 }, true),
    p('iron-brb', 'RB', 'Leo Pratt', 'Glaciers', 2, { RUN: 2, SHORT: 1 }, true),
    p('iron-bs', 'S', 'Mack Ferris', 'Bighorns', 2, { COVER: 2, BALL: 1 }, true),
  ],
  cards: [
    card('inside-zone', 'Inside Zone', 2, 'offense', ['RUN'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('lead-block', 'Lead Block', 1, 'offense', ['RUN'], 0, "Add your TE's BLOCK rating", { kind: 'leadBlock' }),
    card('counter', 'Counter', 1, 'offense', ['RUN'], 1, '+2 if the defense called BLITZ',
      { kind: 'ifOpponentCall', call: 'BLITZ', bonus: 2 }),
    card('quick-slant', 'Quick Slant', 2, 'offense', ['SHORT'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('check-down', 'Check-Down', 2, 'offense', ['SHORT'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('play-action', 'Play Action', 1, 'offense', ['SHORT', 'DEEP'], 1, '+3 if the defense called RUN STOP',
      { kind: 'ifOpponentCall', call: 'RUN STOP', bonus: 3 }),
    card('gap-control', 'Gap Control', 2, 'defense', ['RUN STOP'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('qb-spy', 'QB Spy', 1, 'defense', ['RUN STOP'], 1, "+1; +3 instead if the offense's ball carrier is the QB",
      { kind: 'qbSpy', bonus: 1, qbBonus: 3 }),
    card('cover-2', 'Cover 2', 2, 'defense', ['COVER'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('press-man', 'Press Man', 1, 'defense', ['COVER'], 1, '+1; +2 instead if your picked Player has COVER +2 or more',
      { kind: 'pressMan', bonus: 1, strongBonus: 2, strongCover: 2 }),
    card('zone-blitz', 'Zone Blitz', 2, 'defense', ['BLITZ'], 0, '+1', { kind: 'flat', bonus: 1 }),
    card('stunt', 'Stunt', 1, 'defense', ['BLITZ'], 1, "If the offense called SHORT, it doesn't get its matchup bonus",
      { kind: 'cancelOffenseMatchup', offenseCall: 'SHORT' }),
    card('strip-sack', 'Strip Sack', 2, 'defense', ['BLITZ'], 1, "If this play is a sack, the ball comes loose: it's your ball.",
      { kind: 'stripSack' }),
  ],
}

/**
 * Rating changes to the rules-file rosters. A team saved from Settings before the change gets it too,
 * as long as that Player's ratings were still exactly the old ones (a coach's own edits are kept).
 */
export const ROSTER_UPDATES: { teamId: string; playerId: string; from: Player['ratings']; to: Player['ratings'] }[] = [
  { teamId: 'hawks', playerId: 'hawks-lb', from: { 'RUN STOP': 2, COVER: 1 }, to: { 'RUN STOP': 2, BLITZ: 1, COVER: 1 } },
  { teamId: 'cyclones', playerId: 'cyc-qb', from: { SHORT: 1, DEEP: 1, RUN: 2, READ: 3 }, to: { SHORT: 1, DEEP: 2, RUN: 2, READ: 3 } },
  { teamId: 'cyclones', playerId: 'cyc-wr', from: { SHORT: 2, CONTEST: 1 }, to: { SHORT: 3, CONTEST: 1 } },
  { teamId: 'ironclads', playerId: 'iron-wr', from: { SHORT: 2, DEEP: 2, YAC: 1 }, to: { SHORT: 3, DEEP: 2, YAC: 1 } },
]

/**
 * Lineup swaps (who starts, who's on the bench). A team saved from Settings before the swap gets it too,
 * as long as every Player in the swap still has the old bench setting (a coach's own lineup is kept).
 */
/**
 * Stars (printed on each card) come from the ratings:
 *   every call rating (RUN, SHORT, DEEP, RUN STOP, COVER, BLITZ) counts in full,
 *   every extra (READ, YAC, CONTEST, BLOCK, BALL, KICK) counts half,
 *   +1 if the card has a named Pro ability.
 * Then: 0–1.5 = 1★, 2–3 = 2★, 3.5–4.5 = 3★, 5–6 = 4★, 6.5 and up = 5★.
 * Stars don't change any play math.
 */
export const STAR_RULE = {
  calls: ['RUN', 'SHORT', 'DEEP', 'RUN STOP', 'COVER', 'BLITZ'] as RatingKey[],
  extras: ['READ', 'YAC', 'CONTEST', 'BLOCK', 'BALL', 'KICK'] as RatingKey[],
  extraWeight: 0.5,
  proBonus: 1,
  /** highest score for each Star count, 1★ to 4★; anything above the last is 5★ */
  bands: [1.5, 3, 4.5, 6],
  min: 1,
  max: 5,
}

/**
 * Stars changed to match the printed cards (Dec 22 2026). A team saved from Settings gets the new Stars
 * only if that Player still has the old printed Stars (Stars a coach typed in are kept).
 */
export const STAR_UPDATES: { teamId: string; playerId: string; from: number; to: number }[] = [
  { teamId: 'hawks', playerId: 'hawks-qb', from: 4, to: 5 },
  { teamId: 'hawks', playerId: 'hawks-rb', from: 2, to: 3 },
  { teamId: 'hawks', playerId: 'hawks-wr1', from: 3, to: 4 },
  { teamId: 'hawks', playerId: 'hawks-bwr1', from: 3, to: 4 },
  { teamId: 'hawks', playerId: 'hawks-ol', from: 2, to: 1 },
  { teamId: 'hawks', playerId: 'hawks-k', from: 2, to: 1 },
  { teamId: 'hawks', playerId: 'hawks-dl', from: 3, to: 2 },
  { teamId: 'hawks', playerId: 'hawks-lb', from: 3, to: 4 },
  { teamId: 'hawks', playerId: 'hawks-cb1', from: 4, to: 3 },
  { teamId: 'hawks', playerId: 'hawks-cb2', from: 2, to: 1 },
  { teamId: 'hawks', playerId: 'hawks-wr2', from: 2, to: 3 },
  { teamId: 'hawks', playerId: 'hawks-bwr2', from: 2, to: 3 },
  { teamId: 'hawks', playerId: 'hawks-bcb', from: 3, to: 2 },
  { teamId: 'cyclones', playerId: 'cyc-qb', from: 4, to: 5 },
  { teamId: 'cyclones', playerId: 'cyc-rb', from: 3, to: 4 },
  { teamId: 'cyclones', playerId: 'cyc-wr', from: 2, to: 3 },
  { teamId: 'cyclones', playerId: 'cyc-k', from: 2, to: 1 },
  { teamId: 'cyclones', playerId: 'cyc-blb', from: 2, to: 3 },
  { teamId: 'owls', playerId: 'owls-qb', from: 3, to: 4 },
  { teamId: 'owls', playerId: 'owls-rb', from: 3, to: 2 },
  { teamId: 'owls', playerId: 'owls-wr', from: 2, to: 3 },
  { teamId: 'owls', playerId: 'owls-ol', from: 3, to: 2 },
  { teamId: 'owls', playerId: 'owls-k', from: 2, to: 1 },
  { teamId: 'owls', playerId: 'owls-dl', from: 3, to: 2 },
  { teamId: 'owls', playerId: 'owls-cb1', from: 3, to: 2 },
  { teamId: 'owls', playerId: 'owls-s', from: 3, to: 2 },
  { teamId: 'owls', playerId: 'owls-brb', from: 2, to: 3 },
  { teamId: 'ironclads', playerId: 'iron-wr', from: 3, to: 4 },
  { teamId: 'ironclads', playerId: 'iron-ol', from: 2, to: 1 },
  { teamId: 'ironclads', playerId: 'iron-k', from: 3, to: 1 },
  { teamId: 'ironclads', playerId: 'iron-lb', from: 3, to: 2 },
  { teamId: 'ironclads', playerId: 'iron-s', from: 3, to: 2 },
]

/**
 * Refill and Earn (Dec 23 2026): every Rookie deck grows from 13 to 20 cards. A team saved from Settings gets the
 * new copies too, as long as that card's copies were still the old number. Saved games keep the deck they started with.
 */
export const DECK_UPDATES: { teamId: string; cardId: string; from: number; to: number }[] = [
  { teamId: 'hawks', cardId: 'hot-route', from: 1, to: 2 },
  { teamId: 'hawks', cardId: 'draw-play', from: 1, to: 2 },
  { teamId: 'hawks', cardId: 'go-route', from: 1, to: 2 },
  { teamId: 'hawks', cardId: 'gap-control', from: 1, to: 2 },
  { teamId: 'hawks', cardId: 'qb-spy', from: 1, to: 2 },
  { teamId: 'hawks', cardId: 'fire-zone', from: 1, to: 2 },
  { teamId: 'hawks', cardId: 'cover-2', from: 2, to: 3 },
  { teamId: 'cyclones', cardId: 'check-down', from: 1, to: 2 },
  { teamId: 'cyclones', cardId: 'rb-screen', from: 1, to: 2 },
  { teamId: 'cyclones', cardId: 'lead-block', from: 1, to: 2 },
  { teamId: 'cyclones', cardId: 'gap-control', from: 1, to: 3 },
  { teamId: 'cyclones', cardId: 'safety-over-top', from: 1, to: 2 },
  { teamId: 'cyclones', cardId: 'stunt', from: 1, to: 2 },
  { teamId: 'owls', cardId: 'quick-slant', from: 1, to: 2 },
  { teamId: 'owls', cardId: 'inside-zone', from: 1, to: 2 },
  { teamId: 'owls', cardId: 'screen-pass', from: 1, to: 2 },
  { teamId: 'owls', cardId: 'cover-2', from: 1, to: 2 },
  { teamId: 'owls', cardId: 'gap-control', from: 1, to: 2 },
  { teamId: 'owls', cardId: 'zone-blitz', from: 1, to: 2 },
  { teamId: 'owls', cardId: 'bracket-coverage', from: 1, to: 2 },
  { teamId: 'ironclads', cardId: 'inside-zone', from: 1, to: 2 },
  { teamId: 'ironclads', cardId: 'quick-slant', from: 1, to: 2 },
  { teamId: 'ironclads', cardId: 'check-down', from: 1, to: 2 },
  { teamId: 'ironclads', cardId: 'gap-control', from: 1, to: 2 },
  { teamId: 'ironclads', cardId: 'cover-2', from: 1, to: 2 },
  { teamId: 'ironclads', cardId: 'zone-blitz', from: 1, to: 2 },
  { teamId: 'ironclads', cardId: 'strip-sack', from: 1, to: 2 },
]

export const LINEUP_UPDATES: { teamId: string; bench: Record<string, boolean> }[] = [
  { teamId: 'hawks', bench: { 'hawks-bwr1': false, 'hawks-wr2': true } }, // Maddox starts, Rio to the bench
]

export const rookie: RulesBook = {
  version: 'Rookie v0.3.1',
  mode: 'Rookie',
  settings,
  matchup: {
    RUN: { 'RUN STOP': 'defense', BLITZ: 'even', COVER: 'offense' },
    SHORT: { 'RUN STOP': 'even', BLITZ: 'offense', COVER: 'defense' },
    DEEP: { 'RUN STOP': 'offense', BLITZ: 'defense', COVER: 'even' },
  },
  lineup: {
    // Any starting ball carrier can run it, even with no RUN number (+0). Changed Dec 22 2026; was 'anyWithRating'.
    RUN: { anchor: 'OL', pick: ['RB', 'QB', 'WR', 'TE'] },
    SHORT: { anchor: 'QB', pick: ['WR', 'TE', 'RB'] },
    DEEP: { anchor: 'QB', pick: ['WR', 'TE'] },
    // Any starting defender can be the defense's playmaker, even with +0 for the call (changed Dec 22 2026).
    'RUN STOP': { anchor: 'DL', pick: ['LB', 'S', 'CB', 'DL'] },
    BLITZ: { anchor: 'DL', pick: ['LB', 'S', 'CB', 'DL'] },
    COVER: { anchor: 'S', pick: ['CB', 'LB', 'S', 'DL'] },
  },
  // Margin = offense total - defense total. Rows cover every margin from -infinity to +infinity.
  resultChart: [
    { min: -Infinity, max: -7, RUN: { kind: 'fumble' }, SHORT: { kind: 'interception' }, DEEP: { kind: 'interception' } },
    { min: -6, max: -6, RUN: { kind: 'gain', yards: -1 }, SHORT: { kind: 'interception' }, DEEP: { kind: 'interception' } },
    { min: -5, max: -4, RUN: { kind: 'gain', yards: -1 }, SHORT: { kind: 'sackOrIncomplete', yards: -7 }, DEEP: { kind: 'sackOrIncomplete', yards: -7 } },
    { min: -3, max: -1, RUN: { kind: 'gain', yards: 2 }, SHORT: { kind: 'incomplete' }, DEEP: { kind: 'incomplete' } },
    { min: 0, max: 0, RUN: { kind: 'gain', yards: 5 }, SHORT: { kind: 'gain', yards: 7 }, DEEP: { kind: 'incomplete' } },
    { min: 1, max: 2, RUN: { kind: 'gain', yards: 5 }, SHORT: { kind: 'gain', yards: 7 }, DEEP: { kind: 'gain', yards: 20 } },
    { min: 3, max: 3, RUN: { kind: 'gain', yards: 8 }, SHORT: { kind: 'gain', yards: 11 }, DEEP: { kind: 'gain', yards: 20 } },
    { min: 4, max: 5, RUN: { kind: 'gain', yards: 8 }, SHORT: { kind: 'gain', yards: 11 }, DEEP: { kind: 'gain', yards: 30 } },
    { min: 6, max: 6, RUN: { kind: 'gain', yards: 14 }, SHORT: { kind: 'gain', yards: 18 }, DEEP: { kind: 'gain', yards: 30 } },
    { min: 7, max: Infinity, RUN: { kind: 'gain', yards: 14 }, SHORT: { kind: 'gain', yards: 18 }, DEEP: { kind: 'gain', yards: 50 } },
  ],
  teams: [thunderHawks, cyclones, nightOwls, ironclads],
}

export default rookie
