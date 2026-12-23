import { describe, expect, it } from 'vitest'
import { cyclones, nightOwls, rookie, settings as defaultSettings, thunderHawks } from '../rules/rookie-v0.3.1'
import type { Team } from '../rules/types'
import { applyAction, findCard, initialState, pickerWithCard, replay, resolvePlay } from './game'
import { pickLabel, shownPick } from './pickshown'
import { pickerList } from './lineup'
import { exportRow, playByPlayCsv, summarize } from './playtest'
import { diceGrid, roll, startingTotals } from './preroll'
import { playerStats } from './stats'
import type { Action, GameSetup, GameState, PlayInput, SavedGame } from './types'

function setupFor(a: Team, b: Team): GameSetup {
  return {
    id: 'cards', createdAt: '2026-12-22T18:00:00', rulesVersion: rookie.version, mode: 'Rookie',
    settings: { ...defaultSettings }, // +3 matchup bonus
    teams: [structuredClone(a), structuredClone(b)], coaches: ['Kids', 'Dad'], testerGroup: 'Kid + parent (7–9)',
    iCoached: true, firstGame: false, coinWinner: 0, coinChoice: 'receive',
  }
}

const input = (p: Partial<PlayInput>): PlayInput => ({
  offenseCall: 'RUN', defenseCall: 'RUN STOP', offenseCardId: null, defenseCardId: null,
  offensePickId: '', defensePickId: '', offenseDie: 1, defenseDie: 1, ...p,
})

const deckSize = (t: Team) => t.cards.reduce((n, c) => n + c.copies, 0)

describe('deck sizes', () => {
  it('Hawks 20, Cyclones 20, Night Owls 20', () => {
    expect(deckSize(thunderHawks)).toBe(20)
    expect(deckSize(cyclones)).toBe(20)
    expect(deckSize(nightOwls)).toBe(20)
    expect(thunderHawks.cards.filter((c) => c.name === 'WR Reverse')).toHaveLength(1)
    expect(nightOwls.cards.filter((c) => c.name === 'WR Reverse')).toHaveLength(1)
    expect(cyclones.cards.filter((c) => c.name === 'RB Screen')).toHaveLength(1)
  })
})

describe('WR Reverse', () => {
  const setup = setupFor(thunderHawks, cyclones) // Hawks on offense, 1 Momentum each
  // Before Dec 22 2026 Rio Banks started at WR and Maddox Muir was on the bench. Old saved games keep that lineup.
  const oldHawks = structuredClone(thunderHawks)
  oldHawks.players.find((p) => p.id === 'hawks-wr2')!.bench = false
  oldHawks.players.find((p) => p.id === 'hawks-bwr1')!.bench = true
  const oldGame = setupFor(oldHawks, cyclones)

  it('old game, Rio starting, vs RUN STOP: die + Gideon 1 + Rio RUN 1 + YAC 2, and the defense gets no matchup bonus', () => {
    const state = initialState(oldGame)
    const { state: s, record } = resolvePlay(oldGame, state, input({
      offenseCardId: 'wr-reverse', offensePickId: 'hawks-wr2', defensePickId: 'cyc-lb', offenseDie: 4, defenseDie: 3,
    }))
    expect(record.offenseParts).toMatchObject({
      die: 4, anchor: { name: 'Gideon Pryor', rating: 1 }, pick: { name: 'Rio Banks', rating: 1 }, card: 2, matchup: 0, total: 8,
    })
    expect(record.matchupWinner).toBe('defense')
    expect(record.matchupCancelled).toBe(true)
    expect(record.defenseParts!.matchup).toBe(0) // Nova 0 + Rook 2 + die 3, no +3
    expect(record.defenseParts!.total).toBe(5)
    expect(record.offenseCard).toMatchObject({ name: 'WR Reverse', status: 'worked', cost: 1, bonus: 2 })
    expect(s.spent[0]).toBe(1)
  })

  it("Tre (RUN +0, YAC +2) can carry it; vs BLITZ there's no RUN STOP bonus to take away", () => {
    const state = initialState(setup)
    const { record } = resolvePlay(setup, state, input({
      defenseCall: 'BLITZ', offenseCardId: 'wr-reverse', offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb', offenseDie: 4, defenseDie: 3,
    }))
    expect(record.offenseParts).toMatchObject({ pick: { name: 'Tre Kestrel', rating: 0 }, card: 2, total: 4 + 1 + 0 + 2 })
    expect(record.matchupCancelled).toBe(false)
    // Owls: Jonah Pike, RUN +0, YAC +1
    const owls = setupFor(nightOwls, thunderHawks)
    const r2 = resolvePlay(owls, initialState(owls), input({
      offenseCardId: 'wr-reverse', offensePickId: 'owls-wr', defensePickId: 'hawks-lb', offenseDie: 2, defenseDie: 2,
    })).record
    expect(r2.offenseParts).toMatchObject({ anchor: { name: 'Hank Doyle', rating: 2 }, pick: { name: 'Jonah Pike', rating: 0 }, card: 1, total: 5 })
    expect(r2.defenseParts!.matchup).toBe(0)
  })

  it('Milo (an RB) carries: decoy, no effect, no Momentum spent', () => {
    const state = initialState(setup)
    const { state: s, record } = resolvePlay(setup, state, input({
      offenseCardId: 'wr-reverse', offensePickId: 'hawks-rb', defensePickId: 'cyc-lb', offenseDie: 4, defenseDie: 3,
    }))
    expect(record.offenseCard).toMatchObject({ status: 'decoy', cost: 0, bonus: 0 })
    expect(`${record.offenseCard!.name}: ${record.offenseCard!.note}`).toBe('WR Reverse: a WR must carry the ball.')
    expect(record.defenseParts!.matchup).toBe(3) // RUN STOP keeps its bonus
    expect(record.matchupCancelled).toBe(false)
    expect(s.spent[0]).toBe(0)
    expect(s.momentum[0]).toBe(1)
  })

  it('RUN lists the starting WRs with their RUN numbers', () => {
    const run = pickerList(thunderHawks, 'RUN').map((x) => [x.player.name, x.rating])
    expect(run).toContainEqual(['Tre Kestrel', 0])
    expect(run).toContainEqual(['Maddox Muir', 0])
    expect(run.map((x) => x[0])).not.toContain('Rio Banks') // on the bench since Dec 22 2026
  })
})

