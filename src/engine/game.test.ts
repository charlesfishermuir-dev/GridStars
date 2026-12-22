import { describe, expect, it } from 'vitest'
import { cyclones, nightOwls, rookie, settings as defaultSettings, thunderHawks } from '../rules/rookie-v0.3.1'
import type { DefenseCall, OffenseCall, Settings } from '../rules/types'
import {
  applyAction, ballSpotLabel, downLabel, evaluateCard, fieldGoalInfo, initialState, outcomeFor,
  replay, resolveFieldGoal, resolvePlay, resolvePunt,
} from './game'
import { DEFENSE_CALLS, DEFENSE_SLOTS, OFFENSE_CALLS, OFFENSE_SLOTS, anchorFor, isEligible, pickerList } from './lineup'
import type { GameSetup, GameState, PlayInput, Side } from './types'

// ---------- helpers ----------

function makeSetup(over: Partial<Settings> = {}, coinWinner: Side = 0): GameSetup {
  return {
    id: 'test',
    createdAt: '2026-12-21T00:00:00Z',
    rulesVersion: rookie.version,
    mode: 'Rookie',
    // These tests were written for a +2 matchup bonus (the default until Dec 22 2026). Night Owls tests use the +3 default.
    settings: { ...defaultSettings, matchupBonus: 2, ...over },
    teams: [structuredClone(thunderHawks), structuredClone(cyclones)],
    coaches: ['Kids', 'Dad'],
    testerGroup: 'Kid + parent (7–9)',
    iCoached: true,
    firstGame: false,
    coinWinner,
    coinChoice: 'receive',
  }
}

/** Fresh game with Hawks (team 0) on offense, plus any state overrides. */
function start(stateOver: Partial<GameState> = {}, setupOver: Partial<Settings> = {}) {
  const setup = makeSetup(setupOver)
  const state = { ...initialState(setup), ...stateOver }
  return { setup, state }
}

// Default Players for each call, Hawks offense / Cyclones defense.
const HAWKS_PICK: Record<OffenseCall, string> = { RUN: 'hawks-rb', SHORT: 'hawks-wr1', DEEP: 'hawks-wr1' }
const CYC_PICK: Record<DefenseCall, string> = { 'RUN STOP': 'cyc-lb', BLITZ: 'cyc-lb', COVER: 'cyc-cb1' }

type Want = Partial<PlayInput> & { margin?: number; doubles?: boolean }

/**
 * Runs one play. Give `margin` (and `doubles`) and it picks dice that produce exactly that margin.
 */
function play(setup: GameSetup, state: GameState, want: Want) {
  const off = state.possession
  const offenseCall = want.offenseCall ?? 'RUN'
  const defenseCall = want.defenseCall ?? 'RUN STOP'
  const base: PlayInput = {
    offenseCall,
    defenseCall,
    offenseCardId: null,
    defenseCardId: null,
    offensePickId: off === 0 ? HAWKS_PICK[offenseCall] : 'cyc-rb',
    defensePickId: off === 0 ? CYC_PICK[defenseCall] : 'hawks-lb',
    offenseDie: 1,
    defenseDie: 1,
    ...want,
  }
  if (want.margin === undefined) return resolvePlay(setup, state, base)
  const m11 = resolvePlay(setup, state, { ...base, offenseDie: 1, defenseDie: 1 }).record.margin!
  for (let od = 1; od <= 6; od++) {
    for (let dd = 1; dd <= 6; dd++) {
      if ((od === dd) !== !!want.doubles) continue
      if (m11 + (od - 1) - (dd - 1) === want.margin) {
        return resolvePlay(setup, state, { ...base, offenseDie: od, defenseDie: dd })
      }
    }
  }
  throw new Error(`Can't make margin ${want.margin} (doubles ${!!want.doubles}) from base ${m11}`)
}

// ---------- tests ----------

describe('setup and drive start', () => {
  it('receiving team starts 1st & 10 at its own 25 and both coaches gain 1 Momentum', () => {
    const setup = makeSetup()
    const s = initialState(setup)
    expect(s.possession).toBe(0)
    expect(s.ballOn).toBe(25)
    expect(downLabel(s)).toBe('1st & 10')
    expect(ballSpotLabel(setup, s)).toBe('Hawks 25')
    expect(s.momentum).toEqual([1, 1])
    expect(s.drivesStarted).toEqual([1, 0])
  })

  it('kicking off: the coin winner who kicks lets the other team receive', () => {
    const setup = { ...makeSetup({}, 0), coinChoice: 'kick' as const }
    expect(initialState(setup).possession).toBe(1)
  })
})

