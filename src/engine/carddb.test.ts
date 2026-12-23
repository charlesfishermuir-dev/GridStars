import { describe, expect, it } from 'vitest'
import { cyclones, nightOwls, rookie, thunderHawks } from '../rules/rookie-v0.3.1'
import { cardEntries, cardsUsingPlayer, deckSize, filterCards, filterPlayers, playerEntries } from './carddb'

const teams = rookie.teams
const none = { team: null, slot: null, call: null, side: null }

describe('card database', () => {
  it('decks are 20 / 20 / 20 (Refill and Earn, Dec 23 2026)', () => {
    expect(deckSize(thunderHawks)).toBe(20)
    expect(deckSize(cyclones)).toBe(20)
    expect(deckSize(nightOwls)).toBe(20)
  })

  it("lists exactly the cards in each team's deck, with the right copies", () => {
    const db = cardEntries(teams)
    for (const t of teams) {
      const fromDb = db
        .filter((e) => e.decks.some((d) => d.teamId === t.id))
        .map((e) => [e.card.id, e.decks.find((d) => d.teamId === t.id)!.copies])
        .sort()
      const fromDeck = t.cards.map((c) => [c.id, c.copies]).sort()
      expect(fromDb).toEqual(fromDeck)
      expect(filterCards(db, { ...none, team: t.id }).reduce((n, e) => n + e.decks.find((d) => d.teamId === t.id)!.copies, 0)).toBe(20)
    }
  })

  it('every card appears once, and shared cards list every deck', () => {
    const db = cardEntries(teams)
    expect(new Set(db.map((e) => e.card.id)).size).toBe(db.length)
    const wr = db.find((e) => e.card.id === 'wr-reverse')!
    expect(wr.decks.map((d) => d.teamId).sort()).toEqual(['hawks', 'owls'])
    const qs = db.find((e) => e.card.id === 'quick-slant')!
    expect(qs.decks).toEqual([{ teamId: 'hawks', team: 'Thunder Hawks', copies: 2 }, { teamId: 'owls', team: 'Night Owls', copies: 2 }, { teamId: 'ironclads', team: 'Ironclads', copies: 2 }])
  })

  it('lists every Player, bench included', () => {
    expect(playerEntries(teams).length).toBe(teams.reduce((n, t) => n + t.players.length, 0))
    expect(filterPlayers(playerEntries(teams), none).some((p) => p.player.bench)).toBe(true)
  })

  it("links extra ratings to the cards that use them", () => {
    const abby = nightOwls.players.find((p) => p.name.startsWith('Abby'))!
    const uses = cardsUsingPlayer(abby, nightOwls, teams).map((u) => `${u.key}:${u.entry.card.name}:${u.inDeck}`)
    expect(uses).toContain('CONTEST:Jump Ball:true')
    expect(uses).toContain('BLOCK:Lead Block:false')
    const rio = thunderHawks.players.find((p) => p.name.startsWith('Rio'))!
    expect(cardsUsingPlayer(rio, thunderHawks, teams).map((u) => `${u.key}:${u.entry.card.name}:${u.inDeck}`)).toEqual(['YAC:WR Reverse:true'])
  })

  it('filters by team, position, call and type', () => {
    const db = cardEntries(teams)
    expect(filterCards(db, { ...none, call: 'DEEP' }).map((e) => e.card.id).sort()).toEqual(['go-route', 'jump-ball', 'play-action'])
    expect(filterCards(db, { ...none, side: 'defense' }).every((e) => e.card.side === 'defense')).toBe(true)
    expect(filterCards(db, { ...none, slot: 'TE' }).map((e) => e.card.id).sort()).toEqual(['jump-ball', 'lead-block'])
    const ps = filterPlayers(playerEntries(teams), { ...none, team: 'cyclones', side: 'defense', call: 'COVER' })
    expect(ps.length).toBeGreaterThan(0)
    expect(ps.every((p) => p.team.id === 'cyclones' && ['CB', 'LB', 'S', 'DL'].includes(p.player.slot))).toBe(true)
  })
})
