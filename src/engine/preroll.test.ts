import { describe, expect, it } from 'vitest'
import { cyclones, nightOwls, rookie, settings as defaultSettings, thunderHawks } from '../rules/rookie-v0.3.1'
import type { DefenseCall, OffenseCall, Team } from '../rules/types'
import { initialState, resolvePlay } from './game'
import { pickerList } from './lineup'
import { chances, diceGrid, headStartLine, roll, startingTotals, whatYouNeed, type PreRollInput } from './preroll'
import type { GameSetup, GameState, PlayRecord } from './types'

function setupFor(a: Team, b: Team): GameSetup {
  return {
    id: 'pre', createdAt: '2026-12-22T18:00:00', rulesVersion: rookie.version, mode: 'Rookie',
    settings: { ...defaultSettings }, // +3 matchup bonus
    teams: [structuredClone(a), structuredClone(b)], coaches: ['Kids', 'Dad'], testerGroup: 'Kid + parent (7–9)',
    iCoached: true, firstGame: false, coinWinner: 0, coinChoice: 'receive',
  }
}

const OFF: OffenseCall[] = ['RUN', 'SHORT', 'DEEP']
const DEF: DefenseCall[] = ['RUN STOP', 'BLITZ', 'COVER']
const firstEligible = (team: Team, call: OffenseCall | DefenseCall) => pickerList(team, call).find((x) => x.eligible)!.player.id

const pre = (p: Partial<PreRollInput> & Pick<PreRollInput, 'offenseCall' | 'defenseCall' | 'offensePickId' | 'defensePickId'>): PreRollInput =>
  ({ offenseCardId: null, defenseCardId: null, ...p })