describe('RB Screen', () => {
  const setup = setupFor(thunderHawks, cyclones)
  const cycBall = (): GameState => ({ ...initialState(setup), possession: 1 })

  it('Brooks vs RUN STOP: die + Mateo 1 + Brooks RUN 3 + 2', () => {
    const { state: s, record } = resolvePlay(setup, cycBall(), input({
      offenseCall: 'SHORT', defenseCall: 'RUN STOP', offenseCardId: 'rb-screen',
      offensePickId: 'cyc-rb', defensePickId: 'hawks-lb', offenseDie: 4, defenseDie: 2,
    }))
    expect(record.offenseParts).toMatchObject({
      die: 4, anchor: { name: 'Mateo Reyes', rating: 1 }, pick: { name: 'Brooks Muir', rating: 3, key: 'RUN' }, card: 2, matchup: 0, total: 10,
    })
    expect(record.offenseCard).toMatchObject({ name: 'RB Screen', status: 'worked', cost: 1, bonus: 2 })
    expect(s.spent[1]).toBe(1)
  })

  it('Brooks vs COVER: still uses RUN +3, but no +2', () => {
    const { record } = resolvePlay(setup, cycBall(), input({
      offenseCall: 'SHORT', defenseCall: 'COVER', offenseCardId: 'rb-screen',
      offensePickId: 'cyc-rb', defensePickId: 'hawks-cb1', offenseDie: 4, defenseDie: 2,
    }))
    expect(record.offenseParts).toMatchObject({ pick: { rating: 3, key: 'RUN' }, card: 0 })
  })

  it('Eli (a WR) is the target: decoy, uses his SHORT number, no Momentum', () => {
    const { state: s, record } = resolvePlay(setup, cycBall(), input({
      offenseCall: 'SHORT', defenseCall: 'RUN STOP', offenseCardId: 'rb-screen',
      offensePickId: 'cyc-wr', defensePickId: 'hawks-lb', offenseDie: 4, defenseDie: 2,
    }))
    expect(record.offenseCard).toMatchObject({ status: 'decoy', cost: 0, bonus: 0 })
    expect(`${record.offenseCard!.name}: ${record.offenseCard!.note}`).toBe('RB Screen: your RB must be the target.')
    expect(record.offenseParts!.pick).toEqual({ id: 'cyc-wr', name: 'Eli Strand', rating: 3 }) // SHORT +3 since Dec 22 2026
    expect(s.spent[1]).toBe(0)
  })
})