describe('Result chart: every row', () => {
  const rows: [number, string, string, string][] = [
    [-9, 'fumble', 'interception', 'interception'],
    [-7, 'fumble', 'interception', 'interception'],
    [-6, 'gain-1', 'interception', 'interception'],
    [-5, 'gain-1', 'sackOrIncomplete-7', 'sackOrIncomplete-7'],
    [-4, 'gain-1', 'sackOrIncomplete-7', 'sackOrIncomplete-7'],
    [-3, 'gain2', 'incomplete', 'incomplete'],
    [-1, 'gain2', 'incomplete', 'incomplete'],
    [0, 'gain5', 'gain7', 'incomplete'],
    [1, 'gain5', 'gain7', 'gain20'],
    [2, 'gain5', 'gain7', 'gain20'],
    [3, 'gain8', 'gain11', 'gain20'],
    [4, 'gain8', 'gain11', 'gain30'],
    [5, 'gain8', 'gain11', 'gain30'],
    [6, 'gain14', 'gain18', 'gain30'],
    [7, 'gain14', 'gain18', 'gain50'],
    [12, 'gain14', 'gain18', 'gain50'],
  ]
  const label = (o: ReturnType<typeof outcomeFor>) => ('yards' in o ? `${o.kind}${o.yards}` : o.kind)
  for (const [margin, run, short, deep] of rows) {
    it(`margin ${margin}`, () => {
      expect(label(outcomeFor('RUN', margin))).toBe(run)
      expect(label(outcomeFor('SHORT', margin))).toBe(short)
      expect(label(outcomeFor('DEEP', margin))).toBe(deep)
    })
  }
})

describe('totals and matchup', () => {
  it('total = die + anchor + pick + matchup + card; RUN vs RUN STOP gives the defense +2', () => {
    const { setup, state } = start()
    const { record } = play(setup, state, { offenseDie: 4, defenseDie: 3 })
    // Hawks RUN: OL Gideon +1, RB Milo +1. Cyclones RUN STOP: DL Nova (no rating = 0), LB Rook +2, +2 matchup
    expect(record.offenseParts).toMatchObject({ die: 4, anchor: { rating: 1 }, pick: { rating: 1 }, matchup: 0, total: 6 })
    expect(record.defenseParts).toMatchObject({ die: 3, anchor: { name: 'Nova Sterling', rating: 0 }, pick: { rating: 2 }, matchup: 2, total: 7 })
    expect(record.margin).toBe(-1)
    expect(record.matchupWinner).toBe('defense')
  })

  it('matchup bonus comes from settings (+3 test game)', () => {
    const { setup, state } = start({}, { matchupBonus: 3 })
    const { record } = play(setup, state, { offenseCall: 'RUN', defenseCall: 'COVER' })
    expect(record.offenseParts!.matchup).toBe(3)
    expect(record.defenseParts!.matchup).toBe(0)
  })

  it('every matchup chart cell', () => {
    const expected: Record<OffenseCall, Record<DefenseCall, string>> = {
      RUN: { 'RUN STOP': 'defense', BLITZ: 'even', COVER: 'offense' },
      SHORT: { 'RUN STOP': 'even', BLITZ: 'offense', COVER: 'defense' },
      DEEP: { 'RUN STOP': 'offense', BLITZ: 'defense', COVER: 'even' },
    }
    for (const oc of ['RUN', 'SHORT', 'DEEP'] as OffenseCall[]) {
      for (const dc of ['RUN STOP', 'BLITZ', 'COVER'] as DefenseCall[]) {
        const { setup, state } = start()
        expect(play(setup, state, { offenseCall: oc, defenseCall: dc }).record.matchupWinner).toBe(expected[oc][dc])
      }
    }
  })

  it('rejects an ineligible Player (OL can\'t be the RUN pick, bench can\'t play)', () => {
    const { setup, state } = start()
    expect(() => play(setup, state, { offensePickId: 'hawks-ol' })).toThrow()
    expect(() => play(setup, state, { offenseCall: 'DEEP', offensePickId: 'hawks-wr2' })).toThrow() // Rio, on the bench
    expect(() => play(setup, state, { offenseCall: 'DEEP', offensePickId: 'hawks-rb' })).toThrow()
  })

  it('picker lists only the legal Players, best rating first', () => {
    expect(pickerList(cyclones, 'BLITZ').map((x) => x.player.name)).toEqual(['Rook Halvorsen', 'Ines Calloway', 'Mara Lind', 'Theo Brandt'])
  })
})

