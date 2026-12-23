import { describe, expect, it } from 'vitest'
import { cyclones, rookie, settings, thunderHawks } from '../rules/rookie-v0.3.1'
import type { DefenseCall, OffenseCall } from '../rules/types'
import { playCall } from './callline'
import { initialState, replay, resolveFieldGoal, resolvePlay, resolvePunt } from './game'
import type { Action, GameSetup, PlayRecord } from './types'

const setup: GameSetup = {
  id: 'call', createdAt: '2026-12-22T00:00:00Z', rulesVersion: rookie.version, mode: 'Rookie',
  settings: { ...settings },
  teams: [structuredClone(thunderHawks), structuredClone(cyclones)],
  coaches: ['Kids', 'Dad'], testerGroup: 'Kid + parent (7–9)', iCoached: true, firstGame: false,
  coinWinner: 0, coinChoice: 'receive',
}

const QB = 'Everest Muir'
const side = (team: 0 | 1, call: OffenseCall | DefenseCall, anchor: string, pick: string) => ({
  team, call, die: 3, anchor: { id: 'a', name: anchor, rating: 1 }, pick: { id: 'p', name: pick, rating: 1 },
  matchup: 0, card: 0, total: 5,
})

/** A Hawks (offense) vs Cyclones (defense) play record. */
function rec(call: OffenseCall, pick: string, defender: string, over: Partial<PlayRecord> = {}): PlayRecord {
  return {
    index: 0, kind: 'play', phase: 'regular', driveIndex: 0, offense: 0, defense: 1, down: 1, distance: 10, goal: false, ballOn: 30,
    offenseParts: side(0, call, call === 'RUN' ? 'Gideon Pryor' : QB, pick),
    defenseParts: side(1, 'COVER', 'Mara Lind', defender),
    offenseCard: null, defenseCard: null,
    result: 'gain', yards: 0, bigPlay: false, touchdown: false, safety: false, firstDown: false, turnover: false,
    turnoverOnDowns: false, fourthDownTry: false, fourthDownConverted: false, points: null,
    headline: 'OLD HEADLINE', detail: '', reminders: [], momentumChanges: [], momentumAfter: [0, 0], scoreAfter: [0, 0],
    ...over,
  }
}
const worked = (name: string) => ({ cardId: name, name, status: 'worked' as const, note: '', cost: 1, bonus: 1 })

