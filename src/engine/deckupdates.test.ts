import { beforeEach, describe, expect, it } from 'vitest'
import { DECK_UPDATES, cyclones, thunderHawks } from '../rules/rookie-v0.3.1'
import type { Team } from '../rules/types'
import { loadTeams } from '../store'

const mem = new Map<string, string>()
beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  }
})
const size = (t: Team) => t.cards.reduce((n, c) => n + c.copies, 0)

/** A team as it was saved from Settings before Dec 23 2026: the old 13-card deck. */
function oldDeck(t: Team): Team {
  const old = structuredClone(t)
  for (const u of DECK_UPDATES.filter((x) => x.teamId === t.id)) old.cards.find((c) => c.id === u.cardId)!.copies = u.from
  return old
}

describe('Refill and Earn decks reach saved teams', () => {
  it('a team saved with the old 13-card deck gets the 20-card deck', () => {
    expect(size(oldDeck(thunderHawks))).toBe(13)
    mem.set('gridstars.teams', JSON.stringify([oldDeck(thunderHawks), oldDeck(cyclones)]))
    const teams = loadTeams()
    expect(size(teams.find((t) => t.id === 'hawks')!)).toBe(20)
    expect(size(teams.find((t) => t.id === 'cyclones')!)).toBe(20)
    expect(teams.find((t) => t.id === 'cyclones')!.cards.find((c) => c.id === 'gap-control')!.copies).toBe(3)
  })

  it("a card whose copies the coach changed is left alone", () => {
    const hawks = oldDeck(thunderHawks)
    hawks.cards.find((c) => c.id === 'go-route')!.copies = 3
    mem.set('gridstars.teams', JSON.stringify([hawks]))
    expect(loadTeams().find((t) => t.id === 'hawks')!.cards.find((c) => c.id === 'go-route')!.copies).toBe(3)
  })
})