describe('Playmakers screen shows a swapped rating', () => {
  const ctx = (oppCall: 'RUN STOP' | 'COVER', momentum = 1) => ({ oppCall, momentum, offenseTeam: cyclones })
  const rbScreen = findCard(cyclones, 'rb-screen')

  it('RB Screen: Brooks shows RUN +3 (not SHORT +1) and moves up to the top, level with Eli; everyone else keeps SHORT', () => {
    const list = pickerWithCard(cyclones, 'SHORT', 'offense', rbScreen, ctx('RUN STOP'))
    const brooks = list.find((x) => x.player.name === 'Brooks Muir')!
    expect(brooks).toMatchObject({ rating: 3, key: 'RUN', callRating: 1 })
    expect(list.slice(0, 2).map((x) => x.player.name).sort()).toEqual(['Brooks Muir', 'Eli Strand'])
    for (let i = 1; i < list.length; i++) expect(list[i - 1].rating).toBeGreaterThanOrEqual(list[i].rating)
    for (const x of list.filter((y) => y !== brooks)) {
      expect(x.key).toBeUndefined()
      expect(x.rating).toBe(x.player.ratings.SHORT ?? 0)
    }
  })

  it('the number shown is the number the play uses', () => {
    const setup = setupFor(thunderHawks, cyclones)
    const state: GameState = { ...initialState(setup), possession: 1 }
    for (const x of pickerWithCard(cyclones, 'SHORT', 'offense', rbScreen, ctx('RUN STOP'))) {
      const rec = resolvePlay(setup, state, input({
        offenseCall: 'SHORT', defenseCall: 'RUN STOP', offenseCardId: 'rb-screen', offensePickId: x.player.id, defensePickId: 'hawks-lb',
      })).record
      expect(rec.offenseParts!.pick.rating).toBe(x.rating)
      expect(rec.offenseParts!.pick.key).toBe(x.key)
    }
  })

  it('no swap when the card would be a decoy (no Momentum, or no card at all)', () => {
    expect(pickerWithCard(cyclones, 'SHORT', 'offense', rbScreen, ctx('COVER', 0)).every((x) => !x.key)).toBe(true)
    expect(pickerWithCard(cyclones, 'SHORT', 'offense', undefined, ctx('COVER')).every((x) => !x.key)).toBe(true)
    // WR Reverse with no Momentum is a decoy: nobody shows YAC
    expect(pickerWithCard(thunderHawks, 'RUN', 'offense', findCard(thunderHawks, 'wr-reverse'), { ...ctx('RUN STOP', 0), offenseTeam: thunderHawks })
      .every((x) => !x.key)).toBe(true)
  })
})

describe('WR Reverse and RB Screen show the number the card uses', () => {
  const hawks = setupFor(thunderHawks, cyclones)
  const wrReverse = findCard(thunderHawks, 'wr-reverse')
  const run = (pickId: string) => resolvePlay(hawks, initialState(hawks), input({
    offenseCardId: 'wr-reverse', offensePickId: pickId, defensePickId: 'cyc-lb', offenseDie: 4, defenseDie: 3,
  })).record

  it('picker: a WR carrying WR Reverse shows YAC (Tre Kestrel YAC +2), the RB keeps RUN', () => {
    const list = pickerWithCard(thunderHawks, 'RUN', 'offense', wrReverse, { oppCall: 'RUN STOP', momentum: 1, offenseTeam: thunderHawks })
    expect(list.find((x) => x.player.name === 'Tre Kestrel')).toMatchObject({ key: 'YAC', rating: 2, callRating: 0 })
    expect(list.find((x) => x.player.name === 'Milo Grant')!.key).toBeUndefined() // an RB: decoy, plain RUN
  })

  it('math check, Before the roll and CSV say "Tre Kestrel YAC +2", and the parts still add up', () => {
    const rec = run('hawks-wr1')
    const op = rec.offenseParts!
    const shown = shownPick(op, rec.offenseCard)
    expect(shown).toEqual({ key: 'YAC', rating: 2, card: 0 })
    expect(pickLabel(op, rec.offenseCard)).toBe('Tre Kestrel YAC +2')
    expect(op.die + op.anchor.rating + shown.rating + op.matchup + shown.card).toBe(op.total) // math unchanged
    const csv = playByPlayCsv(hawks, replay(hawks, [{ type: 'play', input: input({
      offenseCardId: 'wr-reverse', offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb', offenseDie: 4, defenseDie: 3,
    }) }]))
    const [head, row] = csv.trim().split(/\r?\n/).map((l) => l.split(','))
    expect(row[head.indexOf('Off Player')]).toBe('Tre Kestrel YAC +2')
  })

  it('a WR with a RUN number too (Rio Banks, old games) shows both, still adding up', () => {
    const old = structuredClone(thunderHawks)
    old.players.find((p) => p.id === 'hawks-wr2')!.bench = false
    old.players.find((p) => p.id === 'hawks-bwr1')!.bench = true
    const g = setupFor(old, cyclones)
    const rec = resolvePlay(g, initialState(g), input({
      offenseCardId: 'wr-reverse', offensePickId: 'hawks-wr2', defensePickId: 'cyc-lb', offenseDie: 4, defenseDie: 3,
    })).record
    const op = rec.offenseParts!
    expect(pickLabel(op, rec.offenseCard)).toBe('Rio Banks RUN + YAC +3')
    expect(op.die + op.anchor.rating + shownPick(op, rec.offenseCard).rating + op.matchup + shownPick(op, rec.offenseCard).card).toBe(op.total)
  })

  it('RB Screen: Brooks Muir RUN +3 in the label and the CSV', () => {
    const g = setupFor(thunderHawks, cyclones)
    const state: GameState = { ...initialState(g), possession: 1 }
    const inp = input({ offenseCall: 'SHORT', defenseCall: 'RUN STOP', offenseCardId: 'rb-screen', offensePickId: 'cyc-rb', defensePickId: 'hawks-lb' })
    const rec = resolvePlay(g, state, inp).record
    expect(pickLabel(rec.offenseParts!, rec.offenseCard)).toBe('Brooks Muir RUN +3')
    expect(shownPick(rec.offenseParts!, rec.offenseCard).card).toBe(rec.offenseParts!.card)
  })

  it('no card, or a decoy: the plain number', () => {
    const rec = resolvePlay(hawks, initialState(hawks), input({ offensePickId: 'hawks-rb', defensePickId: 'cyc-lb' })).record
    expect(pickLabel(rec.offenseParts!, rec.offenseCard)).toBe(`Milo Grant +${rec.offenseParts!.pick.rating}`)
    const decoy = run('hawks-rb')
    expect(decoy.offenseCard!.status).toBe('decoy')
    expect(shownPick(decoy.offenseParts!, decoy.offenseCard).key).toBeUndefined()
  })
})

