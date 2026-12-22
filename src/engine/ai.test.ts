import { describe, expect, it } from 'vitest'
import { HAND, cyclones, nightOwls, rookie, settings as defaultSettings, thunderHawks } from '../rules/rookie-v0.3.1'
import type { Team } from '../rules/types'
import {
  autoAction, bestPick, computerHand, decideCall, decideFourthDown, deckOrder, makeRng, payoffTable, solveGame,
  type ComputerCoach, type Difficulty,
} from './ai'
import { applyAction, evaluateCard, findCard, initialState } from './game'
import { labSetup, runLab, simulateGame } from './lab'
import { anchorFor, findPlayer, isEligible, startingTE } from './lineup'
import type { GameSetup, GameState, Side } from './types'

function cpuSetup(a: Team, b: Team, diff: [Difficulty | null, Difficulty | null], seed = 7): GameSetup {
  const coach = (d: Difficulty | null, i: number): ComputerCoach | null => (d ? { difficulty: d, seed: seed * 10 + i } : null)
  return {
    id: 'cpu', createdAt: '2026-12-22T18:00:00', rulesVersion: rookie.version, mode: 'Rookie',
    settings: { ...defaultSettings }, teams: [structuredClone(a), structuredClone(b)], coaches: ['Kids', 'Computer'],
    testerGroup: 'Kid + parent (7–9)', iCoached: true, firstGame: false, coinWinner: 0, coinChoice: 'receive',
    computer: [coach(diff[0], 0), coach(diff[1], 1)],
  }
}

describe('solving the little game', () => {
  it('rock-paper-scissors: a third each', () => {
    const { mix, value } = solveGame([[0, -1, 1], [1, 0, -1], [-1, 1, 0]])
    mix.forEach((p) => expect(p).toBeCloseTo(1 / 3, 6))
    expect(value).toBeCloseTo(0, 6)
  })
  it('never plays a row that is always worse', () => {
    const { mix } = solveGame([[3, 3, 3], [1, 1, 1], [2, 5, 0]])
    expect(mix[1]).toBe(0)
  })
  it("the mix's worst case is the game's value", () => {
    const t = [[2, -1, 0], [-1, 1, 3], [0, 2, -2], [1, 0, 1]]
    const { mix, value } = solveGame(t)
    const worst = Math.min(...[0, 1, 2].map((c) => t.reduce((s, row, r) => s + mix[r] * row[c], 0)))
    expect(worst).toBeCloseTo(value, 6)
    // No pure row does better in the worst case
    for (const row of t) expect(Math.min(...row)).toBeLessThanOrEqual(value + 1e-9)
  })
})

describe("the computer's hand", () => {
  it('deck order holds every copy; 3 cards to start plus 1 per drive', () => {
    expect(deckOrder(thunderHawks, 5).sort()).toEqual(thunderHawks.cards.flatMap((c) => Array(c.copies).fill(c.id)).sort())
    const setup = cpuSetup(thunderHawks, cyclones, [null, 'normal'])
    const s = initialState(setup) // one drive has started
    expect(computerHand(setup, s, 1)).toHaveLength(HAND.start + HAND.perDrive)
    expect(computerHand(setup, s, 0)).toHaveLength(0) // the coach is never handed the person's cards
  })
})

describe('the computer coach never makes an illegal choice', () => {
  const pairs: [Team, Team][] = [[thunderHawks, cyclones], [cyclones, nightOwls], [nightOwls, thunderHawks]]
  const diffs: Difficulty[] = ['easy', 'normal', 'hard']
  for (const [a, b] of pairs) for (const d of diffs) {
    it(`${a.short} vs ${b.short}, both ${d}: every pick legal, every card in hand and paid for`, () => {
      for (let seed = 1; seed <= 3; seed++) {
        const setup = cpuSetup(a, b, [d, d], seed)
        let state = initialState(setup)
        for (let i = 0; i < 1000 && state.phase !== 'over'; i++) {
          const action = autoAction(setup, state)
          if (action.type === 'play') {
            const inp = action.input
            const off = state.possession
            const def = (1 - off) as Side
            expect(isEligible(setup.teams[off], inp.offenseCall, findPlayer(setup.teams[off], inp.offensePickId)!)).toBe(true)
            expect(isEligible(setup.teams[def], inp.defenseCall, findPlayer(setup.teams[def], inp.defensePickId)!)).toBe(true)
            for (const [side, cardId, call, role] of [
              [off, inp.offenseCardId, inp.offenseCall, 'offense'], [def, inp.defenseCardId, inp.defenseCall, 'defense'],
            ] as const) {
              if (!cardId) continue
              const hand = computerHand(setup, state, side).map((c) => c.id)
              expect(hand).toContain(cardId)
              const card = findCard(setup.teams[side], cardId)!
              expect(card.side).toBe(role)
              expect(card.useWith).toContain(call)
              expect(card.cost).toBeLessThanOrEqual(state.momentum[side])
            }
            for (const die of [inp.offenseDie, inp.defenseDie]) expect(die).toBeGreaterThanOrEqual(1)
          }
          if (action.type === 'fieldGoal') expect(state.down).toBe(4)
          if (action.type === 'punt') expect(state.down).toBe(4)
          state = applyAction(setup, state, action) // the engine itself throws on anything illegal
          // Cards the computer plays always work (it doesn't throw away Momentum on decoys)
          const last = state.log[state.log.length - 1]
          if (last.kind === 'play') {
            if (last.offenseCard) expect(last.offenseCard.status).toBe('worked')
            if (last.defenseCard) expect(last.defenseCard.status).toBe('worked')
          }
        }
        expect(state.phase).toBe('over')
      }
    })
  }

  it('card requirements: Jump Ball goes to the TE, WR Reverse to a WR, RB Screen to the RB, QB Power to the QB', () => {
    const owls = cpuSetup(nightOwls, thunderHawks, ['normal', null])
    const s = initialState(owls) // 1 Momentum
    expect(bestPick(owls, s, 0, 'DEEP', 'jump-ball', 'COVER', null)).toBe(startingTE(nightOwls)!.id)
    const wr = bestPick(owls, s, 0, 'RUN', 'wr-reverse', 'RUN STOP', null)
    expect(findPlayer(nightOwls, wr)!.slot).toBe('WR')
    const cyc = cpuSetup(cyclones, thunderHawks, ['normal', null])
    const cs = initialState(cyc)
    expect(bestPick(cyc, cs, 0, 'SHORT', 'rb-screen', 'RUN STOP', null)).toBe('cyc-rb')
    expect(bestPick(cyc, cs, 0, 'RUN', 'qb-power', 'COVER', null)).toBe('cyc-qb')
    // and the card really works with that pick
    const card = findCard(cyclones, 'rb-screen')!
    expect(evaluateCard(card, 'offense', { myCall: 'SHORT', oppCall: 'RUN STOP', momentum: 1, offenseTeam: cyclones, offensePickId: 'cyc-rb' }).status).toBe('worked')
  })

  it('only offers cards it holds, that fit the call and that it can pay for', () => {
    const setup = cpuSetup(thunderHawks, cyclones, ['normal', 'normal'])
    const s: GameState = { ...initialState(setup), momentum: [0, 0] }
    const { options } = payoffTable(setup, s, 0)
    for (const o of options.filter((x) => x.cardId)) expect(findCard(thunderHawks, o.cardId)!.cost).toBe(0)
  })
})

