import { afterEach, describe, expect, it } from 'vitest'
import { cyclones, ironclads, nightOwls, rookie, settings as defaultSettings, thunderHawks } from '../rules/rookie-v0.3.1'
import type { Team } from '../rules/types'
import { applyAction, initialState, playTotals, resolvePlay } from './game'
import { anchorFor, pickerList } from './lineup'
import { simulateGame, labSetup } from './lab'
import { exportRow, officialName } from './playtest'
import { chances, diceGrid } from './preroll'
import { seasonStats } from './season'
import { playerStats, teamStats } from './stats'
import type { GameSetup, PlayInput, SavedGame, Side } from './types'
import { deckSize } from './carddb'
import { loadTeams, saveTeams } from '../store'

const setupFor = (a: Team, b: Team, coinWinner: Side = 0): GameSetup => ({
  id: 'iron-test', createdAt: '2026-12-22T00:00:00Z', rulesVersion: rookie.version, mode: 'Rookie',
  settings: { ...defaultSettings }, teams: [structuredClone(a), structuredClone(b)], coaches: ['Kids', 'Dad'],
  testerGroup: 'Kid + parent (7–9)', iCoached: true, firstGame: false, coinWinner, coinChoice: 'receive',
})

/** Anchor + best legal pick for a call: the team's "total" for that call before dice and cards. */
const callTotal = (t: Team, call: Parameters<typeof anchorFor>[1]) =>
  (anchorFor(t, call)?.ratings[call] ?? 0) + (pickerList(t, call)[0]?.rating ?? 0)

const withRatings = (t: Team, id: string, ratings: Team['players'][0]['ratings']): Team => ({
  ...structuredClone(t), players: t.players.map((p) => (p.id === id ? { ...structuredClone(p), ratings } : structuredClone(p))),
})
const OLD_KENJI = { 'RUN STOP': 2, COVER: 1 }
const OLD_MATEO = { SHORT: 1, DEEP: 1, RUN: 2, READ: 3 }

describe('balance changes (Dec 22 2026)', () => {
  it('Kenji Vale BLITZ +1, Mateo Reyes DEEP +2', () => {
    expect(thunderHawks.players.find((p) => p.name === 'Kenji Vale')!.ratings).toEqual({ 'RUN STOP': 2, BLITZ: 1, COVER: 1 })
    expect(cyclones.players.find((p) => p.name === 'Mateo Reyes')!.ratings).toEqual({ SHORT: 1, DEEP: 2, RUN: 2, READ: 3 })
  })

  it('Hawks BLITZ = Bram +1 + Kenji +1 = +2; Cyclones DEEP = Mateo +2 + Bo +1 = +3', () => {
    expect(anchorFor(thunderHawks, 'BLITZ')!.name).toBe('Bram Osei')
    expect(pickerList(thunderHawks, 'BLITZ')[0].player.name).toBe('Kenji Vale')
    expect(callTotal(thunderHawks, 'BLITZ')).toBe(2)
    expect(anchorFor(cyclones, 'DEEP')!.name).toBe('Mateo Reyes')
    expect(pickerList(cyclones, 'DEEP')[0].player.name).toBe('Bo Mattson')
    expect(callTotal(cyclones, 'DEEP')).toBe(3)
  })

  it('an old saved game keeps the ratings it was played with', () => {
    // A game saved before the change carries its own rosters in setup.teams.
    const setup = setupFor(withRatings(cyclones, 'cyc-qb', OLD_MATEO), withRatings(thunderHawks, 'hawks-lb', OLD_KENJI))
    const state = initialState(setup) // Cyclones (team 0) have the ball
    const input: PlayInput = {
      offenseCall: 'DEEP', defenseCall: 'BLITZ', offenseCardId: null, defenseCardId: null,
      offensePickId: 'cyc-te', defensePickId: 'hawks-lb', offenseDie: 3, defenseDie: 3,
    }
    const t = playTotals(setup, state, input)
    expect(t.op.anchor).toMatchObject({ name: 'Mateo Reyes', rating: 1 })
    expect(t.dp.pick).toMatchObject({ name: 'Kenji Vale', rating: 0 })
    // the same play in a new game uses the new numbers
    const fresh = setupFor(cyclones, thunderHawks)
    const t2 = playTotals(fresh, initialState(fresh), input)
    expect(t2.op.anchor.rating).toBe(2)
    expect(t2.dp.pick.rating).toBe(1)
  })

  describe('saved team edits', () => {
    const mem = new Map<string, string>()
    globalThis.localStorage = {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0,
    } as Storage
    afterEach(() => mem.clear())

    it('new games get the new ratings even if teams were saved from Settings before the change', () => {
      saveTeams([{ ...withRatings(thunderHawks, 'hawks-lb', OLD_KENJI), name: 'Big Hawks' }, withRatings(cyclones, 'cyc-qb', OLD_MATEO)])
      const teams = loadTeams()
      expect(teams.find((t) => t.id === 'hawks')!.players.find((p) => p.id === 'hawks-lb')!.ratings.BLITZ).toBe(1)
      expect(teams.find((t) => t.id === 'hawks')!.name).toBe('Big Hawks') // other edits kept
      expect(teams.find((t) => t.id === 'cyclones')!.players.find((p) => p.id === 'cyc-qb')!.ratings.DEEP).toBe(2)
      expect(teams.map((t) => t.id)).toContain('ironclads')
    })

    it("a coach's own edit to that Player is kept", () => {
      saveTeams([withRatings(thunderHawks, 'hawks-lb', { 'RUN STOP': 3 })])
      expect(loadTeams()[0].players.find((p) => p.id === 'hawks-lb')!.ratings).toEqual({ 'RUN STOP': 3 })
    })
  })
})

