import { describe, expect, it } from 'vitest'
import { HAND, cyclones, rookie, settings as defaultSettings, thunderHawks } from '../rules/rookie-v0.3.1'
import type { Card, Team } from '../rules/types'
import { autoAction, decideCall, makeRng } from './ai'
import { applyAction, initialState, replay } from './game'
import { cardEarns, deckIds, handCards, handsAt, isDeadHand, personSide, refillAndEarn, withFreshHands } from './hands'
import { labSetup } from './lab'
import type { Action, GameSetup, GameState, PlayInput, PlayRecord, SavedGame, Side } from './types'

/** Kids (Hawks, side 0) vs the computer (Cyclones, side 1). Hawks receive. Old draw-1 rule unless `rule` says otherwise. */
const vsComputer = (seed = 11, redraw?: [boolean, boolean], teams: [Team, Team] = [thunderHawks, cyclones], rule: 'classic' | 'refill' = 'classic'): GameSetup => ({
  id: 'hands-test', createdAt: '2026-12-22T00:00:00Z', rulesVersion: rookie.version, mode: 'Rookie',
  settings: { ...defaultSettings, handRule: rule }, teams: structuredClone(teams), coaches: ['Kids', 'Computer'],
  testerGroup: 'Kid + parent (7–9)', iCoached: true, firstGame: false, coinWinner: 0, coinChoice: 'receive',
  computer: [null, { difficulty: 'normal', seed: 99 }],
  hands: { seed, start: 0, ...(redraw ? { redraw } : {}) },
})

const count = (ids: string[]) => ids.reduce<Record<string, number>>((m, id) => ({ ...m, [id]: (m[id] ?? 0) + 1 }), {})
/** Every card in a team's deck is in exactly one place: hand, deck or discard pile. */
function expectAllCardsAccounted(setup: GameSetup, state: GameState) {
  const all = handsAt(setup, state)
  for (const side of [0, 1] as Side[]) {
    const s = all[side]
    expect(count([...s.hand, ...s.deck, ...s.discard])).toEqual(count(deckIds(setup.teams[side])))
  }
}

const play = (over: Partial<PlayInput>): Action => ({
  type: 'play',
  input: {
    offenseCall: 'RUN', defenseCall: 'COVER', offenseCardId: null, defenseCardId: null,
    offensePickId: 'hawks-rb', defensePickId: 'cyc-cb1', offenseDie: 3, defenseDie: 4, ...over,
  },
})

describe('real hands: dealing', () => {
  it('each side gets 3 cards, plus 1 for the first drive (4 at the first snap)', () => {
    const setup = vsComputer()
    const state = initialState(setup)
    const [a, b] = handsAt(setup, state)
    expect(HAND.start).toBe(3)
    expect(a.hand).toHaveLength(4)
    expect(b.hand).toHaveLength(4)
    expect(a.deck).toHaveLength(deckIds(thunderHawks).length - 4)
    expect(a.discard).toHaveLength(0)
    expectAllCardsAccounted(setup, state)
  })

  it('the same seed deals the same hands; another seed shuffles differently', () => {
    const s1 = vsComputer(11), s2 = vsComputer(11), s3 = vsComputer(12)
    expect(handsAt(s1, initialState(s1))[0].hand).toEqual(handsAt(s2, initialState(s2))[0].hand)
    const decks = [11, 12, 13, 14].map((seed) => { const s = vsComputer(seed); return handsAt(s, initialState(s))[0].deck.join() })
    expect(new Set(decks).size).toBeGreaterThan(1)
    void s3
  })

  it("redraw: the person's 3 starting cards go back and 3 new ones come out; the computer's hand doesn't change", () => {
    // find a seed where the redraw gives a different hand (it usually does)
    let seed = 1
    for (; seed < 50; seed++) {
      const a = vsComputer(seed), b = vsComputer(seed, [true, false])
      if (handsAt(a, initialState(a))[0].hand.join() !== handsAt(b, initialState(b))[0].hand.join()) break
    }
    const plain = vsComputer(seed), redrawn = vsComputer(seed, [true, false])
    const p = handsAt(plain, initialState(plain)), r = handsAt(redrawn, initialState(redrawn))
    expect(r[0].hand).toHaveLength(4)
    expect(r[0].hand).not.toEqual(p[0].hand)
    expect(r[1]).toEqual(p[1])
    expectAllCardsAccounted(redrawn, initialState(redrawn))
  })

  it("personSide: the side the computer isn't playing", () => {
    expect(personSide(vsComputer())).toBe(0)
  })
})

