import { describe, expect, it } from 'vitest'
import { cyclones, rookie, settings, thunderHawks } from '../rules/rookie-v0.3.1'
import { applyAction, initialState } from './game'
import { EXPORT_COLUMNS, activeMs, exportCsv, exportRow, playByPlayCsv, summarize, toTsvLine } from './playtest'
import { playerStats, teamStats } from './stats'
import type { Action, GameSetup, PlayInput, SavedGame } from './types'

const setup: GameSetup = {
  id: 'g1', createdAt: '2026-12-21T18:00:00', rulesVersion: rookie.version, mode: 'Rookie', settings,
  teams: [thunderHawks, cyclones], coaches: ['Kids', 'Dad'], testerGroup: 'Kid + parent (7–9)',
  iCoached: true, firstGame: true, coinWinner: 0, coinChoice: 'receive',
}

const hawksShort: PlayInput = {
  offenseCall: 'SHORT', defenseCall: 'RUN STOP', offenseCardId: 'quick-slant', defenseCardId: null,
  defenseDeadHand: true, offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb', offenseDie: 5, defenseDie: 2,
}

function playGame() {
  const actions: Action[] = [
    { type: 'play', input: hawksShort, at: 60000 }, // margin 7+1... SHORT +18
    { type: 'play', input: { ...hawksShort, offenseCardId: 'go-route', defenseDeadHand: false }, at: 120000 }, // decoy
    { type: 'punt', at: 180000 },
  ]
  let state = initialState(setup)
  for (const a of actions) state = applyAction(setup, state, a)
  const game: SavedGame = {
    setup, actions,
    timer: { startedAt: 0, pausedAt: null, pausedMs: 0, endedAt: 600000 },
    info: { venue: '', teachMin: '5', kidAgain: 'Yes', parentAgain: 'n/a', emails: '', notes: 'Fun\tgame' },
    finished: true,
  }
  return { game, state }
}

describe('stats', () => {
  it('credits receiving yards, passing yards, targets and playmaker use', () => {
    const { state } = playGame()
    const lines = playerStats(setup, state)
    const tre = lines.find((l) => l.id === 'hawks-wr1')!
    const qb = lines.find((l) => l.id === 'hawks-qb')!
    expect(tre.targets).toBe(2)
    expect(tre.catches).toBe(2)
    expect(tre.recYds).toBe(state.log[0].yards + state.log[1].yards)
    expect(qb.passYds).toBe(tre.recYds)
    expect(qb.used).toBe(2)
    const [hawks] = teamStats(state)
    expect(hawks.plays).toBe(3)
    expect(hawks.totalYards).toBe(tre.recYds)
  })
})

describe('playtest summary and export', () => {
  it('counts cards, decoys, dead hands and call mix', () => {
    const { game, state } = playGame()
    const sum = summarize(game, state)
    expect(sum.cardsCommitted[0]).toBe(2)
    expect(sum.cardsWorked[0]).toBe(1)
    expect(sum.cards.find((c) => c.name === 'Go Route')).toMatchObject({ decoy: 1 })
    expect(sum.deadHands).toEqual([0, 1])
    expect(sum.callMix[0].SHORT).toBe(100)
    expect(sum.callMix[1]['RUN STOP']).toBe(100)
    expect(sum.lengthMin).toBe(10)
    expect(sum.punts[0]).toBe(1)
  })

  it('export row matches the Playtest Log columns, in order', () => {
    const { game, state } = playGame()
    const row = exportRow(game, state)
    expect(row).toHaveLength(EXPORT_COLUMNS.length)
    const byCol = Object.fromEntries(EXPORT_COLUMNS.map((c, i) => [c, row[i]]))
    expect(byCol).toMatchObject({
      Date: '2026-12-21', 'Tester group': 'Kid + parent (7–9)', Mode: 'Rookie', Venue: 'Home',
      'I coached?': 'Yes', 'First game?': 'Yes', 'Teach (min)': '5', 'Length (min)': '10',
      'Team A': 'Thunder Hawks', 'Team B': 'Cyclones', 'Dead hands A': '0', 'Dead hands B': '1',
      'Kid plays again?': 'Yes', 'Parent plays again?': 'n/a', Emails: '0',
    })
    expect(byCol.Notes).toMatch(/^Final Hawks 0–0 Cyclones/)
    expect(byCol.Notes).toMatch(/Notes: Fun\tgame$/)
    // TSV: exactly 17 cells, no stray tabs from notes
    expect(toTsvLine(row).split('\t')).toHaveLength(17)
    expect(exportCsv(game, state).split('\r\n')[0]).toBe(EXPORT_COLUMNS.join(','))
  })

  it('play-by-play has one row per play', () => {
    const { state } = playGame()
    const lines = playByPlayCsv(setup, state).trim().split('\r\n')
    expect(lines).toHaveLength(1 + state.log.length)
    expect(lines[3]).toContain('PUNT')
  })

  it('active time leaves out pauses', () => {
    expect(activeMs({ startedAt: 0, pausedAt: null, pausedMs: 120000, endedAt: 600000 })).toBe(480000)
    expect(activeMs({ startedAt: 0, pausedAt: 300000, pausedMs: 0, endedAt: null }, 900000)).toBe(300000)
  })
})