describe('Playmakers screen: only legal choices', () => {
  const TEAMS = [thunderHawks, cyclones, nightOwls]
  const CALLS = [...OFFENSE_CALLS, ...DEFENSE_CALLS]

  it('never lists the anchor (Everest is the automatic QB, so he is not a receiver)', () => {
    for (const team of TEAMS) for (const call of CALLS) {
      const anchor = anchorFor(team, call)!
      expect(pickerList(team, call).map((x) => x.player.id)).not.toContain(anchor.id)
    }
    expect(pickerList(thunderHawks, 'SHORT').map((x) => x.player.name)).not.toContain('Everest Muir')
    const { setup, state } = start()
    expect(() => play(setup, state, { offenseCall: 'SHORT', defenseCall: 'COVER', offensePickId: 'hawks-qb' })).toThrow()
  })

  it('never lists bench Players', () => {
    for (const team of TEAMS) for (const call of CALLS) {
      expect(pickerList(team, call).every((x) => !x.player.bench)).toBe(true)
    }
    // Rio Banks went to the bench on Dec 22 2026 (Maddox Muir starts).
    for (const call of OFFENSE_CALLS) expect(pickerList(thunderHawks, call).map((x) => x.player.name)).not.toContain('Rio Banks')
    const { setup, state } = start()
    expect(() => play(setup, state, { offenseCall: 'SHORT', offensePickId: 'hawks-wr2' })).toThrow()
  })

  it('offense lists only QB/RB/WR/TE; defense only DL/LB/CB/S', () => {
    for (const team of TEAMS) {
      for (const call of OFFENSE_CALLS) for (const x of pickerList(team, call)) expect(OFFENSE_SLOTS).toContain(x.player.slot)
      for (const call of DEFENSE_CALLS) for (const x of pickerList(team, call)) expect(DEFENSE_SLOTS).toContain(x.player.slot)
    }
    // A defender with a RUN number still can't carry the ball, and the OL/K never show up.
    const twoWay = structuredClone(thunderHawks)
    twoWay.players.find((p) => p.id === 'hawks-lb')!.ratings.RUN = 3
    twoWay.players.find((p) => p.id === 'hawks-k')!.ratings.RUN = 1
    const runners = pickerList(twoWay, 'RUN').map((x) => x.player.id)
    expect(runners).not.toContain('hawks-lb')
    expect(runners).not.toContain('hawks-k')
    expect(runners).not.toContain('hawks-ol')
    const setup = { ...makeSetup(), teams: [twoWay, structuredClone(cyclones)] as GameSetup['teams'] }
    expect(() => play(setup, initialState(setup), { offensePickId: 'hawks-lb' })).toThrow()
  })

  it('RUN lists every starting QB/RB/WR/TE, +0 runners included, and a +0 runner can carry', () => {
    expect(pickerList(thunderHawks, 'RUN').map((x) => [x.player.name, x.rating])).toEqual([
      ['Everest Muir', 1], ['Milo Grant', 1], ['Tre Kestrel', 0], ['Maddox Muir', 0],
    ])
    const { setup, state } = start()
    const { record } = play(setup, state, { offenseCall: 'RUN', offensePickId: 'hawks-wr1', offenseDie: 4, defenseDie: 3 })
    expect(record.offenseParts!.pick).toMatchObject({ name: 'Tre Kestrel', rating: 0 })
  })

  it('defense lists every starting defender except the anchor, +0 included', () => {
    for (const team of TEAMS) for (const call of DEFENSE_CALLS) {
      const anchor = anchorFor(team, call)!
      const expected = team.players.filter((p) => !p.bench && DEFENSE_SLOTS.includes(p.slot) && p.id !== anchor.id).map((p) => p.id).sort()
      expect(pickerList(team, call).map((x) => x.player.id).sort()).toEqual(expected)
    }
    // Hawks RUN STOP: the CBs have no RUN STOP number but are listed at +0, at the bottom.
    expect(pickerList(thunderHawks, 'RUN STOP').map((x) => [x.player.name, x.rating])).toEqual([
      ['Kenji Vale', 2], ['Jude Rennick', 1], ['Nia Castillo', 0], ['Ari Moss', 0],
    ])
    // A +0 defender can make the play.
    const { setup, state } = start()
    const { record } = play(setup, state, { defenseCall: 'RUN STOP', defensePickId: 'cyc-cb1' })
    expect(record.defenseParts!.pick).toMatchObject({ name: 'Theo Brandt', rating: 0 })
  })

  it("every listed Player can really be picked, and everyone left out can't", () => {
    for (const team of TEAMS) for (const call of CALLS) {
      const listed = new Set(pickerList(team, call).map((x) => x.player.id))
      for (const p of team.players) expect(listed.has(p.id)).toBe(isEligible(team, call, p))
    }
  })

  it("shows each Player's number for the call, +0 included, best first", () => {
    for (const team of TEAMS) for (const call of CALLS) {
      const list = pickerList(team, call)
      for (const x of list) expect(x.rating).toBe(x.player.ratings[call] ?? 0)
      for (let i = 1; i < list.length; i++) expect(list[i - 1].rating).toBeGreaterThanOrEqual(list[i].rating)
    }
    // Hawks DEEP: Maddox +3; Tre has no DEEP number but is a legal target, shown as +0.
    expect(pickerList(thunderHawks, 'DEEP').map((x) => [x.player.name, x.rating])).toEqual([['Maddox Muir', 3], ['Tre Kestrel', 0]])
    expect(pickerList(thunderHawks, 'SHORT').map((x) => [x.player.name, x.rating])).toEqual([['Tre Kestrel', 3], ['Milo Grant', 2], ['Maddox Muir', 1]])
    expect(pickerList(nightOwls, 'DEEP').map((x) => [x.player.name, x.rating])).toEqual([['Jonah Pike', 2], ['Abby Schiller', 2]])
  })
})