describe('Ironclads', () => {
  it('roster: 11 starters, 3 bench, color, exact name', () => {
    expect(ironclads.name).toBe('Ironclads')
    expect(officialName(ironclads)).toBe('Ironclads')
    expect(ironclads.color).toBe('#B4530F')
    expect(ironclads.players.filter((p) => !p.bench)).toHaveLength(11)
    expect(ironclads.players.filter((p) => p.bench).map((p) => p.name)).toEqual(['Ty Abara', 'Leo Pratt', 'Mack Ferris'])
    expect(ironclads.players.find((p) => p.name === 'Dakota Rhee')!.ratings).toEqual({ 'RUN STOP': 1, BLITZ: 2 })
  })

  it('RUN STOP = Bruno +2 + Dakota or Quinn +1 = +3; BLITZ = Bruno +3 + Dakota +2 = +5', () => {
    expect(anchorFor(ironclads, 'RUN STOP')!.name).toBe('Bruno Vance')
    expect(pickerList(ironclads, 'RUN STOP').filter((e) => e.rating === 1).map((e) => e.player.name).sort()).toEqual(['Dakota Rhee', 'Quinn Mercer'])
    expect(callTotal(ironclads, 'RUN STOP')).toBe(3)
    expect(pickerList(ironclads, 'BLITZ')[0].player.name).toBe('Dakota Rhee')
    expect(callTotal(ironclads, 'BLITZ')).toBe(5)
  })

  it('playmakers: legal starters only (no bench, no anchor)', () => {
    for (const call of ['RUN', 'SHORT', 'DEEP', 'RUN STOP', 'BLITZ', 'COVER'] as const) {
      const names = pickerList(ironclads, call).map((e) => e.player)
      expect(names.every((p) => !p.bench)).toBe(true)
      expect(names.some((p) => p.id === anchorFor(ironclads, call)?.id)).toBe(false)
    }
  })

  it('deck sizes: 20 each (Refill and Earn, Dec 23 2026)', () => {
    expect([thunderHawks, cyclones, nightOwls, ironclads].map(deckSize)).toEqual([20, 20, 20, 20])
    const two = ['inside-zone', 'quick-slant', 'check-down', 'gap-control', 'cover-2', 'zone-blitz', 'strip-sack']
    for (const c of ironclads.cards) expect(c.copies).toBe(two.includes(c.id) ? 2 : 1)
    expect(ironclads.cards.map((c) => c.name)).toEqual([
      'Inside Zone', 'Lead Block', 'Counter', 'Quick Slant', 'Check-Down', 'Play Action',
      'Gap Control', 'QB Spy', 'Cover 2', 'Press Man', 'Zone Blitz', 'Stunt', 'Strip Sack',
    ])
  })

  it('every pair of the four teams can play a full game (both ways round)', () => {
    const teams = [thunderHawks, cyclones, nightOwls, ironclads]
    for (const a of teams) for (const b of teams) {
      if (a === b) continue
      const s = simulateGame(labSetup({ teams: [a, b], settings: { ...defaultSettings }, games: 1, seed: 7 }, 0))
      expect(s.phase, `${a.name} vs ${b.name}`).toBe('over')
    }
  })
})

