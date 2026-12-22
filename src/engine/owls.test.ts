import { afterEach, describe, expect, it } from 'vitest'
import { cyclones, nightOwls, rookie, settings as defaultSettings, thunderHawks } from '../rules/rookie-v0.3.1'
import type { DefenseCall, OffenseCall, Settings, Team } from '../rules/types'
import { applyAction, evaluateCard, initialState, resolvePlay } from './game'
import { pickerList } from './lineup'
import { exportRow } from './playtest'
import { playerStats, teamStats } from './stats'
import type { Action, GameSetup, GameState, PlayInput, SavedGame, Side } from './types'
import { loadTeams, saveTeams } from '../store'

function setupFor(a: Team, b: Team, over: Partial<Settings> = {}, coinWinner: Side = 0): GameSetup {
  return {
    id: 'owls-test', createdAt: '2026-12-22T18:00:00', rulesVersion: rookie.version, mode: 'Rookie',
    settings: { ...defaultSettings, ...over },
    teams: [structuredClone(a), structuredClone(b)], coaches: ['Kids', 'Dad'], testerGroup: 'Kid + parent (7–9)',
    iCoached: true, firstGame: false, coinWinner, coinChoice: 'receive',
  }
}

const input = (p: Partial<PlayInput>): PlayInput => ({
  offenseCall: 'RUN', defenseCall: 'RUN STOP', offenseCardId: null, defenseCardId: null,
  offensePickId: '', defensePickId: '', offenseDie: 1, defenseDie: 1, ...p,
})

const firstEligible = (team: Team, call: OffenseCall | DefenseCall) => pickerList(team, call).find((x) => x.eligible)!.player.id