describe("the computer never reads the kid's call", () => {
  it('decideCall takes only the game so far (no play input), and gives the same answer whatever the kid then calls', () => {
    expect(decideCall.length).toBe(4) // (setup, state, side, rng): nothing about the kid's call
    const setup = cpuSetup(thunderHawks, cyclones, [null, 'hard'])
    const state = initialState(setup)
    const first = decideCall(setup, state, 1, makeRng(3))
    // The kid's three possible calls happen after; the computer's decision was already made and can't change.
    for (let i = 0; i < 3; i++) expect(decideCall(setup, state, 1, makeRng(3))).toEqual(first)
  })

  it("Hard reads only completed plays: the kid's current call is not in the game state until the play is resolved", () => {
    const setup = cpuSetup(thunderHawks, cyclones, [null, 'hard'])
    const state = initialState(setup)
    const before = decideCall(setup, state, 1, makeRng(9))
    // Nothing about a pending kid call lives in GameState: same state, same decision.
    expect(decideCall(setup, structuredClone(state), 1, makeRng(9))).toEqual(before)
  })
})

describe('4th down and situations', () => {
  it('goes for it on the last drive when behind, never punts', () => {
    const setup = cpuSetup(thunderHawks, cyclones, ['normal', 'normal'])
    let s = initialState(setup)
    s = { ...s, drivesStarted: [4, 4], score: [0, 7], down: 4, ballOn: 30, lineToGain: 40 }
    expect(decideFourthDown(setup, s)).toBe('go')
  })
  it('punts from deep in its own end on 4th and long early in the game', () => {
    const setup = cpuSetup(thunderHawks, cyclones, ['normal', 'normal'])
    const s = { ...initialState(setup), down: 4, ballOn: 20, lineToGain: 35 }
    expect(decideFourthDown(setup, s)).toBe('punt')
  })
  it('the mix is a real probability mix', () => {
    const setup = cpuSetup(thunderHawks, cyclones, ['normal', 'normal'])
    const d = decideCall(setup, initialState(setup), 0, makeRng(1))
    expect(d.mix.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
    d.mix.forEach((p) => expect(p).toBeGreaterThanOrEqual(0))
  })
  it('anchors exist for every call (sanity for the value model)', () => {
    for (const t of [thunderHawks, cyclones, nightOwls]) for (const c of ['RUN', 'SHORT', 'DEEP', 'RUN STOP', 'BLITZ', 'COVER'] as const) {
      expect(anchorFor(t, c)).toBeTruthy()
    }
  })
})

describe('the Lab', () => {
  const opts = { teams: [thunderHawks, cyclones] as [Team, Team], settings: { ...defaultSettings }, games: 20, seed: 42 }
  it('same seed, same results', () => {
    expect(runLab(opts)).toEqual(runLab(opts))
  })
  it('a different seed gives different games', () => {
    expect(runLab({ ...opts, seed: 43 })).not.toEqual(runLab(opts))
  })
  it('numbers add up', () => {
    const r = runLab(opts)
    expect(r.wins[0] + r.wins[1] + r.ties).toBe(20)
    expect(r.winPct[0] + r.winPct[1]).toBeCloseTo(100 - (r.ties / 20) * 100, 6)
    expect(Object.values(r.offenseMix).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 0)
  })
  it('uses the Settings it was given (matchup bonus)', () => {
    const s = simulateGame(labSetup({ ...opts, settings: { ...defaultSettings, matchupBonus: 5 } }, 0))
    const p = s.log.find((r) => r.kind === 'play' && r.matchupWinner !== 'even' && !r.matchupCancelled)!
    expect(Math.max(p.offenseParts!.matchup, p.defenseParts!.matchup)).toBe(5)
  })
})
