// The order of a play's steps on screen, and what each side may see when.
//
// Two-player games record paper cards: calls are tapped in (step "calls"), then the cards
// (offense commits first, then defense, step "cards"), then the Snap.
//
// Vs the computer (printed rules): in the Huddle each side picks its call AND its card (or No card)
// together and locks in. Nothing of the other side's is seen until the Snap reveals everything at once.
// The computer's call and card come from the game so far only (decideCall), never from the person's.

import { decideCall, decisionRng, type CallDecision } from './ai'
import type { GameSetup, GameState, Side } from './types'

export type FlowStep = 'calls' | 'cards' | 'snap' | 'players' | 'preroll' | 'dice' | 'math'

const ALL: FlowStep[] = ['calls', 'cards', 'snap', 'players', 'preroll', 'dice', 'math']

export const vsComputer = (setup: GameSetup): boolean => !!(setup.computer?.[0] || setup.computer?.[1])

/** The steps of one play, in order. */
export function playSteps(setup: GameSetup, showPreroll: boolean): FlowStep[] {
  return ALL.filter((s) => (s !== 'preroll' || showPreroll) && (s !== 'cards' || !vsComputer(setup)))
}

/** The step where a person commits their play card. */
export const cardStep = (setup: GameSetup): FlowStep => (vsComputer(setup) ? 'calls' : 'cards')

/** Is the computer's call (and card) shown on this step? Only from the Snap on. */
export const computerShownAt = (setup: GameSetup, step: FlowStep): boolean => {
  const steps = playSteps(setup, true)
  return vsComputer(setup) && steps.indexOf(step) >= steps.indexOf('snap')
}

/**
 * Can Back go to the step before this one? Vs the computer, not from the Snap:
 * once both sides have locked in and everything is face up, the call and card can't be changed.
 */
export const canStepBack = (setup: GameSetup, step: FlowStep): boolean => !(vsComputer(setup) && step === 'snap')

/** The computer's call and card for this play, decided from the game so far (nothing of the person's). */
export function computerHuddle(setup: GameSetup, state: GameState, side: Side): CallDecision | null {
  return setup.computer?.[side] ? decideCall(setup, state, side, decisionRng(setup, state, side, 1)) : null
}