describe('moving the ball and downs', () => {
  it('a short gain moves the ball and uses a down', () => {
    const { setup, state } = start()
    const { state: s, record } = play(setup, state, { margin: -1 })
    expect(record.yards).toBe(2)
    expect(s.ballOn).toBe(27)
    expect(downLabel(s)).toBe('2nd & 8')
  })

  it('10 yards earns a new 1st & 10; inside the 10 it is "and goal"', () => {
    const { setup, state } = start({ ballOn: 80, lineToGain: 90, down: 3 })
    const { state: s, record } = play(setup, state, { offenseCall: 'SHORT', defenseCall: 'RUN STOP', margin: 3 })
    expect(record.yards).toBe(11)
    expect(record.firstDown).toBe(true)
    expect(s.ballOn).toBe(91)
    expect(downLabel(s)).toBe('1st & Goal')
    expect(ballSpotLabel(setup, s)).toBe('Cyclones 9')
  })

  it('a gain that reaches the end zone is a touchdown (7) and the other team starts at its 25', () => {
    const { setup, state } = start({ ballOn: 95, lineToGain: 100 })
    const { state: s, record } = play(setup, state, { margin: 0 })
    expect(record.touchdown).toBe(true)
    expect(s.score).toEqual([7, 0])
    expect(s.possession).toBe(1)
    expect(s.ballOn).toBe(25)
    expect(s.drives[0].result).toBe('Touchdown')
    expect(record.momentumChanges.find((m) => m.reason === 'Touchdown')).toBeUndefined()
  })

  it('a loss behind the own goal line is a safety: 2 points and the scoring team gets the ball at its 25', () => {
    const { setup, state } = start({ ballOn: 3, lineToGain: 13 })
    const { state: s, record } = play(setup, state, { offenseCall: 'DEEP', defenseCall: 'BLITZ', margin: -4 })
    expect(record.result).toBe('sack')
    expect(record.safety).toBe(true)
    expect(s.score).toEqual([0, 2])
    expect(s.possession).toBe(1)
    expect(s.ballOn).toBe(25)
  })
})

describe('sacks only against BLITZ', () => {
  it('DEEP at margin -4 vs BLITZ is a sack for -7 and the defense gains 1 Momentum', () => {
    const { setup, state } = start({ ballOn: 40, lineToGain: 50 })
    const { state: s, record } = play(setup, state, { offenseCall: 'DEEP', defenseCall: 'BLITZ', margin: -4 })
    expect(record.result).toBe('sack')
    expect(record.headline).toBe('SACK!')
    expect(s.ballOn).toBe(33)
    expect(s.momentum[1]).toBe(2)
  })

  it('DEEP at margin -5 vs COVER is just incomplete', () => {
    const { setup, state } = start({ ballOn: 40, lineToGain: 50 })
    const { state: s, record } = play(setup, state, { offenseCall: 'DEEP', defenseCall: 'COVER', margin: -5 })
    expect(record.result).toBe('incomplete')
    expect(s.ballOn).toBe(40)
    expect(s.momentum[1]).toBe(1)
  })
})

describe('turnovers', () => {
  it('fumble: other team takes over at the spot, new drive, defense +2 Momentum', () => {
    const { setup, state } = start({ ballOn: 40, lineToGain: 50, momentum: [0, 0] })
    const { state: s, record } = play(setup, state, { margin: -7 })
    expect(record.result).toBe('fumble')
    expect(record.turnover).toBe(true)
    expect(s.possession).toBe(1)
    expect(s.ballOn).toBe(60)
    expect(downLabel(s)).toBe('1st & 10')
    // +2 forced turnover, then +1 new drive (both coaches)
    expect(s.momentum).toEqual([1, 3])
    expect(s.drivesStarted).toEqual([1, 1])
  })

  it('interception on DEEP at margin -6', () => {
    const { setup, state } = start({ ballOn: 30, lineToGain: 40 })
    const { state: s, record } = play(setup, state, { offenseCall: 'DEEP', defenseCall: 'BLITZ', margin: -6 })
    expect(record.result).toBe('interception')
    expect(record.headline).toBe('Picked off!')
    expect(s.ballOn).toBe(70)
  })
})