describe('real hands: drives, discards, reshuffles', () => {
  it('a new drive: both sides draw 1', () => {
    const setup = vsComputer()
    const s0 = initialState(setup)
    const s1 = applyAction(setup, s0, { type: 'punt' }) // Hawks punt: the Cyclones' drive starts
    expect(s1.drives).toHaveLength(2)
    expect(handsAt(setup, s1).map((s) => s.hand.length)).toEqual([5, 5])
    expectAllCardsAccounted(setup, s1)
  })

  it('a played card leaves the hand for the discard pile, worked or a trick', () => {
    const setup = vsComputer()
    const s0 = initialState(setup)
    const hand = handsAt(setup, s0)[0].hand
    // Play the first card in the hand with RUN. It works only if it's a RUN offense card; it's discarded either way.
    const id = hand[0]
    const s1 = applyAction(setup, s0, play({ offenseCardId: id }))
    const after = handsAt(setup, s1)[0]
    expect(after.discard).toEqual([id])
    expect(count(after.hand)[id] ?? 0).toBe((count(hand)[id] ?? 0) - 1)
    expect(after.hand).toHaveLength(3)
    // a trick (a defense card played on offense) is discarded too
    const trick = hand.find((c) => thunderHawks.cards.find((x) => x.id === c)!.side === 'defense')
    if (trick) {
      const s2 = applyAction(setup, s0, play({ offenseCardId: trick }))
      expect(s2.log[0].offenseCard!.status).toBe('decoy')
      expect(handsAt(setup, s2)[0].discard).toEqual([trick])
    }
    expectAllCardsAccounted(setup, s1)
  })

  it('an empty deck: the discard pile is shuffled into a new deck', () => {
    // A tiny 5-card deck so it runs out fast.
    const tiny: Team = { ...structuredClone(thunderHawks), cards: [
      { ...thunderHawks.cards.find((c) => c.id === 'quick-slant')!, copies: 3 },
      { ...thunderHawks.cards.find((c) => c.id === 'cover-2')!, copies: 2 },
    ] }
    const setup = vsComputer(5, undefined, [tiny, cyclones])
    let state = initialState(setup)
    expect(handsAt(setup, state)[0].deck).toHaveLength(1) // 5 − 4
    // Play two cards from the Hawks' hand (both discarded), then two new drives make them draw 2.
    const h = handsAt(setup, state)[0].hand
    state = applyAction(setup, state, play({ offenseCardId: h[0] }))
    state = applyAction(setup, state, play({ offenseCardId: handsAt(setup, state)[0].hand[0] }))
    expect(handsAt(setup, state)[0].discard).toHaveLength(2)
    state = applyAction(setup, state, { type: 'punt' }) // drive 2: Hawks draw their last deck card
    expect(handsAt(setup, state)[0].reshuffles).toBe(0)
    state = applyAction(setup, state, { type: 'punt' }) // drive 3: deck empty, so the discard pile becomes the deck
    const s = handsAt(setup, state)[0]
    expect(s.reshuffles).toBe(1)
    expect(s.discard).toHaveLength(0)
    expect(s.deck).toHaveLength(1)
    expect(s.hand).toHaveLength(4)
    expectAllCardsAccounted(setup, state)
  })

  it('Safety Over the Top winning a play: that team draws a card', () => {
    // find a seed where the Cyclones start with Safety Over the Top
    let seed = 1
    for (; seed < 200; seed++) {
      const s = vsComputer(seed)
      if (handsAt(s, initialState(s))[1].hand.includes('safety-over-top')) break
    }
    const setup = vsComputer(seed)
    const s0 = { ...initialState(setup), momentum: [1, 1] as [number, number] }
    const s1 = applyAction(setup, s0, play({
      offenseCall: 'DEEP', defenseCall: 'COVER', offensePickId: 'hawks-bwr1', defensePickId: 'cyc-cb1',
      defenseCardId: 'safety-over-top', offenseDie: 1, defenseDie: 6,
    }))
    expect(s1.log[0].margin!).toBeLessThan(0)
    const cyc = handsAt(setup, s1)[1]
    expect(cyc.hand).toHaveLength(4) // 4 − 1 played + 1 drawn
    expect(cyc.discard).toEqual(['safety-over-top'])
  })
})