describe('the new cards everywhere', () => {
  it('Before the roll: starting totals and every grid cell match the real play', () => {
    const hawks = setupFor(thunderHawks, cyclones)
    const cases: [GameSetup, GameState, Omit<PlayInput, 'offenseDie' | 'defenseDie'>, number, number][] = [
      // Gideon 1 + Tre RUN 0 + YAC 2 = 3 vs Nova 0 + Rook 2 (RUN STOP's +3 taken away) = 2
      [hawks, initialState(hawks), input({ offenseCardId: 'wr-reverse', offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb' }), 3, 2],
      [hawks, initialState(hawks), input({ offenseCardId: 'wr-reverse', offensePickId: 'hawks-rb', defensePickId: 'cyc-lb' }), 2, 5],
      [hawks, { ...initialState(hawks), possession: 1 },
        input({ offenseCall: 'SHORT', offenseCardId: 'rb-screen', offensePickId: 'cyc-rb', defensePickId: 'hawks-lb' }), 6, 4],
    ]
    for (const [setup, state, pre, offStart, defStart] of cases) {
      const t = startingTotals(setup, state, pre)
      expect([t.offenseStart, t.defenseStart]).toEqual([offStart, defStart])
      const grid = diceGrid(setup, state, pre)
      for (let od = 1; od <= 6; od++) for (let dd = 1; dd <= 6; dd++) {
        expect(grid[dd - 1][od - 1].record).toEqual(resolvePlay(setup, state, roll(pre, od, dd)).record)
      }
    }
  })

  it('stats and the CSV export name the cards exactly, with worked or decoy', () => {
    const setup = setupFor(thunderHawks, cyclones)
    const actions: Action[] = [
      { type: 'play', input: input({ offenseCardId: 'wr-reverse', offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb', offenseDie: 5, defenseDie: 2 }), at: 60000 },
      { type: 'play', input: input({ offenseCardId: 'wr-reverse', offensePickId: 'hawks-rb', defensePickId: 'cyc-lb', offenseDie: 5, defenseDie: 2 }), at: 120000 },
    ]
    let state = initialState(setup)
    for (const a of actions) state = applyAction(setup, state, a)
    const game: SavedGame = {
      setup, actions, timer: { startedAt: 0, pausedAt: null, pausedMs: 0, endedAt: 600000 },
      info: { venue: '', teachMin: '', kidAgain: 'n/a', parentAgain: 'n/a', emails: '', notes: '' }, finished: false,
    }
    const csv = playByPlayCsv(setup, state).trim().split('\r\n')
    expect(csv[1]).toContain('WR Reverse,worked')
    expect(csv[2]).toContain('WR Reverse,decoy')
    expect(summarize(game, state).cards.find((c) => c.name === 'WR Reverse')).toMatchObject({ worked: 1, decoy: 1 })
    expect(exportRow(game, state)[16]).toContain('Cards played 2 (1 worked)')
    const tre = playerStats(setup, state).find((l) => l.id === 'hawks-wr1')!
    expect(tre.rushAtt).toBe(1) // the WR is credited with the run
    expect(tre.rushYds).toBe(state.log[0].yards)
  })
})
