import { describe, expect, it } from 'vitest'
import { ONSIDE, cyclones, nightOwls, rookie, settings as defaultSettings, thunderHawks } from '../rules/rookie-v0.3.1'
import type { Settings, Team } from '../rules/types'
import { autoAction, decideOnside } from './ai'
import { playCall } from './callline'
import { applyAction, initialState, replay } from './game'
import { runLab, simulateGame, labSetup } from './lab'
import { playByPlayCsv } from './playtest'
import type { Action, GameSetup, GameState } from './types'

const setupWith = (over: Partial<Settings> = {}, teams: [Team, Team] = [thunderHawks, cyclones]): GameSetup => ({
  id: 'onside', createdAt: '2026-12-23T00:00:00Z', rulesVersion: rookie.version, mode: 'Rookie',
  settings: { ...defaultSettings, ...over }, teams: structuredClone(teams), coaches: ['Kids', 'Dad'],
  testerGroup: 'Kid + parent (7–9)', iCoached: true, firstGame: false, coinWinner: 0, coinChoice: 'receive',
})

/** A sure touchdown: side 0 (Hawks) at the 1, a big roll on RUN vs COVER. */
const td: Action = {
  type: 'play', input: {
    offenseCall: 'RUN', defenseCall: 'COVER', offenseCardId: null, defenseCardId: null,
    offensePickId: 'hawks-rb', defensePickId: 'cyc-cb1', offenseDie: 6, defenseDie: 1,
  },
}
const onside = (die: number): Action => ({ type: 'kickoff', onside: true, die })
const deep: Action = { type: 'kickoff', onside: false }

/** Hawks (0) on the 1, behind 0–14, with the given drives already started. */
function goalLine(setup: GameSetup, drivesStarted: [number, number] = [1, 1]): GameState {
  const s = initialState(setup)
  return { ...s, score: [0, 14], ballOn: 99, lineToGain: 100, drivesStarted }
}

describe('onside kick: when it is offered', () => {
  it('after a touchdown by a team still behind, the game waits for its kickoff choice', () => {
    const setup = setupWith()
    const s = applyAction(setup, goalLine(setup), td)
    expect(s.log[0].touchdown).toBe(true)
    expect(s.score).toEqual([7, 14])
    expect(s.onside).toEqual({ team: 0 })
    expect(s.phase).toBe('regular')
    // nothing else can happen until the kickoff
    expect(() => applyAction(setup, s, td)).toThrow(/Kick off first/)
    expect(() => applyAction(setup, s, { type: 'punt' })).toThrow(/Kick off first/)
  })

  it('not offered when the scoring team is tied or ahead after the touchdown', () => {
    const setup = setupWith()
    const tied = applyAction(setup, { ...goalLine(setup), score: [0, 7] }, td)
    expect(tied.onside).toBeNull()
    expect(tied.possession).toBe(1)
    expect(applyAction(setup, { ...goalLine(setup), score: [0, 0] }, td).onside).toBeNull()
  })

  it('once per team per game', () => {
    const setup = setupWith()
    const s = applyAction(setup, { ...goalLine(setup), onsideUsed: [true, false] }, td)
    expect(s.onside).toBeNull()
  })

  it('off in Settings, and off in games saved before it existed (no onsideKick setting): the old flow', () => {
    const off = setupWith({ onsideKick: false })
    expect(applyAction(off, goalLine(off), td).onside).toBeNull()
    const old = setupWith()
    delete old.settings.onsideKick
    expect(applyAction(old, goalLine(old), td).onside).toBeNull()
    expect(defaultSettings.onsideKick).toBe(true)
  })
})

