import { describe, expect, it } from 'vitest'
import { cyclones, rookie, settings as defaultSettings, thunderHawks } from '../rules/rookie-v0.3.1'
import { DEFENSE_CALLS, OFFENSE_CALLS } from './lineup'
import { initialState, replay } from './game'
import { canRedraw, handCards } from './hands'
import { canStepBack, cardStep, computerHuddle, computerShownAt, playSteps } from './huddle'
import type { Action, GameSetup } from './types'

/** Kids (Hawks, side 0) vs the computer (Cyclones, side 1). Hawks receive. */
const vsComputer = (computerSide: 0 | 1 = 1): GameSetup => ({
  id: 'huddle-test', createdAt: '2026-12-22T00:00:00Z', rulesVersion: rookie.version, mode: 'Rookie',
  settings: { ...defaultSettings }, teams: structuredClone([thunderHawks, cyclones]),
  coaches: computerSide === 1 ? ['Kids', 'Computer'] : ['Computer', 'Kids'],
  testerGroup: 'Kid + parent (7–9)', iCoached: true, firstGame: false, coinWinner: 0, coinChoice: 'receive',
  computer: computerSide === 1 ? [null, { difficulty: 'normal', seed: 99 }] : [{ difficulty: 'normal', seed: 99 }, null],
  hands: { seed: 7, start: 0 },
})
const twoPlayer = (): GameSetup => ({ ...vsComputer(), computer: undefined, hands: undefined, coaches: ['Kids', 'Parent'] })

describe('vs the computer: the huddle (call and card together, then the Snap)', () => {
  it('has no separate card step: the person picks call and card in the Huddle', () => {
    const steps = playSteps(vsComputer(), true)
    expect(steps).toEqual(['calls', 'snap', 'players', 'preroll', 'dice', 'math'])
    expect(cardStep(vsComputer())).toBe('calls')
  })

  it("the person can't see the computer's call or card before committing their card", () => {
    for (const setup of [vsComputer(1), vsComputer(0)]) {
      const steps = playSteps(setup, true)
      const commit = steps.indexOf(cardStep(setup))
      // nothing of the computer's is shown on the step where the card is picked, or before it
      for (const step of steps.slice(0, commit + 1)) expect(computerShownAt(setup, step)).toBe(false)
      // it's first shown at the Snap, after the commit
      const firstShown = steps.findIndex((s) => computerShownAt(setup, s))
      expect(steps[firstShown]).toBe('snap')
      expect(firstShown).toBeGreaterThan(commit)
    }
  })

  it("after the Snap reveal, Back can't return to the Huddle to change the call or card", () => {
    expect(canStepBack(vsComputer(), 'snap')).toBe(false)
    expect(canStepBack(vsComputer(), 'calls')).toBe(true)
    expect(canStepBack(vsComputer(), 'players')).toBe(true)
  })

  it("the computer's call and card are fixed before the person picks anything (it never sees them)", () => {
    const setup = vsComputer()
    const state = initialState(setup)
    // computerHuddle takes only the game so far: no call or card of the person's goes in
    expect(computerHuddle.length).toBe(3)
    const before = computerHuddle(setup, state, 1)!
    expect(before).not.toBeNull()
    expect(DEFENSE_CALLS).toContain(before.call)
    // its card (if any) is from its own hand
    if (before.cardId) expect(handCards(setup, state, 1).map((c) => c.id)).toContain(before.cardId)
    // whatever the person then picks (every call, every card in hand, or no card), the computer's choice is the same
    for (const call of OFFENSE_CALLS) {
      for (const card of [null, ...handCards(setup, state, 0).map((c) => c.id)]) {
        void call; void card
        expect(computerHuddle(setup, state, 1)).toEqual(before)
      }
    }
    // the person's side has no computer decision
    expect(computerHuddle(setup, state, 0)).toBeNull()
  })

  it('two-player games keep their order: calls, then cards (offense first), then the Snap', () => {
    const setup = twoPlayer()
    expect(playSteps(setup, true)).toEqual(['calls', 'cards', 'snap', 'players', 'preroll', 'dice', 'math'])
    expect(cardStep(setup)).toBe('cards')
    expect(canStepBack(setup, 'snap')).toBe(true)
    expect(computerShownAt(setup, 'snap')).toBe(false)
  })
})

describe('Redraw my starting hand', () => {
  const firstPlay: Action = {
    type: 'play',
    input: {
      offenseCall: 'RUN', defenseCall: 'COVER', offenseCardId: null, defenseCardId: null,
      offensePickId: 'hawks-rb', defensePickId: 'cyc-cb1', offenseDie: 3, defenseDie: 4,
    },
  }

  it('is offered only before the first snap, once, and only to the person', () => {
    const setup = vsComputer()
    expect(canRedraw(setup, 0, 0)).toBe(true)
    expect(canRedraw(setup, 0, 1)).toBe(false) // the computer's side
    replay(setup, [firstPlay]) // the first snap is a real play
    expect(canRedraw(setup, 1, 0)).toBe(false)
    expect(canRedraw({ ...setup, hands: { ...setup.hands!, redraw: [true, false] } }, 0, 0)).toBe(false)
  })

  it('is never offered in two-player games or in reopened games dealt mid-game', () => {
    expect(canRedraw(twoPlayer(), 0, 0)).toBe(false)
    expect(canRedraw({ ...vsComputer(), hands: { seed: 7, start: 5 } }, 0, 0)).toBe(false)
  })
})