/** Short label the grid should show, worked out straight from the play record. */
function expectedLabel(rec: PlayRecord): string {
  const y = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`)
  if (rec.phase === 'shootout') return rec.touchdown ? 'Score!' : rec.result === 'interception' ? 'INT!' : rec.result === 'fumble' ? 'Fumble!' : 'No'
  if (rec.touchdown) return 'TD!'
  if (rec.safety) return 'Safety!'
  if (rec.result === 'interception') return 'INT!'
  if (rec.result === 'fumble') return 'Fumble!'
  if (rec.turnoverOnDowns) return 'Stop!'
  if (rec.result === 'sack') return `Sack ${y(rec.yards)}`
  if (rec.result === 'incomplete') return 'Miss'
  if (rec.firstDown) return '1st!'
  return y(rec.yards)
}

describe('Before the roll: starting totals', () => {
  const matchups: [Team, Team][] = [[thunderHawks, cyclones], [cyclones, nightOwls], [nightOwls, thunderHawks]]
  for (const [a, b] of matchups) {
    it(`${a.short} vs ${b.short}: starting total = final total − die, every call pair, with cards, decoys and no card`, () => {
      const setup = setupFor(a, b)
      const state = initialState(setup) // 1 Momentum each, so 1-cost cards work
      for (const oc of OFF) for (const dc of DEF) {
        const fits = (t: Team, side: 'offense' | 'defense', call: string) => t.cards.find((c) => c.side === side && c.useWith.includes(call as never))?.id ?? null
        const misfit = (t: Team, side: 'offense' | 'defense', call: string) => t.cards.find((c) => c.side === side && !c.useWith.includes(call as never))!.id
        const cardSets: [string | null, string | null][] = [
          [null, null],
          [fits(a, 'offense', oc), fits(b, 'defense', dc)],
          [misfit(a, 'offense', oc), misfit(b, 'defense', dc)], // decoys
        ]
        for (const [oCard, dCard] of cardSets) {
          const input = pre({
            offenseCall: oc, defenseCall: dc, offenseCardId: oCard, defenseCardId: dCard,
            offensePickId: firstEligible(a, oc), defensePickId: firstEligible(b, dc),
          })
          const t = startingTotals(setup, state, input)
          for (let od = 1; od <= 6; od++) for (let dd = 1; dd <= 6; dd++) {
            const rec = resolvePlay(setup, state, roll(input, od, dd)).record
            expect(rec.offenseParts!.total - od).toBe(t.offenseStart)
            expect(rec.defenseParts!.total - dd).toBe(t.defenseStart)
            expect(rec.margin).toBe(t.headStart + od - dd)
          }
        }
      }
    })
  }

  it('the example: Hawks SHORT + Quick Slant vs Cyclones BLITZ', () => {
    const setup = setupFor(thunderHawks, cyclones)
    const state = initialState(setup)
    const t = startingTotals(setup, state, pre({
      offenseCall: 'SHORT', defenseCall: 'BLITZ', offenseCardId: 'quick-slant', offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb',
    }))
    // Everest +3, Tre +3, matchup +3, Quick Slant +1 = 10. Nova +3, Rook +2 = 5.
    expect(t.offenseStart).toBe(10)
    expect(t.defenseStart).toBe(5)
    expect(headStartLine(setup, state, t)).toBe('Hawks start +5 ahead. Roll to see!')
  })

  it('a decoy counts +0: Jump Ball thrown to a WR', () => {
    const setup = setupFor(nightOwls, thunderHawks)
    const t = startingTotals(setup, initialState(setup), pre({
      offenseCall: 'DEEP', defenseCall: 'COVER', offenseCardId: 'jump-ball', offensePickId: 'owls-wr', defensePickId: 'hawks-cb1',
    }))
    expect(t.offense.card).toBe(0)
    expect(t.sample.offenseCard).toMatchObject({ status: 'decoy' })
    expect(t.offenseStart).toBe(4) // Cal +2, Jonah +2
  })
})

describe('Before the roll: dice grid', () => {
  const hawksRun = pre({ offenseCall: 'RUN', defenseCall: 'RUN STOP', offensePickId: 'hawks-rb', defensePickId: 'cyc-lb' })
  const hawksShortVsCover = pre({ offenseCall: 'SHORT', defenseCall: 'COVER', offensePickId: 'hawks-wr1', defensePickId: 'cyc-cb1' })
  const hawksRunVsBlitz = pre({ offenseCall: 'RUN', defenseCall: 'BLITZ', offensePickId: 'hawks-rb', defensePickId: 'cyc-lb' })
  const hawksDeepVsRunStop = pre({ offenseCall: 'DEEP', defenseCall: 'RUN STOP', offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb' })

  const setup = setupFor(thunderHawks, cyclones)
  const base = initialState(setup)
  const situations: [string, GameState, PreRollInput][] = [
    ['1st & 10 at own 25', base, hawksRun],
    ['4th & 3 at midfield', { ...base, ballOn: 50, down: 4, lineToGain: 53 }, hawksRun],
    ['3rd & Goal at the 5', { ...base, ballOn: 95, down: 3, lineToGain: 100 }, hawksShortVsCover],
    ['backed up at own 1', { ...base, ballOn: 1, lineToGain: 11 }, hawksRunVsBlitz],
    ['DEEP for a long TD', { ...base, ballOn: 60, lineToGain: 70 }, hawksDeepVsRunStop],
    ['shootout', { ...base, phase: 'shootout', ballOn: 90, lineToGain: 100, shootout: { first: 0, made: [[], []] } }, hawksShortVsCover],
  ]

  for (const [name, state, input] of situations) {
    it(`every cell matches the result logic: ${name}`, () => {
      const grid = diceGrid(setup, state, input)
      for (let od = 1; od <= 6; od++) for (let dd = 1; dd <= 6; dd++) {
        const cell = grid[dd - 1][od - 1]
        const rec = resolvePlay(setup, state, roll(input, od, dd)).record
        expect(cell.offenseDie).toBe(od)
        expect(cell.defenseDie).toBe(dd)
        expect(cell.doubles).toBe(od === dd)
        expect(cell.record).toEqual(rec)
        expect(cell.label).toBe(expectedLabel(rec))
        if (od === dd) expect(cell.sub).toBe(rec.bigPlay ? 'BIG ×2' : rec.momentumChanges.some((m) => m.reason === 'Defense doubles') ? 'D ⚡+1' : 'dbl')
        else expect(cell.sub).toBe('')
      }
    })
  }

  it('hand-checked cells: Hawks RUN vs RUN STOP on 4th & 3 (head start −3)', () => {
    const state = situations[1][1]
    const grid = diceGrid(setup, state, hawksRun)
    expect(startingTotals(setup, state, hawksRun).headStart).toBe(-3) // Gideon 1 + Milo 1 vs Nova 0 + Rook 2 + matchup 3
    expect(grid[0][5]).toMatchObject({ label: '1st!', tone: 'great' }) // 6 vs 1: margin +2, RUN +5
    expect(grid[5][0]).toMatchObject({ label: 'Fumble!', tone: 'bad' }) // 1 vs 6: margin −8
    expect(grid[2][2]).toMatchObject({ label: 'Stop!', sub: 'D ⚡+1', tone: 'bad' }) // 3 vs 3: margin −3, +2 yards, short
  })

  it('hand-checked cells: goal line TD, a safety, and a doubles BIG PLAY', () => {
    const goal = diceGrid(setup, situations[2][1], hawksShortVsCover) // head start −1
    expect(goal[1][3].label).toBe('TD!') // 4 vs 2: margin +1, SHORT +7 from the 5
    expect(goal[0][0]).toMatchObject({ label: 'Miss', sub: 'dbl' }) // doubles: margin −1

    const own1 = diceGrid(setup, situations[3][1], hawksRunVsBlitz) // head start −3
    expect(own1[2][0].label).toBe('Safety!') // 1 vs 3: margin −5, RUN −1 from the 1
    expect(own1[4][0].label).toBe('Fumble!') // 1 vs 5: margin −7

    const deep = diceGrid(setup, situations[4][1], hawksDeepVsRunStop) // Everest +2, Tre 0, matchup +3 vs Nova 0, Rook +2: head start +3
    expect(deep[0][0]).toMatchObject({ label: 'TD!', sub: 'BIG ×2' }) // doubles, margin +3: 20 yards doubled = 40, from the opp 40
  })
})

describe('Before the roll: chances and what you need', () => {
  const setup = setupFor(thunderHawks, cyclones)
  it('chance percentages add up from the grid', () => {
    const state = { ...initialState(setup), ballOn: 50, down: 4, lineToGain: 53 }
    const grid = diceGrid(setup, state, pre({ offenseCall: 'RUN', defenseCall: 'RUN STOP', offensePickId: 'hawks-rb', defensePickId: 'cyc-lb' }))
    const c = chances(grid)
    const cells = grid.flat().map((x) => x.record)
    const n = (f: (r: PlayRecord) => boolean) => cells.filter(f).length
    expect(c.counts.firstDown).toBe(n((r) => r.firstDown && !r.touchdown))
    expect(c.counts.touchdown).toBe(n((r) => r.touchdown))
    expect(c.counts.turnover).toBe(n((r) => r.turnover || r.turnoverOnDowns))
    expect(c.pct.firstDown).toBe(Math.round((c.counts.firstDown / 36) * 100))
    expect(c.pct.turnover).toBe(Math.round((c.counts.turnover / 36) * 100))
    expect(c.counts.firstDown + c.counts.turnover + c.counts.touchdown).toBeLessThanOrEqual(36)
    expect(c.text).toBe(`Offense: ${c.pct.firstDown}% first down, ${c.pct.touchdown}% touchdown. Defense: ${c.pct.turnover}% turnover.`)
  })

  it('what you need: lines match the grid', () => {
    const state = { ...initialState(setup), ballOn: 50, down: 4, lineToGain: 53 }
    const grid = diceGrid(setup, state, pre({ offenseCall: 'RUN', defenseCall: 'RUN STOP', offensePickId: 'hawks-rb', defensePickId: 'cyc-lb' }))
    const lines = whatYouNeed(setup, state, grid)
    expect(lines[0]).toBe('4th & 3 on 50: 3 yards for a first down, 50 for a touchdown.')
    expect(lines).toContain('4th down: come up short and the defense takes over.')
    // Head start −3: RUN +5 needs margin 0+ (Result chart), so a die difference of 3+.
    expect(lines).toContain('First down: offense needs to roll 3 more than the defense, or better.')
    // Fumble at margin −7 or worse: defense rolls 4 more.
    expect(lines).toContain('Defense needs to roll 4 more for a fumble.')
    expect(lines.some((l) => l.startsWith('Touchdown'))).toBe(false) // can't happen with these dice
    expect(lines.at(-1)).toBe('Doubles: Stopped on 4th down! And the defense gets +1 Momentum.')
  })

  it('a band in the middle: sacks happen on DEEP vs BLITZ only when the offense rolls 1–2 more', () => {
    const state = initialState(setup)
    // Everest +2, Tre 0 vs Nova +3, Rook +2, matchup +3: head start −6. Sack at margin −5 to −4.
    const grid = diceGrid(setup, state, pre({ offenseCall: 'DEEP', defenseCall: 'BLITZ', offensePickId: 'hawks-wr1', defensePickId: 'cyc-lb' }))
    const lines = whatYouNeed(setup, state, grid)
    expect(lines).toContain('A sack if the offense rolls 1–2 more than the defense.')
    expect(lines).toContain("Defense gets an interception by beating the offense's roll by 1 or more!")
    expect(chances(grid).counts.sack).toBe(9) // 5 rolls with a difference of 1, 4 with 2
  })

  it('touchdown line for a goal-line SHORT', () => {
    const state = { ...initialState(setup), ballOn: 95, down: 1, lineToGain: 100 }
    const grid = diceGrid(setup, state, pre({ offenseCall: 'SHORT', defenseCall: 'COVER', offensePickId: 'hawks-wr1', defensePickId: 'cyc-cb1' }))
    const lines = whatYouNeed(setup, state, grid)
    expect(lines[0]).toBe('1st & Goal on Cyclones 5: 5 yards for a touchdown.')
    expect(lines).toContain("Touchdown if the offense beats the defense's roll by 1 or more!")
  })
})