describe('onside kick: the roll', () => {
  it(`a ${ONSIDE.need}: recovered at the 50, with an extra drive that doesn't count`, () => {
    const setup = setupWith()
    const s1 = applyAction(setup, goalLine(setup), td)
    const s2 = applyAction(setup, s1, onside(6))
    const r = s2.log.at(-1)!
    expect(r).toMatchObject({ kind: 'kickoff', result: 'onsideGood', offense: 0, kickDie: 6, kickNeed: ONSIDE.need })
    expect(s2.possession).toBe(0)
    expect(s2.ballOn).toBe(50)
    expect(s2.down).toBe(1)
    expect(s2.drivesStarted).toEqual([1, 1]) // unchanged
    expect(s2.drives.at(-1)).toMatchObject({ team: 0, extra: true, startSpot: 50 })
    expect(s2.onsideUsed).toEqual([true, false])
    expect(s2.onside).toBeNull()
  })

  it('1 to 5: the other team starts its normal drive at the kicking team\'s 45', () => {
    for (const die of [1, 2, 3, 4, 5]) {
      const setup = setupWith()
      const s2 = applyAction(setup, applyAction(setup, goalLine(setup), td), onside(die))
      expect(s2.log.at(-1)!.result).toBe('onsideMiss')
      expect(s2.possession).toBe(1)
      expect(s2.ballOn).toBe(ONSIDE.missSpot) // Cyclones' own 55 = the Hawks' 45
      expect(s2.drivesStarted).toEqual([1, 2]) // a normal drive: it counts
      expect(s2.drives.at(-1)!.extra).toBeUndefined()
      expect(s2.onsideUsed).toEqual([true, false])
    }
  })

  it('kicking it deep: the usual kickoff, and the try is still there for later', () => {
    const setup = setupWith()
    const s2 = applyAction(setup, applyAction(setup, goalLine(setup), td), deep)
    expect(s2.log.at(-1)).toMatchObject({ kind: 'kickoff', result: 'kickoff' })
    expect(s2.possession).toBe(1)
    expect(s2.ballOn).toBe(defaultSettings.startSpot)
    expect(s2.onsideUsed).toEqual([false, false])
  })

  it('a bad die is refused, and a kickoff with no choice pending is refused', () => {
    const setup = setupWith()
    const s1 = applyAction(setup, goalLine(setup), td)
    expect(() => applyAction(setup, s1, onside(7))).toThrow(/Bad die/)
    expect(() => applyAction(setup, initialState(setup), deep)).toThrow(/No kickoff choice/)
  })
})

describe('onside kick: the early end and the last drive', () => {
  const N = defaultSettings.drivesPerTeam

  it('early end waits: the other team, ahead, would start the final drive, but the scorer may still kick onside', () => {
    const setup = setupWith()
    // Hawks have used all their drives, the Cyclones have the game's final drive left and lead.
    const s1 = applyAction(setup, goalLine(setup, [N, N - 1]), td)
    expect(s1.phase).toBe('regular') // before: the game ended early here
    expect(s1.onside).toEqual({ team: 0 })
    // recovered: the Hawks get an extra drive
    const good = applyAction(setup, s1, onside(6))
    expect(good.phase).toBe('regular')
    expect(good.possession).toBe(0)
    // missed: now the early end applies (Cyclones ahead, about to start the final drive)
    const miss = applyAction(setup, s1, onside(3))
    expect(miss.phase).toBe('over')
    expect(miss.endReason).toBe('early')
    expect(miss.winner).toBe(1)
  })

  it('a touchdown on the game\'s last drive while still behind: one more chance instead of the final whistle', () => {
    const setup = setupWith()
    const s1 = applyAction(setup, goalLine(setup, [N, N]), td)
    expect(s1.phase).toBe('regular')
    expect(s1.onside).toEqual({ team: 0 })
    expect(applyAction(setup, s1, deep).phase).toBe('over')
    const good = applyAction(setup, s1, onside(6))
    expect(good.drives.at(-1)).toMatchObject({ team: 0, extra: true })
    expect(good.drivesStarted).toEqual([N, N])
  })

  it('with the rule off, the same touchdown ends the game as before', () => {
    const off = setupWith({ onsideKick: false })
    const s = applyAction(off, goalLine(off, [N, N - 1]), td)
    expect(s.phase).toBe('over')
    expect(s.endReason).toBe('early')
  })
})

