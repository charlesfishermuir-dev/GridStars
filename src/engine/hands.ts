// Real hands for games against the computer (printed Rookie rules).
//
// Hands are never stored: like everything else, they're worked out from the saved game (setup + plays), so Undo
// and replay always give the same hands. Each team has its own deck, shuffled from setup.hands.seed:
//   - deal 3 cards to each side (the person may redraw their 3 once, before the first snap)
//   - Refill and Earn (the default): each new drive, both sides draw up to 4 (so 4 cards at the first snap);
//     the offense draws 1 after a first down or touchdown; the defense draws 1 after a sack, turnover or 4th-down stop
//   - the old rule (settings.handRule 'classic', or a game saved before Dec 23 2026): each new drive, both sides draw 1
//   - a played card (worked or a trick) leaves the hand for that team's discard pile
//   - Safety Over the Top winning a play: that team draws 1
//   - an empty deck: shuffle that team's discard pile into a new deck
// Two-player games don't use any of this: players hold paper cards.

import { HAND } from '../rules/rookie-v0.3.1'
import type { Call, Card, Team } from '../rules/types'
import { findCard, replay } from './game'
import type { GameSetup, GameState, PlayRecord, SavedGame, Side } from './types'

/** Refill and Earn is on for this game (missing in games saved before it existed: the old rule). */
export const refillAndEarn = (setup: GameSetup): boolean => setup.settings.handRule === 'refill'

/**
 * Refill and Earn: who earns a card on this play. The offense for a first down or touchdown; the defense for a
 * sack, turnover (interception, fumble, strip sack) or 4th-down stop. Applies in paper games too (the app shows a toast).
 */
export function cardEarns(setup: GameSetup, r: PlayRecord): Side[] {
  if (!refillAndEarn(setup) || r.kind !== 'play') return []
  const out: Side[] = []
  if (r.firstDown || r.touchdown) out.push(r.offense)
  if (r.result === 'sack' || r.turnover || r.turnoverOnDowns) out.push(r.defense)
  return out
}

export interface HandSetup {
  seed: number
  /** the play (log index) at which hands were dealt: 0 for new games, later for games reopened from before hands existed */
  start: number
  /** the person used their one redraw (per side) */
  redraw?: [boolean, boolean]
}

export interface SideCards {
  hand: string[]
  deck: string[]
  discard: string[]
  /** times the discard pile was shuffled into a new deck */
  reshuffles: number
}