describe('doubles', () => {
  it('offense wins by 2+ on doubles: BIG PLAY doubles the gain and +1 Momentum', () => {
    const { setup, state } = start({ ballOn: 30, lineToGain: 40, momentum: [0, 0] })
    // SHORT vs RUN STOP: margin 4 on doubles -> +11 doubled
    const { state: s, record } = play(setup, state, { margin: 4, doubles: true, offenseCall: 'SHORT', defenseCall: 'RUN STOP' })
    expect(record.bigPlay).toBe(true)
    expect(record.yards).toBe(22)
    expect(s.ballOn).toBe(52)
    expect(s.momentum[0]).toBe(1)
    expect(record.headline).toBe('BIG PLAY! First down! +22 yards!')
  })

  it('defense wins by 2+ on doubles: defense +1 Momentum', () => {
    const { setup, state } = start({ momentum: [0, 0] })
    const { state: s } = play(setup, state, { margin: -2, doubles: true })
    expect(s.momentum).toEqual([0, 1])
  })

  it('doubles with a margin of +1 or -1 do nothing extra', () => {
    const { setup, state } = start({ momentum: [0, 0] })
    // RUN vs BLITZ with Draw Play (+2): margin -1 on doubles
    const { state: s, record } = play(setup, state, {
      margin: -1, doubles: true, offenseCall: 'RUN', defenseCall: 'BLITZ', offenseCardId: 'draw-play',
    })
    expect(record.bigPlay).toBe(false)
    expect(s.momentum).toEqual([0, 0])
  })
})

describe('4th down', () => {
  it('converting a 4th down: offense +1 Momentum', () => {
    const { setup, state } = start({ ballOn: 40, lineToGain: 42, down: 4, momentum: [0, 0] })
    const { state: s, record } = play(setup, state, { margin: -1 })
    expect(record.fourthDownConverted).toBe(true)
    expect(downLabel(s)).toBe('1st & 10')
    expect(s.momentum[0]).toBe(1)
  })

  it('failing a 4th down: other team gets the ball at the spot, defense +1 Momentum', () => {
    const { setup, state } = start({ ballOn: 40, lineToGain: 45, down: 4, momentum: [0, 0] })
    const { state: s, record } = play(setup, state, { margin: -1 })
    expect(record.turnoverOnDowns).toBe(true)
    expect(record.headline).toBe('Stopped on 4th down!')
    expect(s.possession).toBe(1)
    expect(s.ballOn).toBe(58)
    expect(s.drives[0].result).toBe('Downs')
    // +1 stop, then +1 each for the new drive
    expect(s.momentum).toEqual([1, 2])
  })
})

describe('punts and touchbacks', () => {
  it('punt moves the ball 40 yards and the other team takes over', () => {
    const { setup, state } = start({ ballOn: 30, down: 4 })
    const { state: s, record } = resolvePunt(setup, state)
    expect(record.result).toBe('punt')
    expect(s.possession).toBe(1)
    expect(s.ballOn).toBe(30)
    expect(s.drives[0].result).toBe('Punt')
  })

  it('a punt that would reach the end zone is a touchback at the 20', () => {
    const { setup, state } = start({ ballOn: 65, down: 4 })
    const { state: s, record } = resolvePunt(setup, state)
    expect(record.result).toBe('touchback')
    expect(s.ballOn).toBe(20)
  })
})

describe('field goals', () => {
  it('distance = yards to goal + 17, and the roll needed by band', () => {
    expect(fieldGoalInfo(defaultSettings, 83)).toEqual({ distance: 34, need: 3 })
    expect(fieldGoalInfo(defaultSettings, 82)).toEqual({ distance: 35, need: 5 })
    expect(fieldGoalInfo(defaultSettings, 73)).toEqual({ distance: 44, need: 5 })
    expect(fieldGoalInfo(defaultSettings, 72)).toEqual({ distance: 45, need: 7 })
    expect(fieldGoalInfo(defaultSettings, 63)).toEqual({ distance: 54, need: 7 })
    expect(fieldGoalInfo(defaultSettings, 62)).toEqual({ distance: 55, need: null })
  })

  it('make = 3 points (die + KICK), other team starts at its 25', () => {
    const { setup, state } = start({ ballOn: 85, down: 4 }) // 32 yards, needs 3
    const { state: s, record } = resolveFieldGoal(setup, state, 2) // 2 + KICK 1 = 3
    expect(record.result).toBe('fgGood')
    expect(s.score).toEqual([3, 0])
    expect(s.possession).toBe(1)
    expect(s.ballOn).toBe(25)
  })

  it('miss = other team\'s ball at the spot', () => {
    const { setup, state } = start({ ballOn: 75, down: 4 })
    const { state: s, record } = resolveFieldGoal(setup, state, 3) // 4 vs need 5
    expect(record.result).toBe('fgMiss')
    expect(s.score).toEqual([0, 0])
    expect(s.ballOn).toBe(25)
    expect(s.drives[0].result).toBe('Missed FG')
  })

  it('55+ yards is not allowed', () => {
    const { setup, state } = start({ ballOn: 60, down: 4 })
    expect(() => resolveFieldGoal(setup, state, 6)).toThrow()
  })
})