describe('the computer plays only from its own hand', () => {
  it('every card it plays was in its hand at that moment (whole games)', () => {
    for (let g = 0; g < 6; g++) {
      const setup = labSetup({ teams: [thunderHawks, cyclones], settings: { ...defaultSettings }, games: 6, seed: 3 }, g)
      let state = initialState(setup)
      let n = 0
      while (state.phase !== 'over' && n++ < 400) {
        const before = handsAt(setup, state)
        const a = autoAction(setup, state)
        if (a.type === 'play') {
          const off = state.possession, def = off === 0 ? 1 : 0
          if (a.input.offenseCardId) expect(before[off].hand).toContain(a.input.offenseCardId)
          if (a.input.defenseCardId) expect(before[def].hand).toContain(a.input.defenseCardId)
        }
        state = applyAction(setup, state, a)
        expectAllCardsAccounted(setup, state)
      }
      expect(state.phase).toBe('over')
    }
  })

  it("never sees the person's hand: its choice is the same whatever the person holds", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const a = vsComputer(seed), b = vsComputer(seed, [true, false]) // only the person's hand differs
      const sa = { ...initialState(a), possession: 1 as Side }, sb = { ...initialState(b), possession: 1 as Side }
      const da = decideCall(a, sa, 1, makeRng(4)), db = decideCall(b, sb, 1, makeRng(4))
      expect([db.call, db.cardId, db.deadHand]).toEqual([da.call, da.cardId, da.deadHand])
    }
  })

  it('its options use only cards from its hand', () => {
    const setup = vsComputer(8)
    const state = initialState(setup)
    const hand = handCards(setup, { ...state, possession: 1 }, 1).map((c) => c.id)
    const d = decideCall(setup, { ...state, possession: 1 }, 1, makeRng(1))
    for (const o of d.options) if (o.cardId) expect(hand).toContain(o.cardId)
  })
})

describe('dead hands', () => {
  const qs = thunderHawks.cards.find((c) => c.id === 'quick-slant')!
  const c2 = thunderHawks.cards.find((c) => c.id === 'cover-2')!
  it('cards in hand, but none fit the call', () => {
    expect(isDeadHand([qs], 'offense', 'RUN')).toBe(true)
    expect(isDeadHand([qs], 'offense', 'SHORT')).toBe(false)
    expect(isDeadHand([c2], 'offense', 'SHORT')).toBe(true) // a defense card doesn't fit an offense call
  })
  it('an empty hand is not a dead hand', () => {
    expect(isDeadHand([] as Card[], 'offense', 'RUN')).toBe(false)
  })
})

describe('games saved before real hands', () => {
  const oldGame = (): SavedGame => {
    const setup = { ...vsComputer() }
    delete setup.hands
    return {
      setup, actions: [{ type: 'punt' }, { type: 'punt' }],
      timer: { startedAt: 0, pausedAt: null, pausedMs: 0, endedAt: null }, finished: false,
      info: { venue: 'Home', teachMin: '', kidAgain: 'n/a', parentAgain: 'n/a', emails: '', notes: '' },
    }
  }

  it('reopened: fresh hands of 3 are dealt from the next play on; earlier plays are untouched', () => {
    const g = oldGame()
    const before = replay(g.setup, g.actions)
    const fixed = withFreshHands(g, 42)
    expect(fixed.setup.hands).toEqual({ seed: 42, start: 2 })
    const state = replay(fixed.setup, fixed.actions)
    expect(state).toEqual(before)
    expect(handsAt(fixed.setup, state).map((s) => s.hand.length)).toEqual([3, 3])
    // the next new drive draws 1 each
    const next = applyAction(fixed.setup, state, { type: 'punt' })
    expect(handsAt(fixed.setup, next).map((s) => s.hand.length)).toEqual([4, 4])
  })

  it('finished games, two-player games and games that already have hands are left alone', () => {
    expect(withFreshHands({ ...oldGame(), finished: true }, 1).setup.hands).toBeUndefined()
    const twoPlayer = oldGame()
    delete twoPlayer.setup.computer
    expect(withFreshHands(twoPlayer, 1)).toBe(twoPlayer)
    const dealt = withFreshHands(oldGame(), 1)
    expect(withFreshHands(dealt, 2)).toBe(dealt)
  })
})

