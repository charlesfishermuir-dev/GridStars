import { afterEach, describe, expect, it } from 'vitest'
import { cyclones, rookie, settings as defaultSettings, thunderHawks } from '../rules/rookie-v0.3.1'
import { replay } from './game'
import { leaders, seasonCsv, seasonGames, seasonStats } from './season'
import type { Action, GameSetup, PlayInput, SavedGame } from './types'
import { loadSeasons, saveHistory, setInSeason, startNewSeason } from '../store'

const input = (p: Partial<PlayInput>): PlayInput => ({
  offenseCall: 'RUN', defenseCall: 'RUN STOP', offenseCardId: null, defenseCardId: null,
  offensePickId: '', defensePickId: '', offenseDie: 1, defenseDie: 1, ...p,
})

/**
 * Hand-checked game, one drive each (+3 matchup bonus). Hawks receive.
 * 1. Hawks SHORT + Quick Slant to Tre vs BLITZ (Rook): 10 vs 5, dice 3–2 → margin +6 → SHORT +18. Ball on Hawks 43.
 * 2. Hawks RUN Milo vs RUN STOP (Rook): 2 vs 5, dice 1–6 → margin −8 → FUMBLE. Cyclones ball on Hawks 43 (their 57).
 * 3. Cyclones DEEP to Bo vs RUN STOP (Kenji): 5 vs 4, dice 4–3 → margin +2 → DEEP +20. Ball on Hawks 23.
 * 4. Same, dice 5–2 → margin +4 → DEEP +30 → TOUCHDOWN (23 yards). Cyclones 7–0. Game over.
 */