describe('Momentum', () => {
  it('caps at 3 and counts what was wasted', () => {
    const { setup, state } = start({ ballOn: 40, lineToGain: 50, momentum: [3, 3] })
    const { state: s } = play(setup, state, { margin: -7 }) // fumble: def +2, then +1 each new drive
    expect(s.momentum).toEqual([3, 3])
    expect(s.wasted).toEqual([1, 3])
  })

  it('Rally: a team starting a drive 8+ behind gains 1 extra', () => {
    const { setup, state } = start({ ballOn: 95, lineToGain: 100, score: [0, 0], momentum: [0, 0] })
    // Hawks score a TD (7-0). Not enough. Then make it 8+:
    const s1 = play(setup, { ...state, score: [1, 0] }, { margin: 0 }).state // 8-0
    expect(s1.possession).toBe(1)
    expect(s1.momentum).toEqual([1, 2])
    expect(s1.notices.some((n) => n.startsWith('Rally'))).toBe(true)
  })

  it('a card that works costs Momentum and counts as spent', () => {
    const { setup, state } = start({ momentum: [1, 1] })
    const { state: s, record } = play(setup, state, { offenseCall: 'DEEP', defenseCall: 'COVER', offenseCardId: 'go-route' })
    expect(record.offenseCard!.status).toBe('worked')
    expect(s.spent[0]).toBe(1)
  })
})