describe('Refill and Earn (the default since Dec 23 2026)', () => {
  const refill = (seed = 11) => vsComputer(seed, undefined, [thunderHawks, cyclones], 'refill')
  const rec = (over: Partial<PlayRecord>): PlayRecord => ({
    ...initialState(refill()).log[0], kind: 'play', offense: 0, defense: 1, result: 'gain', yards: 3, firstDown: false,
    touchdown: false, turnover: false, turnoverOnDowns: false, safety: false, ...over,
  } as PlayRecord)

  it('is on for new games; a game saved before it (no handRule) keeps the old draw-1 rule', () => {
    expect(defaultSettings.handRule).toBe('refill')
    expect(refillAndEarn(refill())).toBe(true)
    const old = vsComputer()
    delete old.settings.handRule
    expect(refillAndEarn(old)).toBe(false)
    expect(cardEarns(old, rec({ firstDown: true }))).toEqual([])
  })

  it('who earns a card: offense on a first down or TD; defense on a sack, turnover or 4th-down stop', () => {
    const s = refill()
    expect(cardEarns(s, rec({ firstDown: true }))).toEqual([0])
    expect(cardEarns(s, rec({ touchdown: true }))).toEqual([0])
    expect(cardEarns(s, rec({ result: 'sack', yards: -5 }))).toEqual([1])
    expect(cardEarns(s, rec({ result: 'interception', turnover: true }))).toEqual([1])
    expect(cardEarns(s, rec({ result: 'fumble', turnover: true }))).toEqual([1])
    expect(cardEarns(s, rec({ result: 'sack', stripSack: true, turnover: true }))).toEqual([1]) // one card, not two
    expect(cardEarns(s, rec({ turnoverOnDowns: true }))).toEqual([1])
    expect(cardEarns(s, rec({ yards: 3 }))).toEqual([])
    expect(cardEarns(s, rec({ result: 'incomplete', yards: 0 }))).toEqual([])
    expect(cardEarns(s, { ...rec({}), kind: 'punt', result: 'punt' })).toEqual([])
  })

  it('4 cards at the first snap; a new drive refills both hands up to 4 (no more)', () => {
    const setup = refill()
    let state = initialState(setup)
    expect(handsAt(setup, state).map((s) => s.hand.length)).toEqual([4, 4])
    const h = handsAt(setup, state)[0].hand
    // Two plays with a card each and no earns (short gains, no first down), then a punt.
    state = applyAction(setup, state, play({ offenseCardId: h[0], offenseDie: 3, defenseDie: 3 }))
    expect(cardEarns(setup, state.log[0])).toEqual([])
    state = applyAction(setup, state, play({ offenseCardId: handsAt(setup, state)[0].hand[0], offenseDie: 3, defenseDie: 3 }))
    const before = handsAt(setup, state)[0].hand.length
    expect(before).toBe(4 - 2 + cardEarns(setup, state.log[1]).length)
    state = applyAction(setup, state, { type: 'punt' })
    expect(handsAt(setup, state).map((s) => s.hand.length)).toEqual([4, 4])
    expectAllCardsAccounted(setup, state)
  })

  it('whole games: every hand follows the rule play by play, and every card stays accounted for', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const setup = refill(seed)
      let state = initialState(setup)
      let guard = 0
      while (state.phase !== 'over' && guard++ < 200) {
        const before = handsAt(setup, state)
        const drives = state.drives.length
        const next = applyAction(setup, state, autoAction(setup, state))
        const r = next.log.at(-1)!
        const after = handsAt(setup, next)
        for (const side of [0, 1] as Side[]) {
          const used = r.kind === 'play' && (side === r.offense ? r.offenseCard : side === r.defense ? r.defenseCard : null) ? 1 : 0
          const sot = r.kind === 'play' && side === r.defense && r.defenseCard?.status === 'worked' &&
            r.defenseCard.cardId === 'safety-over-top' && (r.margin ?? 0) < 0 ? 1 : 0
          let want = before[side].hand.length - used + sot + cardEarns(setup, r).filter((x) => x === side).length
          if (next.drives.length > drives) want = Math.max(want, HAND.refillTo)
          want = Math.min(want, deckIds(setup.teams[side]).length) // can't hold more than the whole deck
          expect(after[side].hand.length).toBe(want)
        }
        expectAllCardsAccounted(setup, next)
        state = next
      }
    }
  })

  it('replays the same: the same plays always give the same hands', () => {
    const setup = refill(3)
    let state = initialState(setup)
    const actions: Action[] = []
    for (let i = 0; i < 25 && state.phase !== 'over'; i++) {
      const a = autoAction(setup, state)
      actions.push(a)
      state = applyAction(setup, state, a)
    }
    expect(handsAt(setup, replay(setup, actions))).toEqual(handsAt(setup, state))
  })
})