describe('play-by-play call', () => {
  it('pass', () => {
    expect(playCall(setup, rec('SHORT', 'Tre Kestrel', 'Theo Brandt', { yards: 6 }))).toBe('Everest Muir 6-yard pass to Tre Kestrel')
  })
  it('pass for a first down', () => {
    expect(playCall(setup, rec('SHORT', 'Tre Kestrel', 'Theo Brandt', { yards: 10, firstDown: true })))
      .toBe('Everest Muir 10-yard pass to Tre Kestrel, first down!')
  })
  it('touchdown pass', () => {
    expect(playCall(setup, rec('DEEP', 'Maddox Muir', 'Theo Brandt', { yards: 20, touchdown: true, firstDown: false })))
      .toBe('Everest Muir 20-yard TOUCHDOWN pass to Maddox Muir!')
  })
  it('incomplete pass', () => {
    expect(playCall(setup, rec('DEEP', 'Tre Kestrel', 'Theo Brandt', { result: 'incomplete' })))
      .toBe('Pass to Tre Kestrel incomplete, broken up by Theo Brandt')
  })
  it('interception', () => {
    expect(playCall(setup, rec('DEEP', 'Tre Kestrel', 'Theo Brandt', { result: 'interception', turnover: true })))
      .toBe('Pass to Tre Kestrel INTERCEPTED by Theo Brandt!')
  })
  it('run', () => {
    expect(playCall(setup, rec('RUN', 'Milo Grant', 'Rook Halvorsen', { yards: 5 }))).toBe('Milo Grant runs for 5 yards')
    expect(playCall(setup, rec('RUN', 'Milo Grant', 'Rook Halvorsen', { yards: 1 }))).toBe('Milo Grant runs for 1 yard')
  })
  it('run for a loss and for no gain', () => {
    expect(playCall(setup, rec('RUN', 'Milo Grant', 'Rook Halvorsen', { yards: -1 }))).toBe('Milo Grant stopped for a 1-yard loss by Rook Halvorsen')
    expect(playCall(setup, rec('RUN', 'Milo Grant', 'Rook Halvorsen', { yards: 0 }))).toBe('Milo Grant stopped for no gain by Rook Halvorsen')
  })
  it('touchdown run', () => {
    expect(playCall(setup, rec('RUN', 'Milo Grant', 'Rook Halvorsen', { yards: 12, touchdown: true }))).toBe('Milo Grant 12-yard TOUCHDOWN run!')
  })
  it('fumble', () => {
    expect(playCall(setup, rec('RUN', 'Milo Grant', 'Rook Halvorsen', { result: 'fumble', turnover: true })))
      .toBe('Milo Grant FUMBLES! Forced by Rook Halvorsen, recovered by the Cyclones')
  })
  it('sack', () => {
    expect(playCall(setup, rec('DEEP', 'Tre Kestrel', 'Nova Sterling', { result: 'sack', yards: -7 }))).toBe('Sacked by Nova Sterling for a 7-yard loss')
  })
  it('strip sack', () => {
    expect(playCall(setup, rec('SHORT', 'Tre Kestrel', 'Nova Sterling', { result: 'sack', yards: -5, stripSack: true, turnover: true })))
      .toBe('Strip sack by Nova Sterling! Fumble recovered by the Cyclones')
  })
  it('WR Reverse names the card', () => {
    expect(playCall(setup, rec('RUN', 'Tre Kestrel', 'Rook Halvorsen', { yards: 8, offenseCard: worked('WR Reverse') })))
      .toBe('WR Reverse! Tre Kestrel 8 yards')
  })
  it('RB Screen names the card', () => {
    expect(playCall(setup, rec('SHORT', 'Milo Grant', 'Rook Halvorsen', { yards: 6, offenseCard: worked('RB Screen') })))
      .toBe('RB Screen! Everest Muir 6-yard pass to Milo Grant')
  })
  it('Jump Ball names the card', () => {
    expect(playCall(setup, rec('DEEP', 'Rio Banks', 'Theo Brandt', { yards: 15, firstDown: true, offenseCard: worked('Jump Ball') })))
      .toBe('Jump Ball! Everest Muir 15-yard pass to Rio Banks, first down!')
  })
  it('a decoy card is not named', () => {
    const decoy = { ...worked('WR Reverse'), status: 'decoy' as const }
    expect(playCall(setup, rec('RUN', 'Milo Grant', 'Rook Halvorsen', { yards: 3, offenseCard: decoy }))).toBe('Milo Grant runs for 3 yards')
  })
  it('BIG PLAY goes in front', () => {
    expect(playCall(setup, rec('RUN', 'Milo Grant', 'Rook Halvorsen', { yards: 10, bigPlay: true, firstDown: true })))
      .toBe('BIG PLAY! Milo Grant runs for 10 yards, first down!')
    expect(playCall(setup, rec('RUN', 'Tre Kestrel', 'Rook Halvorsen', { yards: 16, bigPlay: true, offenseCard: worked('WR Reverse') })))
      .toBe('BIG PLAY! WR Reverse! Tre Kestrel 16 yards')
  })
  it('safety and 4th-down stops are added on', () => {
    expect(playCall(setup, rec('SHORT', 'Tre Kestrel', 'Nova Sterling', { result: 'sack', yards: -4, safety: true })))
      .toBe('Sacked by Nova Sterling for a 4-yard loss. SAFETY!')
    expect(playCall(setup, rec('RUN', 'Milo Grant', 'Rook Halvorsen', { yards: 1, turnoverOnDowns: true })))
      .toBe('Milo Grant runs for 1 yard. Turnover on downs!')
  })
  it('field goals and punts', () => {
    const kick = { ...rec('RUN', 'x', 'y'), kind: 'fieldGoal' as const, offenseParts: undefined, defenseParts: undefined, kickDistance: 32, kicker: { id: 'hawks-k', name: 'Pip Laurent' } }
    expect(playCall(setup, { ...kick, result: 'fgGood' })).toBe('Pip Laurent 32-yard field goal is GOOD!')
    expect(playCall(setup, { ...kick, result: 'fgMiss' })).toBe('Pip Laurent 32-yard field goal is no good')
    const punt = { ...kick, kind: 'punt' as const, kicker: undefined }
    expect(playCall(setup, { ...punt, result: 'punt' })).toBe('Hawks punt')
    expect(playCall(setup, { ...punt, result: 'touchback' })).toBe('Hawks punt, touchback')
  })
  it('falls back (null) when a Player is not known', () => {
    expect(playCall(setup, rec('SHORT', 'Tre Kestrel', 'Theo Brandt', { yards: 6, offenseParts: undefined }))).toBeNull()
    const noQb = rec('SHORT', 'Tre Kestrel', 'Theo Brandt', { yards: 6 })
    noQb.offenseParts!.anchor.name = '(none)'
    expect(playCall(setup, noQb)).toBeNull()
    expect(playCall(setup, { ...rec('RUN', 'x', 'y'), kind: 'fieldGoal', result: 'fgGood', kickDistance: 30 })).toBeNull()
  })
  it('short enough for a phone (two lines)', () => {
    const long = rec('DEEP', 'Maddox Muir', 'Theo Brandt', { yards: 40, touchdown: true, bigPlay: true, offenseCard: worked('Jump Ball') })
    expect(playCall(setup, long)!.length).toBeLessThanOrEqual(80)
  })
})

describe('the engine writes the call on every play', () => {
  it('real plays, a punt and a field goal get calls, and replay gives the same calls', () => {
    const actions: Action[] = [
      { type: 'play', input: { offenseCall: 'SHORT', defenseCall: 'COVER', offenseCardId: null, defenseCardId: null, offensePickId: 'hawks-wr1', defensePickId: 'cyc-cb1', offenseDie: 6, defenseDie: 1 } },
      { type: 'play', input: { offenseCall: 'RUN', defenseCall: 'RUN STOP', offenseCardId: null, defenseCardId: null, offensePickId: 'hawks-rb', defensePickId: 'cyc-lb', offenseDie: 1, defenseDie: 6 } },
    ]
    const s = replay(setup, actions)
    expect(s.log[0].call).toMatch(/^Everest Muir \d+-yard pass to Tre Kestrel/)
    expect(s.log[1].call).toMatch(/Milo Grant/)
    expect(replay(setup, actions).log.map((r) => r.call)).toEqual(s.log.map((r) => r.call))

    const punt = resolvePunt(setup, initialState(setup)).record
    expect(punt.call).toBe('Hawks punt')
    const near = { ...initialState(setup), ballOn: 80 }
    const fg = resolveFieldGoal(setup, near, 6).record
    expect(fg.call).toMatch(/^Pip Laurent \d+-yard field goal is (GOOD!|no good)$/)
    const one = resolvePlay(setup, initialState(setup), actions[0].type === 'play' ? actions[0].input : (null as never)).record
    expect(one.call).toBe(s.log[0].call)
  })
})