describe('Play cards', () => {
  const ctx = (myCall: string, oppCall: string, extra = {}) => ({
    myCall: myCall as OffenseCall, oppCall: oppCall as DefenseCall, momentum: 3, offenseTeam: cyclones, ...extra,
  })
  const hawk = (id: string) => thunderHawks.cards.find((c) => c.id === id)!
  const cyc = (id: string) => cyclones.cards.find((c) => c.id === id)!

  it('a card that does not fit the call is a decoy and costs nothing', () => {
    const { setup, state } = start({ momentum: [1, 1] })
    const { state: s, record } = play(setup, state, { offenseCall: 'RUN', offenseCardId: 'go-route' })
    expect(record.offenseCard).toMatchObject({ status: 'decoy', cost: 0, bonus: 0 })
    expect(record.offenseCard!.note).toMatch(/Decoy, no effect/)
    expect(s.spent[0]).toBe(0)
  })

  it('a card the coach can\'t afford is a decoy', () => {
    const r = evaluateCard(hawk('go-route'), 'offense', { ...ctx('DEEP', 'COVER'), momentum: 0 })
    expect(r.status).toBe('decoy')
  })

  it('Quick Slant / Inside Zone / Cover 2 / Gap Control / Check-Down / Go Route: flat bonus', () => {
    expect(evaluateCard(hawk('quick-slant'), 'offense', ctx('SHORT', 'COVER')).bonus).toBe(1)
    expect(evaluateCard(cyc('inside-zone'), 'offense', ctx('RUN', 'COVER')).bonus).toBe(1)
    expect(evaluateCard(hawk('cover-2'), 'defense', ctx('COVER', 'RUN')).bonus).toBe(1)
    expect(evaluateCard(hawk('gap-control'), 'defense', ctx('RUN STOP', 'RUN')).bonus).toBe(1)
    expect(evaluateCard(cyc('check-down'), 'offense', ctx('SHORT', 'BLITZ')).bonus).toBe(1)
    expect(evaluateCard(hawk('go-route'), 'offense', ctx('DEEP', 'BLITZ')).bonus).toBe(2)
  })

  it('Hot Route / Draw Play / Counter: +2 only vs BLITZ', () => {
    for (const [card, call] of [[hawk('hot-route'), 'SHORT'], [hawk('draw-play'), 'RUN'], [cyc('counter'), 'RUN']] as const) {
      expect(evaluateCard(card, 'offense', ctx(call, 'BLITZ')).bonus).toBe(2)
      const miss = evaluateCard(card, 'offense', ctx(call, 'COVER'))
      expect(miss.status).toBe('worked')
      expect(miss.bonus).toBe(0)
    }
  })

  it('Play Action / Bootleg: +3 only vs RUN STOP', () => {
    expect(evaluateCard(hawk('play-action'), 'offense', ctx('DEEP', 'RUN STOP')).bonus).toBe(3)
    expect(evaluateCard(hawk('play-action'), 'offense', ctx('SHORT', 'RUN STOP')).bonus).toBe(3)
    expect(evaluateCard(hawk('play-action'), 'offense', ctx('SHORT', 'BLITZ')).bonus).toBe(0)
    expect(evaluateCard(cyc('bootleg'), 'offense', ctx('SHORT', 'RUN STOP')).bonus).toBe(3)
    expect(evaluateCard(cyc('bootleg'), 'offense', ctx('SHORT', 'COVER')).bonus).toBe(0)
  })

  it('QB Spy: +1, or +3 if the ball carrier is the QB', () => {
    expect(evaluateCard(hawk('qb-spy'), 'defense', ctx('RUN STOP', 'RUN', { offensePickSlot: 'RB' })).bonus).toBe(1)
    expect(evaluateCard(hawk('qb-spy'), 'defense', ctx('RUN STOP', 'RUN', { offensePickSlot: 'QB' })).bonus).toBe(3)
    expect(evaluateCard(hawk('qb-spy'), 'defense', ctx('RUN STOP', 'SHORT')).bonus).toBe(1)
  })

  it('Press Man: +1, or +2 if the picked Player has COVER +2 or more', () => {
    expect(evaluateCard(hawk('press-man'), 'defense', ctx('COVER', 'SHORT', { defensePickCover: 1 })).bonus).toBe(1)
    expect(evaluateCard(hawk('press-man'), 'defense', ctx('COVER', 'SHORT', { defensePickCover: 2 })).bonus).toBe(2)
  })

  it('Fire Zone / Stunt: the offense loses its matchup bonus if it called SHORT', () => {
    const { setup, state } = start({ possession: 1 })
    // Cyclones on offense call SHORT vs Hawks BLITZ (offense would win +2) with Fire Zone
    const { record } = play(setup, state, {
      offenseCall: 'SHORT', defenseCall: 'BLITZ', offensePickId: 'cyc-wr', defensePickId: 'hawks-lb', defenseCardId: 'fire-zone',
      ...{ offenseCardId: null },
    })
    expect(record.matchupWinner).toBe('offense')
    expect(record.matchupCancelled).toBe(true)
    expect(record.offenseParts!.matchup).toBe(0)
    expect(evaluateCard(cyc('stunt'), 'defense', ctx('BLITZ', 'SHORT')).cancelOffenseMatchup).toBe(true)
    expect(evaluateCard(cyc('stunt'), 'defense', ctx('BLITZ', 'DEEP')).cancelOffenseMatchup).toBe(false)
  })

  it('QB Power: +2, but a decoy (no cost) unless the ball carrier is the QB', () => {
    expect(evaluateCard(cyc('qb-power'), 'offense', ctx('RUN', 'COVER', { offensePickSlot: 'QB' })).bonus).toBe(2)
    const rb = evaluateCard(cyc('qb-power'), 'offense', ctx('RUN', 'COVER', { offensePickSlot: 'RB' }))
    expect(rb).toMatchObject({ status: 'decoy', cost: 0 })
  })

  it('Lead Block: adds the TE\'s BLOCK rating (Bo Mattson +2)', () => {
    expect(evaluateCard(cyc('lead-block'), 'offense', ctx('RUN', 'COVER')).bonus).toBe(2)
    expect(evaluateCard(cyc('lead-block'), 'offense', { ...ctx('RUN', 'COVER'), offenseTeam: thunderHawks }).bonus).toBe(0)
  })

  it('Avalanche Blitz: +1; a defensive win by 4+ drains 1 offense Momentum', () => {
    const { setup, state } = start({ ballOn: 40, lineToGain: 50, momentum: [2, 1] })
    const { state: s, record } = play(setup, state, {
      offenseCall: 'RUN', defenseCall: 'BLITZ', defenseCardId: 'avalanche-blitz', margin: -5,
    })
    expect(record.defenseParts!.card).toBe(1)
    expect(s.momentum[0]).toBe(1)
    expect(record.momentumChanges.some((m) => m.reason === 'Avalanche Blitz' && m.amount === -1)).toBe(true)
  })

  it('Safety Over the Top: +1 vs DEEP and a draw-a-card reminder when the defense wins', () => {
    const { setup, state } = start({ possession: 1, momentum: [1, 1] })
    const { record } = play(setup, state, {
      offenseCall: 'DEEP', defenseCall: 'COVER', offensePickId: 'cyc-te', defensePickId: 'hawks-cb1',
      defenseCardId: 'cover-2',
    })
    expect(record.defenseParts!.card).toBe(1)
    expect(evaluateCard(cyc('safety-over-top'), 'defense', ctx('COVER', 'DEEP')).bonus).toBe(1)
    expect(evaluateCard(cyc('safety-over-top'), 'defense', ctx('COVER', 'SHORT')).bonus).toBe(0)
    // Hawks on offense vs Cyclones' card, defense wins
    const g = start({ momentum: [1, 1] })
    const r = play(g.setup, g.state, { offenseCall: 'DEEP', defenseCall: 'COVER', defenseCardId: 'safety-over-top', margin: -2 })
    expect(r.record.reminders[0]).toMatch(/draw a card/)
  })
})