describe('Strip Sack', () => {
  // Hawks (team 0) have the ball at their 25; Ironclads defend with BLITZ.
  const setup = setupFor(thunderHawks, ironclads)
  const base = { ...initialState(setup), momentum: [1, 1] as [number, number] }
  const play = (od: number, dd: number, strip: boolean): PlayInput => ({
    offenseCall: 'DEEP', defenseCall: 'BLITZ', offenseCardId: null, defenseCardId: strip ? 'strip-sack' : null,
    offensePickId: 'hawks-wr1', defensePickId: 'iron-lb', offenseDie: od, defenseDie: dd,
  })
  const pairs = [1, 2, 3, 4, 5, 6].flatMap((od) => [1, 2, 3, 4, 5, 6].map((dd) => [od, dd] as const))
  const sackRoll = pairs.find(([od, dd]) => resolvePlay(setup, base, play(od, dd, false)).record.result === 'sack')!
  const noSackRoll = pairs.find(([od, dd]) => {
    const r = resolvePlay(setup, base, play(od, dd, false)).record
    return r.result !== 'sack' && !r.turnover && !r.doubles
  })!

  it('on a sack: Ironclads ball where the 7-yard sack ended, +2 turnover Momentum', () => {
    expect(sackRoll).toBeDefined()
    const { state, record } = resolvePlay(setup, base, play(...sackRoll, true))
    expect(record.result).toBe('sack')
    expect(record.stripSack).toBe(true)
    expect(record.turnover).toBe(true)
    expect(record.yards).toBe(-7)
    expect(record.headline).toMatch(/STRIP SACK/)
    expect(state.possession).toBe(1)
    expect(state.ballOn).toBe(100 - (25 - 7)) // Hawks 18 = Ironclads' 82
    expect(state.down).toBe(1)
    const mine = record.momentumChanges.filter((m) => m.team === 1).map((m) => [m.reason, m.amount])
    expect(mine).toContainEqual(['Paid for Strip Sack', -1])
    expect(mine).toContainEqual(['Sack', 1])
    expect(mine).toContainEqual(['Forced turnover', 2])
    expect(state.drives.at(-2)!.result).toBe('Turnover')
  })

  it('stats credit both the sack and a forced fumble', () => {
    const state = applyAction(setup, base, { type: 'play', input: play(...sackRoll, true) })
    const dakota = playerStats(setup, state).find((l) => l.id === 'iron-lb')!
    expect(dakota).toMatchObject({ sacks: 1, fumblesForced: 1 })
    expect(teamStats(state)[0].turnovers).toBe(1)
    const game: SavedGame = {
      setup, actions: [{ type: 'play', input: play(...sackRoll, true) }],
      timer: { startedAt: 0, pausedAt: null, pausedMs: 0, endedAt: 1 }, finished: true,
      info: { venue: 'Home', teachMin: '', kidAgain: 'n/a', parentAgain: 'n/a', emails: '', notes: '' },
    }
    const ss = seasonStats([game])
    const iron = ss.teams.find((t) => t.name === 'Ironclads')!
    expect(iron).toMatchObject({ sacks: 1, takeaways: 1 })
    expect(ss.players.find((p) => p.name === 'Dakota Rhee')).toMatchObject({ sacks: 0.5, ff: 1 })
    expect(exportRow(game, state).join(',')).toContain('Ironclads')
  })

  it('not a sack: no effect, but the Momentum is still paid', () => {
    expect(noSackRoll).toBeDefined()
    const without = resolvePlay(setup, base, play(...noSackRoll, false))
    const withCard = resolvePlay(setup, base, play(...noSackRoll, true))
    expect(withCard.record.stripSack).toBeUndefined()
    expect(withCard.record.defenseCard).toMatchObject({ name: 'Strip Sack', status: 'worked', cost: 1, bonus: 0 })
    expect(withCard.state.possession).toBe(without.state.possession)
    expect(withCard.state.ballOn).toBe(without.state.ballOn)
    expect(withCard.state.momentum[1]).toBe(without.state.momentum[1] - 1)
  })

  it('dice grid: sack cells say "Strip! Ball" in red', () => {
    const grid = diceGrid(setup, base, play(1, 1, true))
    const cell = grid[sackRoll[1] - 1][sackRoll[0] - 1]
    expect(cell).toMatchObject({ label: 'Strip! Ball', tone: 'bad' })
    expect(grid.flat().some((c) => c.label.startsWith('Sack'))).toBe(false)
    expect(chances(grid).text).toMatch(/strip sack/)
  })
})