// Same mixing as the computer coach's seeds (copied here so this file doesn't import the coach).
function mix(...parts: number[]): number {
  let h = 2166136261
  for (const p of parts) {
    h ^= p >>> 0
    h = Math.imul(h, 16777619)
    h ^= h >>> 13
  }
  return h >>> 0
}
function rngFrom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function shuffle<T>(items: T[], seed: number): T[] {
  const out = [...items]
  const rng = rngFrom(seed)
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** The deck as card ids, one per copy. */
export const deckIds = (team: Team): string[] => team.cards.flatMap((c) => Array.from({ length: c.copies }, () => c.id))

/** Real hands are used when a computer coach is playing (or the game says so). */
export const usesHands = (setup: GameSetup): boolean => !!setup.hands || !!setup.computer?.some(Boolean)

/** The person's side in a game against the computer (null if both or neither are computers). */
export function personSide(setup: GameSetup): Side | null {
  const c = setup.computer
  if (!c || (!!c[0] === !!c[1])) return null
  return c[0] ? 1 : 0
}

export function handSetup(setup: GameSetup): HandSetup {
  return setup.hands ?? { seed: mix(setup.computer?.[0]?.seed ?? 1, setup.computer?.[1]?.seed ?? 2, 77), start: 0 }
}

const REDRAW = 1000

/** Both sides' hand, deck and discard pile right now. */
export function handsAt(setup: GameSetup, state: GameState): [SideCards, SideCards] {
  const hs = handSetup(setup)
  const sides = ([0, 1] as Side[]).map((side): SideCards => ({
    hand: [], deck: shuffle(deckIds(setup.teams[side]), mix(hs.seed, side, 0)), discard: [], reshuffles: 0,
  })) as [SideCards, SideCards]

  const draw = (side: Side, n: number) => {
    const s = sides[side]
    for (let k = 0; k < n; k++) {
      if (s.deck.length === 0) {
        if (s.discard.length === 0) return
        s.reshuffles += 1
        s.deck = shuffle(s.discard, mix(hs.seed, side, s.reshuffles))
        s.discard = []
      }
      s.hand.push(s.deck.shift()!)
    }
  }

  // Deal.
  for (const side of [0, 1] as Side[]) draw(side, HAND.start)
  for (const side of [0, 1] as Side[]) {
    if (!hs.redraw?.[side]) continue
    const s = sides[side]
    s.deck = shuffle([...s.deck, ...s.hand], mix(hs.seed, side, REDRAW))
    s.hand = []
    draw(side, HAND.start)
  }

  const refill = refillAndEarn(setup)
  // Drives that already existed when hands were dealt don't draw.
  const log = state.log
  let drivesDrawn = hs.start === 0 ? 0 : hs.start < log.length ? log[hs.start].driveIndex + 1 : state.drives.length
  const catchUp = (n: number) => {
    for (; drivesDrawn < n; drivesDrawn++) {
      for (const side of [0, 1] as Side[]) {
        draw(side, refill ? Math.max(0, HAND.refillTo - sides[side].hand.length) : HAND.perDrive)
      }
    }
  }

  for (let i = hs.start; i < log.length; i++) {
    const r = log[i]
    catchUp(r.driveIndex + 1)
    if (r.kind !== 'play') continue
    for (const [side, used] of [[r.offense, r.offenseCard], [r.defense, r.defenseCard]] as const) {
      if (!used) continue
      const s = sides[side]
      const at = s.hand.indexOf(used.cardId)
      if (at < 0) continue // not from this hand (shouldn't happen)
      s.hand.splice(at, 1)
      s.discard.push(used.cardId)
    }
    // "Draw a card": Safety Over the Top when the defense wins the play.
    const dc = r.defenseCard
    if (dc?.status === 'worked' && findCard(setup.teams[r.defense], dc.cardId)?.effect.kind === 'safetyOverTop' && (r.margin ?? 0) < 0) {
      draw(r.defense, 1)
    }
    for (const side of cardEarns(setup, r)) draw(side, HAND.earn)
  }
  catchUp(state.drives.length)
  return sides
}

/** One side's hand as cards. */
export function handCards(setup: GameSetup, state: GameState, side: Side): Card[] {
  const team = setup.teams[side]
  return handsAt(setup, state)[side].hand.map((id) => findCard(team, id)!).filter(Boolean)
}

/** A dead hand: the side has cards, but none of them fit its call. */
export function isDeadHand(hand: Card[], role: 'offense' | 'defense', call: Call): boolean {
  return hand.length > 0 && !hand.some((c) => c.side === role && c.useWith.includes(call))
}

/**
 * A game against the computer saved before real hands existed: deal fresh hands from the next play on.
 * Earlier plays are left exactly as they were. Finished, two-player and already-dealt games are returned as is.
 */
export function withFreshHands(g: SavedGame, seed: number): SavedGame {
  if (g.finished || g.setup.hands || !usesHands(g.setup)) return g
  const start = replay(g.setup, g.actions).log.length
  return { ...g, setup: { ...g.setup, hands: { seed, start } } }
}

/**
 * The person's one redraw of their starting hand: only before the first snap
 * (no play recorded yet), only in a game dealt from kickoff, and only once.
 */
export function canRedraw(setup: GameSetup, actionsSoFar: number, side: Side): boolean {
  if (!usesHands(setup) || setup.computer?.[side] || actionsSoFar > 0) return false
  const hs = handSetup(setup)
  return hs.start === 0 && !hs.redraw?.[side]
}