describe('end of game', () => {
  it('drives alternate and the game ends after 4 drives each', () => {
    const { setup, state } = start()
    let s = state
    // Each drive: punt immediately
    for (let i = 0; i < 8; i++) s = resolvePunt(setup, { ...s, down: 4 }).state
    expect(s.drives.map((d) => d.team)).toEqual([0, 1, 0, 1, 0, 1, 0, 1])
    expect(s.phase).toBe('shootout') // 0-0 tie
  })

  it('early end: the team about to start the final drive is already ahead', () => {
    const { setup, state } = start()
    let s = state
    for (let i = 0; i < 6; i++) s = resolvePunt(setup, { ...s, down: 4 }).state
    // Drive 7: Hawks kick a field goal, so Cyclones would start the final drive behind: game continues
    const fg = resolveFieldGoal(setup, { ...s, ballOn: 80, down: 4 }, 6).state
    expect(fg.phase).toBe('regular')
    expect(fg.possession).toBe(1)
    // Instead: Cyclones lead 7-0 before the final drive -> game ends without it
    const ahead = resolvePunt(setup, { ...s, score: [0, 7], down: 4 }).state
    expect(ahead.phase).toBe('over')
    expect(ahead.winner).toBe(1)
    expect(ahead.endReason).toBe('early')
  })

  it('the game ends after the final drive and the higher score wins', () => {
    const { setup, state } = start()
    let s = state
    for (let i = 0; i < 7; i++) s = resolvePunt(setup, { ...s, down: 4 }).state
    s = resolveFieldGoal(setup, { ...s, ballOn: 80, down: 4 }, 6).state
    expect(s.phase).toBe('over')
    expect(s.winner).toBe(1)
    expect(s.endReason).toBe('drives')
  })

  it('shootout: each team runs one play from the 10; repeat until one scores and the other doesn\'t', () => {
    const { setup, state } = start()
    let s = state
    for (let i = 0; i < 8; i++) s = resolvePunt(setup, { ...s, down: 4 }).state
    expect(s.phase).toBe('shootout')
    expect(s.possession).toBe(0) // Hawks started the game, they go first
    expect(s.ballOn).toBe(90)
    // Round 1: both score (DEEP +20)
    s = play(setup, s, { offenseCall: 'DEEP', defenseCall: 'RUN STOP', margin: 1 }).state
    expect(s.possession).toBe(1)
    s = play(setup, s, { offenseCall: 'RUN', defenseCall: 'COVER', margin: 6, offensePickId: 'cyc-rb', defensePickId: 'hawks-cb1' }).state
    expect(s.phase).toBe('shootout')
    expect(s.score).toEqual([0, 0]) // the shootout doesn't add points
    // Round 2: Hawks stopped (RUN +5 < 10), Cyclones score
    s = play(setup, s, { margin: 0 }).state
    expect(s.shootout!.made[0]).toEqual([true, false])
    s = play(setup, s, { offenseCall: 'RUN', defenseCall: 'COVER', margin: 6, offensePickId: 'cyc-rb', defensePickId: 'hawks-cb1' }).state
    expect(s.phase).toBe('over')
    expect(s.winner).toBe(1)
    expect(s.endReason).toBe('shootout')
  })

  it('no plays after the game is over', () => {
    const { setup, state } = start({ phase: 'over' })
    expect(() => play(setup, state, {})).toThrow()
  })
})

describe('replay and undo', () => {
  it('replaying the action list gives the same state; dropping the last action undoes it', () => {
    const setup = makeSetup()
    const s0 = initialState(setup)
    const input: PlayInput = {
      offenseCall: 'SHORT', defenseCall: 'RUN STOP', offenseCardId: null, defenseCardId: null,
      offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb', offenseDie: 5, defenseDie: 2,
    }
    const s1 = applyAction(setup, s0, { type: 'play', input })
    const s2 = applyAction(setup, s1, { type: 'play', input })
    const actions = [{ type: 'play' as const, input }, { type: 'play' as const, input }]
    expect(replay(setup, actions)).toEqual(s2)
    expect(replay(setup, actions.slice(0, 1))).toEqual(s1)
  })
})

describe('wording', () => {
  it('a play that ends the game does not say who gets the ball next', () => {
    const { setup, state } = start()
    let s = state
    for (let i = 0; i < 7; i++) s = resolvePunt(setup, { ...s, down: 4 }).state
    const { record } = resolvePunt(setup, { ...s, down: 4 })
    expect(record.detail).toBe('')
  })
})