describe('Hawks lineup: Maddox starts, Rio to the bench (Dec 22 2026)', () => {
  const oldLineup = (): Team => {
    const t = structuredClone(thunderHawks)
    t.players.find((p) => p.id === 'hawks-wr2')!.bench = false
    t.players.find((p) => p.id === 'hawks-bwr1')!.bench = true
    return t
  }

  it('new game: Hawks DEEP = Everest +2 + Maddox +3 = +5', () => {
    expect(callTotal(thunderHawks, 'DEEP')).toBe(5)
    const setup = setupFor(thunderHawks, cyclones)
    const t = playTotals(setup, initialState(setup), {
      offenseCall: 'DEEP', defenseCall: 'COVER', offenseCardId: null, defenseCardId: null,
      offensePickId: 'hawks-bwr1', defensePickId: 'cyc-cb1', offenseDie: 1, defenseDie: 1,
    })
    expect(t.op.anchor).toMatchObject({ name: 'Everest Muir', rating: 2 })
    expect(t.op.pick).toMatchObject({ name: 'Maddox Muir', rating: 3 })
    expect(t.op.total - 1).toBe(5)
  })

  it("Rio isn't a Rookie playmaker for any call, and can't be picked in a new game", () => {
    for (const call of ['RUN', 'SHORT', 'DEEP'] as const) {
      expect(pickerList(thunderHawks, call).map((e) => e.player.name)).not.toContain('Rio Banks')
    }
    const setup = setupFor(thunderHawks, cyclones)
    expect(() => resolvePlay(setup, initialState(setup), {
      offenseCall: 'SHORT', defenseCall: 'COVER', offenseCardId: null, defenseCardId: null,
      offensePickId: 'hawks-wr2', defensePickId: 'cyc-cb1', offenseDie: 3, defenseDie: 3,
    })).toThrow()
  })

  it('an old saved game still has Rio as a starter (and replays, with his stats)', () => {
    const setup = setupFor(oldLineup(), cyclones)
    expect(setup.teams[0].players.find((p) => p.name === 'Rio Banks')!.bench).toBe(false)
    expect(pickerList(setup.teams[0], 'SHORT').map((e) => e.player.name)).toContain('Rio Banks')
    expect(pickerList(setup.teams[0], 'DEEP').map((e) => e.player.name)).not.toContain('Maddox Muir')
    const game: SavedGame = {
      setup, finished: true,
      actions: [{ type: 'play', input: {
        offenseCall: 'SHORT', defenseCall: 'RUN STOP', offenseCardId: null, defenseCardId: null,
        offensePickId: 'hawks-wr2', defensePickId: 'cyc-lb', offenseDie: 4, defenseDie: 2,
      } }],
      timer: { startedAt: 0, pausedAt: null, pausedMs: 0, endedAt: 1 },
      info: { venue: 'Home', teachMin: '', kidAgain: 'n/a', parentAgain: 'n/a', emails: '', notes: '' },
    }
    const rio = seasonStats([game]).players.find((p) => p.name === 'Rio Banks')!
    expect(rio.catches).toBe(1)
  })

  it('teams saved from Settings get the swap, unless the coach set the lineup differently', () => {
    const mem = new Map<string, string>()
    globalThis.localStorage = {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0,
    } as Storage
    saveTeams([oldLineup()])
    const h = loadTeams().find((t) => t.id === 'hawks')!
    expect(h.players.find((p) => p.name === 'Maddox Muir')!.bench).toBe(false)
    expect(h.players.find((p) => p.name === 'Rio Banks')!.bench).toBe(true)
    // the coach had both starting: leave it alone
    const both = oldLineup()
    both.players.find((p) => p.id === 'hawks-bwr1')!.bench = false
    saveTeams([both])
    const h2 = loadTeams().find((t) => t.id === 'hawks')!
    expect(h2.players.find((p) => p.name === 'Rio Banks')!.bench).toBe(false)
    mem.clear()
  })
})