describe('onside kick: play-by-play, CSV, computer and Lab', () => {
  it('the call line', () => {
    const owls = setupWith({}, [nightOwls, thunderHawks])
    const td2: Action = { ...td, input: { ...(td as Extract<Action, { type: 'play' }>).input, offensePickId: nightOwls.players.find((p) => p.slot === 'RB' && !p.bench)!.id, defensePickId: 'hawks-cb1' } }
    const s1 = applyAction(owls, goalLine(owls), td2)
    const good = applyAction(owls, s1, onside(6)).log.at(-1)!
    expect(good.call).toBe('ONSIDE KICK… RECOVERED by the Night Owls!')
    const miss = applyAction(owls, s1, onside(2)).log.at(-1)!
    expect(miss.call).toBe('ONSIDE KICK… Thunder Hawks recover at the Owls 45')
    expect(playCall(owls, applyAction(owls, s1, deep).log.at(-1)!)).toBe('Owls kick it deep')
  })

  it('the play-by-play CSV writes ONSIDE KICK, the die, and the result', () => {
    const setup = setupWith()
    const s2 = applyAction(setup, applyAction(setup, goalLine(setup), td), onside(6))
    const [head, , row] = playByPlayCsv(setup, s2).trim().split(/\r?\n/).map((l) => l.split(','))
    expect(row[head.indexOf('Off call')]).toBe('ONSIDE KICK')
    expect(row[head.indexOf('Off die')]).toBe('6')
    expect(row[head.indexOf('Def total')]).toBe(`need ${ONSIDE.need}`)
    expect(row[head.indexOf('Result')]).toBe('onside recovered')
  })

  it('replays the same, kickoff choices included', () => {
    const setup = setupWith()
    const start = goalLine(setup)
    const a = applyAction(setup, applyAction(setup, start, td), onside(6))
    const b = applyAction(setup, applyAction(setup, start, td), onside(6))
    expect(b).toEqual(a)
    const actions: Action[] = []
    let s = initialState(setup)
    for (let i = 0; i < 300 && s.phase !== 'over'; i++) {
      const act = autoAction(setup, s)
      actions.push(act)
      s = applyAction(setup, s, act)
    }
    expect(replay(setup, actions)).toEqual(s)
  })

  it('the computer tries only when it is late; otherwise it kicks deep', () => {
    const setup = setupWith()
    const N = defaultSettings.drivesPerTeam
    const last = applyAction(setup, goalLine(setup, [N, N - 1]), td)
    expect(decideOnside(setup, last)).toBe(true)
    expect(autoAction(setup, last)).toMatchObject({ type: 'kickoff', onside: true })
    const early = applyAction(setup, goalLine(setup, [1, 1]), td)
    expect(decideOnside(setup, early)).toBe(false)
    expect(autoAction(setup, early)).toEqual({ type: 'kickoff', onside: false })
    // one drive left and down by more than a touchdown: try it
    const twoScores = applyAction(setup, { ...goalLine(setup, [N - 1, N - 1]), score: [0, 21] }, td)
    expect(decideOnside(setup, twoScores)).toBe(true)
  })

  it('Lab: games finish with onside kicks on; the toggle turns them off; same seed, same result', () => {
    const o = { teams: [thunderHawks, cyclones] as [Team, Team], settings: { ...defaultSettings }, games: 30, seed: 4 }
    for (let g = 0; g < 10; g++) expect(simulateGame(labSetup(o, g)).phase).toBe('over')
    const on = runLab(o)
    const off = runLab({ ...o, settings: { ...defaultSettings, onsideKick: false } })
    expect(on.onsideKick).toBe(true)
    expect(off.onsideTries).toEqual([0, 0])
    expect(on.onsideTries[0] + on.onsideTries[1]).toBeGreaterThan(0)
    expect(on.onsideRecovered[0] + on.onsideRecovered[1]).toBeLessThanOrEqual(on.onsideTries[0] + on.onsideTries[1])
    expect(runLab(o)).toEqual(on)
  }, 60000)
})
