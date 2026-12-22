// The Card Database: every Player (all teams, bench included) and every Rookie card, read-only.
// Built from the teams passed in, so it always matches the rosters and decks the app plays with.

import { rookie } from '../rules/rookie-v0.3.1'
import type { Call, Card, Player, RatingKey, Slot, Team } from '../rules/types'

export const ALL_CALLS: Call[] = ['RUN', 'SHORT', 'DEEP', 'RUN STOP', 'COVER', 'BLITZ']
export const ALL_SLOTS: Slot[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'K', 'DL', 'LB', 'CB', 'S']
export const ALL_RATINGS: RatingKey[] = ['SHORT', 'DEEP', 'RUN', 'RUN STOP', 'BLITZ', 'COVER', 'KICK', 'READ', 'YAC', 'CONTEST', 'BLOCK', 'BALL']
const OFFENSE_SLOTS: Slot[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'K']

export interface DeckCount {
  teamId: string
  team: string
  copies: number
}

export interface CardEntry {
  card: Card
  /** which teams' decks have it, and how many copies */
  decks: DeckCount[]
}

export interface PlayerEntry {
  player: Player
  team: Team
}

/** A rating a card reads off one of your Players. */
export interface RatingUse {
  key: RatingKey
  slots: Slot[]
  who: string
}

/** Every card once (grouped by id), with the decks it's in. Order: as first met, team by team. */
export function cardEntries(teams: Team[]): CardEntry[] {
  const byId = new Map<string, CardEntry>()
  for (const t of teams) {
    for (const c of t.cards) {
      const e = byId.get(c.id) ?? { card: c, decks: [] }
      e.decks.push({ teamId: t.id, team: t.name, copies: c.copies })
      byId.set(c.id, e)
    }
  }
  return [...byId.values()]
}

export function playerEntries(teams: Team[]): PlayerEntry[] {
  return teams.flatMap((team) => team.players.map((player) => ({ player, team })))
}

/** Total cards in a team's deck (copies added up). */
export const deckSize = (team: Team) => team.cards.reduce((n, c) => n + c.copies, 0)

/** The Player ratings a card uses, beyond the call's own number. */
export function ratingUses(card: Card): RatingUse[] {
  switch (card.effect.kind) {
    case 'jumpBall': return [{ key: 'CONTEST', slots: ['TE'], who: 'your starting TE (the target)' }]
    case 'leadBlock': return [{ key: 'BLOCK', slots: ['TE'], who: 'your starting TE' }]
    case 'wrReverse': return [{ key: 'YAC', slots: ['WR'], who: 'the WR who carries' }]
    case 'rbScreen': return [{ key: 'RUN', slots: ['RB'], who: 'your starting RB (the target), instead of SHORT' }]
    case 'qbPower': return [{ key: 'RUN', slots: ['QB'], who: 'the QB, who must carry' }]
    case 'pressMan': return [{ key: 'COVER', slots: ['CB', 'LB', 'S', 'DL'], who: `your picked Player (COVER +${card.effect.strongCover} or more for the bigger bonus)` }]
    default: return []
  }
}

/** Cards that use one of this Player's ratings (Abby's CONTEST → Jump Ball). `inDeck`: his own team has it. */
export function cardsUsingPlayer(player: Player, team: Team, teams: Team[]): { entry: CardEntry; key: RatingKey; inDeck: boolean }[] {
  const out: { entry: CardEntry; key: RatingKey; inDeck: boolean }[] = []
  for (const entry of cardEntries(teams)) {
    for (const u of ratingUses(entry.card)) {
      if (u.slots.includes(player.slot) && player.ratings[u.key] !== undefined) {
        out.push({ entry, key: u.key, inDeck: entry.decks.some((d) => d.teamId === team.id) })
      }
    }
  }
  return out
}

/** Calls a Player can be part of (as the anchor or the pick), by position. */
export function callsForSlot(slot: Slot): Call[] {
  return ALL_CALLS.filter((c) => {
    const l = rookie.lineup[c]
    return l.anchor === slot || (Array.isArray(l.pick) && l.pick.includes(slot))
  })
}

export const playerSide = (p: Player): 'offense' | 'defense' => (OFFENSE_SLOTS.includes(p.slot) ? 'offense' : 'defense')

export interface DbFilter {
  team: string | null
  slot: Slot | null
  call: Call | null
  side: 'offense' | 'defense' | null
}

export function filterPlayers(list: PlayerEntry[], f: DbFilter): PlayerEntry[] {
  return list.filter(({ player, team }) =>
    (!f.team || team.id === f.team) &&
    (!f.slot || player.slot === f.slot) &&
    (!f.call || callsForSlot(player.slot).includes(f.call)) &&
    (!f.side || playerSide(player) === f.side))
}

export function filterCards(list: CardEntry[], f: DbFilter): CardEntry[] {
  return list.filter(({ card, decks }) =>
    (!f.team || decks.some((d) => d.teamId === f.team)) &&
    (!f.slot || ratingUses(card).some((u) => u.slots.includes(f.slot!))) &&
    (!f.call || card.useWith.includes(f.call)) &&
    (!f.side || card.side === f.side))
}