describe('Stars and clubs', () => {
  const CLUBS = ['Dragons', 'Bighorns', 'Gales', 'Glaciers']
  it('every Player on all four teams has 1–5 Stars and a club', () => {
    expect(rookie.teams).toHaveLength(4)
    for (const t of rookie.teams) for (const p of t.players) {
      expect(p.stars, `${t.name}: ${p.name}`).toBeGreaterThanOrEqual(1)
      expect(p.stars, `${t.name}: ${p.name}`).toBeLessThanOrEqual(5)
      expect(CLUBS, `${t.name}: ${p.name}`).toContain(p.club)
    }
  })

  it('matches the printed cards (spot checks)', () => {
    const find = (n: string) => rookie.teams.flatMap((t) => t.players).find((p) => p.name === n)!
    expect([find('Abby Schiller').stars, find('Abby Schiller').club]).toEqual([4, 'Gales'])
    expect([find('Bruno Vance').stars, find('Bruno Vance').club]).toEqual([4, 'Dragons'])
    expect([find('Sully Boone').stars, find('Sully Boone').club, find('Sully Boone').bench]).toEqual([2, 'Bighorns', true])
    expect([find('Mack Ferris').stars, find('Mack Ferris').club, find('Mack Ferris').bench]).toEqual([2, 'Bighorns', true])
  })

  it('teams saved from Settings with blank Stars get them filled in, without touching edits', () => {
    const mem = new Map<string, string>()
    globalThis.localStorage = {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0,
    } as Storage
    const blank = structuredClone(nightOwls)
    for (const p of blank.players) { p.stars = 0; p.club = '' }
    blank.players[0].stars = 5 // a coach's own edit
    saveTeams([blank])
    const owls = loadTeams().find((t) => t.id === 'owls')!
    expect(owls.players[0]).toMatchObject({ name: 'Cal Whitaker', stars: 5, club: '' })
    expect(owls.players.find((p) => p.name === 'Abby Schiller')).toMatchObject({ stars: 4, club: 'Gales' })
    mem.clear()
  })
})