describe('Night Owls', () => {
  it('default matchup bonus is now +3', () => {
    expect(defaultSettings.matchupBonus).toBe(3)
  })

  it('roster: 11 starters, 3 on the bench, purple', () => {
    expect(nightOwls.players.filter((p) => !p.bench)).toHaveLength(11)
    expect(nightOwls.players.filter((p) => p.bench).map((p) => p.name)).toEqual(['Kit Navarro', 'Arlo Fenn', 'Sully Boone'])
    expect(nightOwls.color).toBe('#5B2A86')
    expect(nightOwls.cards.reduce((n, c) => n + c.copies, 0)).toBe(13)
    expect(rookie.teams.map((t) => t.name)).toEqual(['Thunder Hawks', 'Cyclones', 'Night Owls', 'Ironclads'])
  })

  it('Jump Ball to Abby: DEEP total = die + QB +2 + Abby +2 + CONTEST +3', () => {
    const setup = setupFor(nightOwls, thunderHawks)
    const state = initialState(setup) // Owls receive, 1 Momentum each
    const { state: s, record } = resolvePlay(setup, state, input({
      offenseCall: 'DEEP', defenseCall: 'COVER', offenseCardId: 'jump-ball',
      offensePickId: 'owls-te', defensePickId: 'hawks-cb1', offenseDie: 4, defenseDie: 2,
    }))
    expect(record.offenseParts).toMatchObject({
      die: 4, anchor: { name: 'Cal Whitaker', rating: 2 }, pick: { name: 'Abby Schiller', rating: 2 }, card: 3, matchup: 0, total: 11,
    })
    expect(record.offenseCard).toMatchObject({ name: 'Jump Ball', status: 'worked', cost: 1, bonus: 3 })
    expect(record.offenseCard!.note).toContain("Abby Schiller's CONTEST")
    // Hawks COVER: S Jude +2, CB Nia +2, die 2 = 6. Margin +5 → DEEP 30 yards.
    expect(record.defenseParts!.total).toBe(6)
    expect(record.margin).toBe(5)
    expect(record.yards).toBe(30)
    expect(s.ballOn).toBe(55)
    expect(s.spent[0]).toBe(1)
  })

  it("Jump Ball can't be played with a WR as the target: decoy, no Momentum paid", () => {
    const setup = setupFor(nightOwls, thunderHawks)
    const state = initialState(setup)
    const { state: s, record } = resolvePlay(setup, state, input({
      offenseCall: 'DEEP', defenseCall: 'COVER', offenseCardId: 'jump-ball',
      offensePickId: 'owls-wr', defensePickId: 'hawks-cb1', offenseDie: 4, defenseDie: 2,
    }))
    expect(record.offenseCard).toMatchObject({ name: 'Jump Ball', status: 'decoy', cost: 0, bonus: 0 })
    expect(`${record.offenseCard!.name}: ${record.offenseCard!.note}`).toBe('Jump Ball: your TE must be the target.')
    // Die 4 + Cal +2 + Jonah +2, no card bonus
    expect(record.offenseParts).toMatchObject({ pick: { name: 'Jonah Pike', rating: 2 }, card: 0, total: 8 })
    expect(s.spent[0]).toBe(0)
  })

  it('Jump Ball: only on DEEP, needs Momentum, uses the starting TE (bench TE or no TE = no)', () => {
    const ctx = { myCall: 'DEEP' as const, oppCall: 'COVER' as const, momentum: 1, offenseTeam: nightOwls, offensePickId: 'owls-te' }
    const jb = nightOwls.cards.find((c) => c.id === 'jump-ball')!
    expect(jb.text).toBe("Your TE must be the target. Add your TE's CONTEST number.")
    expect(evaluateCard(jb, 'offense', ctx).bonus).toBe(3)
    expect(evaluateCard(jb, 'offense', { ...ctx, offensePickId: undefined }).status).toBe('decoy')
    expect(evaluateCard(jb, 'offense', { ...ctx, myCall: 'SHORT' }).status).toBe('decoy')
    expect(evaluateCard(jb, 'offense', { ...ctx, momentum: 0 }).status).toBe('decoy')
    expect(evaluateCard(jb, 'offense', { ...ctx, offenseTeam: thunderHawks, offensePickId: 'hawks-wr1' }).status).toBe('decoy') // no TE
  })

  it('Owls cards: Screen Pass and Bracket Coverage are conditional; Zone Blitz is +1', () => {
    const card = (id: string) => nightOwls.cards.find((c) => c.id === id)!
    const base = { momentum: 1, offenseTeam: nightOwls }
    expect(evaluateCard(card('screen-pass'), 'offense', { ...base, myCall: 'SHORT', oppCall: 'BLITZ' }).bonus).toBe(2)
    expect(evaluateCard(card('screen-pass'), 'offense', { ...base, myCall: 'SHORT', oppCall: 'COVER' }).bonus).toBe(0)
    expect(evaluateCard(card('bracket-coverage'), 'defense', { ...base, myCall: 'COVER', oppCall: 'DEEP' }).bonus).toBe(2)
    expect(evaluateCard(card('bracket-coverage'), 'defense', { ...base, myCall: 'COVER', oppCall: 'SHORT' }).bonus).toBe(0)
    expect(evaluateCard(card('zone-blitz'), 'defense', { ...base, myCall: 'BLITZ', oppCall: 'RUN' }).bonus).toBe(1)
  })

  for (const bonus of [3, 5]) {
    it(`Stunt and Fire Zone take away the whole matchup bonus (+${bonus})`, () => {
      // Hawks SHORT vs Owls BLITZ + Stunt
      const setup = setupFor(nightOwls, thunderHawks, { matchupBonus: bonus })
      const state: GameState = { ...initialState(setup), possession: 1 }
      const hawksShort = input({ offenseCall: 'SHORT', defenseCall: 'BLITZ', offensePickId: 'hawks-wr1', defensePickId: 'owls-lb' })
      expect(resolvePlay(setup, state, hawksShort).record.offenseParts!.matchup).toBe(bonus)
      const stunt = resolvePlay(setup, state, { ...hawksShort, defenseCardId: 'stunt' }).record
      expect(stunt.matchupCancelled).toBe(true)
      expect(stunt.offenseParts!.matchup).toBe(0)

      // Owls SHORT vs Hawks BLITZ + Fire Zone
      const s2 = initialState(setup)
      const owlsShort = input({ offenseCall: 'SHORT', defenseCall: 'BLITZ', offensePickId: 'owls-te', defensePickId: 'hawks-lb' })
      expect(resolvePlay(setup, s2, owlsShort).record.offenseParts!.matchup).toBe(bonus)
      expect(resolvePlay(setup, s2, { ...owlsShort, defenseCardId: 'fire-zone' }).record.offenseParts!.matchup).toBe(0)
    })
  }

  it('any two teams can play each other, either way round', () => {
    const teams = [thunderHawks, cyclones, nightOwls]
    for (const a of teams) for (const b of teams) {
      if (a === b) continue
      const setup = setupFor(a, b)
      const st = initialState(setup)
      const { record } = resolvePlay(setup, st, input({
        offenseCall: 'SHORT', defenseCall: 'COVER',
        offensePickId: firstEligible(a, 'SHORT'), defensePickId: firstEligible(b, 'COVER'), offenseDie: 3, defenseDie: 2,
      }))
      expect(record.offense).toBe(0)
      expect(record.matchupWinner).toBe('defense')
    }
  })

  it('a full Night Owls vs Thunder Hawks game: scoreboard, stats and export', () => {
    const setup = setupFor(nightOwls, thunderHawks) // Owls receive
    let state = initialState(setup)
    const actions: Action[] = []
    for (let i = 0; i < 200 && state.phase !== 'over'; i++) {
      let a: Action
      if (state.down === 4 && state.phase === 'regular') a = { type: 'punt' }
      else if (state.possession === 0) {
        // Owls throw DEEP to Abby against RUN STOP; Jump Ball on the first play
        a = { type: 'play', input: input({
          offenseCall: 'DEEP', defenseCall: 'RUN STOP', offenseCardId: i === 0 ? 'jump-ball' : null,
          offensePickId: 'owls-te', defensePickId: 'hawks-lb', offenseDie: 6, defenseDie: 1,
        }) }
      } else {
        // Hawks run into a RUN STOP
        a = { type: 'play', input: input({
          offenseCall: 'RUN', defenseCall: 'RUN STOP', offensePickId: 'hawks-rb', defensePickId: 'owls-lb', offenseDie: 1, defenseDie: 6,
        }) }
      }
      actions.push(a)
      state = applyAction(setup, state, a)
    }
    expect(state.phase).toBe('over')
    expect(state.winner).toBe(0)
    expect(state.score[0]).toBeGreaterThan(state.score[1])

    const abby = playerStats(setup, state).find((l) => l.id === 'owls-te')!
    const cal = playerStats(setup, state).find((l) => l.id === 'owls-qb')!
    expect(abby.recYds).toBeGreaterThan(0)
    expect(cal.passYds).toBe(abby.recYds)
    expect(teamStats(state)[0].points).toBe(state.score[0])

    // Export uses the exact team names, even if a team was renamed in Settings.
    setup.teams[1].name = 'Hawkies'
    const game: SavedGame = {
      setup, actions, timer: { startedAt: 0, pausedAt: null, pausedMs: 0, endedAt: 900000 },
      info: { venue: '', teachMin: '', kidAgain: 'n/a', parentAgain: 'n/a', emails: '', notes: '' }, finished: true,
    }
    const row = exportRow(game, state)
    expect(row.slice(8, 11)).toEqual(['Night Owls', 'Thunder Hawks', 'Night Owls'])
    expect(row[16]).toContain('Matchup +3')
  })
})

describe('saved teams', () => {
  const mem = new Map<string, string>()
  globalThis.localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0,
  } as Storage
  afterEach(() => mem.clear())

  it('teams edited before the Night Owls existed still get the Night Owls added', () => {
    saveTeams([{ ...thunderHawks, name: 'Big Hawks' }, cyclones])
    expect(loadTeams().map((t) => t.name)).toEqual(['Big Hawks', 'Cyclones', 'Night Owls', 'Ironclads'])
  })

  it('no saved edits: every team from the rules file', () => {
    expect(loadTeams().map((t) => t.id)).toEqual(['hawks', 'cyclones', 'owls', 'ironclads'])
  })
})