function handGame(id = 'hand-1'): SavedGame {
  const setup: GameSetup = {
    id, createdAt: '2026-12-22T18:00:00', rulesVersion: rookie.version, mode: 'Rookie',
    settings: { ...defaultSettings, drivesPerTeam: 1 },
    teams: [structuredClone(thunderHawks), structuredClone(cyclones)], coaches: ['Kids', 'Dad'],
    testerGroup: 'Kid + parent (7–9)', iCoached: true, firstGame: false, coinWinner: 0, coinChoice: 'receive',
  }
  const actions: Action[] = [
    { type: 'play', input: input({ offenseCall: 'SHORT', defenseCall: 'BLITZ', offenseCardId: 'quick-slant', offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb', offenseDie: 3, defenseDie: 2 }) },
    { type: 'play', input: input({ offensePickId: 'hawks-rb', defensePickId: 'cyc-lb', offenseDie: 1, defenseDie: 6 }) },
    { type: 'play', input: input({ offenseCall: 'DEEP', offensePickId: 'cyc-te', defensePickId: 'hawks-lb', offenseDie: 4, defenseDie: 3 }) },
    { type: 'play', input: input({ offenseCall: 'DEEP', offensePickId: 'cyc-te', defensePickId: 'hawks-lb', offenseDie: 5, defenseDie: 2, defenseDeadHand: true }) },
  ]
  return {
    setup, actions, timer: { startedAt: 0, pausedAt: null, pausedMs: 0, endedAt: 600000 },
    info: { venue: 'Home', teachMin: '', kidAgain: 'n/a', parentAgain: 'n/a', emails: '', notes: '' }, finished: true,
  }
}

describe('season stats: hand-checked game', () => {
  it('the game itself plays out as worked by hand', () => {
    const g = handGame()
    const s = replay(g.setup, g.actions)
    expect(s.phase).toBe('over')
    expect(s.score).toEqual([0, 7])
    expect(s.log.map((r) => [r.result, r.yards, r.touchdown])).toEqual([
      ['gain', 18, false], ['fumble', 0, false], ['gain', 20, false], ['gain', 23, true],
    ])
  })

  it('standings and team stats', () => {
    const st = seasonStats([handGame()])
    const [cyc, hawks] = st.teams
    expect(cyc).toMatchObject({ name: 'Cyclones', w: 1, l: 0, pf: 7, pa: 0 })
    expect(hawks).toMatchObject({ name: 'Thunder Hawks', w: 0, l: 1, pf: 0, pa: 7 })
    expect(hawks).toMatchObject({
      plays: 2, yards: 18, ypp: 9, tds: 0, fgMade: 0, bigPlays: 0, punts: 0, turnovers: 1, takeaways: 0,
      sacks: 0, fourthDownStops: 0, stops: 0, cardsPlayed: 1, cardsWorked: 1, deadHands: 1,
      offenseMix: { RUN: 1, SHORT: 1, DEEP: 0 }, defenseMix: { 'RUN STOP': 2, BLITZ: 0, COVER: 0 },
    })
    expect(cyc).toMatchObject({
      plays: 2, yards: 43, ypp: 21.5, tds: 1, turnovers: 0, takeaways: 1, stops: 1, cardsPlayed: 0, deadHands: 0,
      offenseMix: { RUN: 0, SHORT: 0, DEEP: 2 }, defenseMix: { 'RUN STOP': 1, BLITZ: 1, COVER: 0 },
    })
  })

  it('player leaders', () => {
    const ps = seasonStats([handGame()]).players
    const p = (name: string) => ps.find((x) => x.name === name)!
    expect(p('Everest Muir')).toMatchObject({ comp: 1, att: 1, passYds: 18, passTd: 0, int: 0, sacked: 0 })
    expect(p('Mateo Reyes')).toMatchObject({ comp: 2, att: 2, passYds: 43, passTd: 1 })
    expect(p('Tre Kestrel')).toMatchObject({ catches: 1, recYds: 18, recTd: 0 })
    expect(p('Bo Mattson')).toMatchObject({ catches: 2, recYds: 43, recTd: 1 })
    expect(p('Milo Grant')).toMatchObject({ carries: 1, rushYds: 0, rushTd: 0 })
    expect(leaders(ps, 'receiving').map((x) => x.name)).toEqual(['Bo Mattson', 'Tre Kestrel'])
    // Milo's fumble: a forced fumble for the defense's playmaker (Rook)
    expect(leaders(ps, 'defense').map((x) => [x.name, x.sacks, x.ints, x.ff])).toEqual([['Rook Halvorsen', 0, 0, 1]])
  })

  it('awards (MVP tie is shared)', () => {
    const a = Object.fromEntries(seasonStats([handGame()]).awards.map((x) => [x.title, x.winner]))
    expect(a['🏆 MVP']).toBe('Bo Mattson (Cyclones) & Mateo Reyes (Cyclones)') // both 43 yards + 20 for the TD
    expect(a['🎯 Top Receiver']).toBe('Bo Mattson (Cyclones)')
    expect(a['🐴 Workhorse']).toBe('Milo Grant (Hawks)')
    expect(a['💥 Big-Play Threat']).toBe('—') // nobody has 5 catches
    expect(a['🛡 Defense of the Year']).toBe('Cyclones') // 1 turnover forced
  })

  it('two games add up', () => {
    const st = seasonStats([handGame('a'), handGame('b')])
    expect(st.games).toBe(2)
    expect(st.teams[0]).toMatchObject({ name: 'Cyclones', w: 2, pf: 14, yards: 86, ypp: 21.5 })
  })

  it('sacks are split half to the anchor, half to the playmaker', () => {
    const g = handGame()
    // Hawks DEEP vs BLITZ: Everest +2, Tre 0 vs Nova +3, Rook +2, +3 matchup. Dice 2–1 → margin −4 → sack −7.
    g.actions = [{ type: 'play', input: input({ offenseCall: 'DEEP', defenseCall: 'BLITZ', offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb', offenseDie: 2, defenseDie: 1 }) }]
    const ps = seasonStats([g]).players
    expect(ps.find((x) => x.name === 'Nova Sterling')!.sacks).toBe(0.5)
    expect(ps.find((x) => x.name === 'Rook Halvorsen')!.sacks).toBe(0.5)
    expect(ps.find((x) => x.name === 'Everest Muir')).toMatchObject({ sacked: 1, att: 0 })
    expect(seasonStats([g]).teams.find((t) => t.id === 'hawks')!.yards).toBe(-7)
  })

  it('CSV has every section', () => {
    const csv = seasonCsv('Season 1', seasonStats([handGame()]))
    for (const h of ['STANDINGS', 'TEAM STATS', 'PASSING', 'RECEIVING', 'RUSHING', 'DEFENSE', 'AWARDS']) expect(csv).toContain(h)
    expect(csv).toContain('Cyclones,1,0,0,7,0')
  })
})

describe('season bookkeeping', () => {
  const mem = new Map<string, string>()
  globalThis.localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0,
  } as Storage
  afterEach(() => mem.clear())

  it('Season 1 starts with the finished games already in History; games can be added and removed', () => {
    saveHistory([handGame('a'), { ...handGame('b'), finished: false }])
    const s = loadSeasons()
    expect(s.current.gameIds).toEqual(['a'])
    expect(setInSeason('c', true).current.gameIds).toEqual(['a', 'c'])
    expect(setInSeason('a', false).current.gameIds).toEqual(['c'])
  })

  it('only finished games still in History count', () => {
    const history = [handGame('a'), { ...handGame('b'), finished: false }]
    expect(seasonGames({ id: 's', name: 'S', startedAt: '', gameIds: ['a', 'b', 'gone'] }, history).map((g) => g.setup.id)).toEqual(['a'])
  })

  it('a new season archives the old one', () => {
    saveHistory([handGame('a')])
    loadSeasons()
    const s = startNewSeason()
    expect(s.current).toMatchObject({ name: 'Season 2', gameIds: [] })
    expect(s.past[0]).toMatchObject({ name: 'Season 1', gameIds: ['a'] })
    expect(s.past[0].endedAt).toBeTruthy()
  })
})