describe('Ironclads SHORT boost (Lab version A, Dec 22 2026)', () => {
  it('Jalen Frost SHORT +3: Ironclads SHORT = Cole +1 + Jalen +3 = +4; nothing else changes', () => {
    expect(ironclads.players.find((p) => p.name === 'Jalen Frost')!.ratings).toEqual({ SHORT: 3, DEEP: 2, YAC: 1 })
    expect(ironclads.players.find((p) => p.name === 'Cole Brannigan')!.ratings).toEqual({ SHORT: 1, DEEP: 1, RUN: 1 })
    expect(pickerList(ironclads, 'SHORT')[0].player.name).toBe('Jalen Frost')
    expect(callTotal(ironclads, 'SHORT')).toBe(4)
    expect(callTotal(ironclads, 'DEEP')).toBe(3)
  })

  it('an old saved game keeps Jalen at SHORT +2', () => {
    const old = withRatings(ironclads, 'iron-wr', { SHORT: 2, DEEP: 2, YAC: 1 })
    const setup = setupFor(old, thunderHawks)
    const t = playTotals(setup, initialState(setup), {
      offenseCall: 'SHORT', defenseCall: 'COVER', offenseCardId: null, defenseCardId: null,
      offensePickId: 'iron-wr', defensePickId: 'hawks-cb1', offenseDie: 1, defenseDie: 1,
    })
    expect(t.op.pick).toMatchObject({ name: 'Jalen Frost', rating: 2 })
  })
})

describe('Cyclones SHORT boost (Dec 22 2026)', () => {
  it('Eli Strand SHORT +3: Cyclones SHORT = Mateo +1 + Eli +3 = +4; nothing else changes', () => {
    expect(cyclones.players.find((p) => p.name === 'Eli Strand')!.ratings).toEqual({ SHORT: 3, CONTEST: 1 })
    expect(pickerList(cyclones, 'SHORT')[0].player.name).toBe('Eli Strand')
    expect(callTotal(cyclones, 'SHORT')).toBe(4)
    expect(callTotal(cyclones, 'RUN')).toBe(5)
    expect(callTotal(cyclones, 'DEEP')).toBe(3)
    expect(callTotal(cyclones, 'RUN STOP')).toBe(2)
  })

  it('an old saved game keeps Eli at SHORT +2', () => {
    const old = withRatings(cyclones, 'cyc-wr', { SHORT: 2, CONTEST: 1 })
    const setup = setupFor(old, ironclads)
    const t = playTotals(setup, initialState(setup), {
      offenseCall: 'SHORT', defenseCall: 'COVER', offenseCardId: null, defenseCardId: null,
      offensePickId: 'cyc-wr', defensePickId: 'iron-cb1', offenseDie: 1, defenseDie: 1,
    })
    expect(t.op.pick).toMatchObject({ name: 'Eli Strand', rating: 2 })
    const fresh = setupFor(cyclones, ironclads)
    expect(playTotals(fresh, initialState(fresh), {
      offenseCall: 'SHORT', defenseCall: 'COVER', offenseCardId: null, defenseCardId: null,
      offensePickId: 'cyc-wr', defensePickId: 'iron-cb1', offenseDie: 1, defenseDie: 1,
    }).op.pick.rating).toBe(3)
  })

  it('teams saved from Settings get +3 unless the coach changed Eli', () => {
    const mem = new Map<string, string>()
    globalThis.localStorage = {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0,
    } as Storage
    saveTeams([withRatings(cyclones, 'cyc-wr', { SHORT: 2, CONTEST: 1 })])
    expect(loadTeams().find((t) => t.id === 'cyclones')!.players.find((p) => p.id === 'cyc-wr')!.ratings.SHORT).toBe(3)
    saveTeams([withRatings(cyclones, 'cyc-wr', { SHORT: 1, CONTEST: 1 })])
    expect(loadTeams().find((t) => t.id === 'cyclones')!.players.find((p) => p.id === 'cyc-wr')!.ratings.SHORT).toBe(1)
    mem.clear()
  })
})
