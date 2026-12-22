import { describe, expect, it } from 'vitest'
import { STAR_UPDATES, rookie } from '../rules/rookie-v0.3.1'
import { loadTeams, saveTeams } from '../store'
import { clampStars, starScore, starsFor, starsFromScore } from './stars'

const all = rookie.teams.flatMap((t) => t.players.map((p) => ({ team: t, p })))
const starterTotal = (id: string) => rookie.teams.find((t) => t.id === id)!.players.filter((p) => !p.bench).reduce((n, p) => n + p.stars, 0)

describe('Stars come from the ratings (printed-card rule)', () => {
  it("every Player's Stars match the rule: calls + half of extras + 1 for a Pro ability", () => {
    expect(all).toHaveLength(56)
    for (const { team, p } of all) {
      expect(p.stars, `${team.short} ${p.name}: score ${starScore(p)}`).toBe(starsFor(p))
    }
  })

  it('the bands: 0–1.5 = 1★, 2–3 = 2★, 3.5–4.5 = 3★, 5–6 = 4★, 6.5+ = 5★', () => {
    const cases: [number, number][] = [[0, 1], [1.5, 1], [2, 2], [3, 2], [3.5, 3], [4.5, 3], [5, 4], [6, 4], [6.5, 5], [9, 5]]
    for (const [score, stars] of cases) expect(starsFromScore(score), `score ${score}`).toBe(stars)
  })

  it('worked examples from the cards', () => {
    const find = (n: string) => all.find((x) => x.p.name === n)!.p
    expect(starScore(find('Everest Muir'))).toBe(8) // SHORT 3 + DEEP 2 + RUN 1 + READ 2/2 + Pro 1
    expect(find('Everest Muir').stars).toBe(5)
    expect(starScore(find('Tre Kestrel'))).toBe(5) // SHORT 3 + YAC 2/2 + Pro 1
    expect(find('Tre Kestrel').stars).toBe(4)
    expect(starScore(find('Pip Laurent'))).toBe(0.5) // KICK 1/2
    expect(find('Pip Laurent').stars).toBe(1)
    expect(starScore(find('Abby Schiller'))).toBe(6) // SHORT 2 + DEEP 2 + (CONTEST 3 + BLOCK 1)/2
    expect(find('Abby Schiller').stars).toBe(4)
  })

  it('the 13 Pro abilities, by name, as printed on the cards', () => {
    const printed: Record<string, string> = {
      'Everest Muir': 'Quick Rhythm', 'Tre Kestrel': 'Slot Technician', 'Maddox Muir': 'Deep Threat', 'Kenji Vale': 'Thumper',
      'Nia Castillo': 'Ball Hawk', 'Jude Rennick': 'Robber', 'Mateo Reyes': 'Read Master', 'Brooks Muir': 'Downhill',
      'Anders Wahl': 'Road Grader', 'Nova Sterling': 'Strip Rush', 'Rook Halvorsen': 'Heat', 'Gus Varga': 'Spy', 'Ike Frostad': 'Run Stuffer',
    }
    const inApp = Object.fromEntries(all.filter((x) => x.p.pro).map((x) => [x.p.name, x.p.pro]))
    expect(inApp).toEqual(printed)
  })

  it('the three added Pros leave Stars unchanged: Everest and Mateo are capped at 5, Jude stays 3', () => {
    const find = (n: string) => all.find((x) => x.p.name === n)!.p
    expect([starScore(find('Everest Muir')), find('Everest Muir').stars]).toEqual([8, 5])
    expect([starScore(find('Mateo Reyes')), find('Mateo Reyes').stars]).toEqual([7.5, 5])
    expect([starScore(find('Jude Rennick')), find('Jude Rennick').stars]).toEqual([4.5, 3])
  })

  it('starter totals: Hawks 31, Cyclones 32, Night Owls 28, Ironclads 26', () => {
    expect([starterTotal('hawks'), starterTotal('cyclones'), starterTotal('owls'), starterTotal('ironclads')]).toEqual([31, 32, 28, 26])
  })

  it('1★ and 5★ both appear, and nothing is outside 1–5', () => {
    const stars = new Set(all.map((x) => x.p.stars))
    expect(stars.has(1) && stars.has(5)).toBe(true)
    for (const { p } of all) expect(p.stars >= 1 && p.stars <= 5).toBe(true)
    expect([clampStars(0), clampStars(1), clampStars(5), clampStars(7), clampStars(NaN)]).toEqual([1, 1, 5, 5, 1])
  })
})

describe('teams saved from Settings', () => {
  it('get the new Stars where they still had the old printed ones; Stars a coach typed in are kept', () => {
    const mem = new Map<string, string>()
    globalThis.localStorage = {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0,
    } as Storage
    // a Hawks team saved before the change: old printed Stars, no Pro flags
    const old = structuredClone(rookie.teams.find((t) => t.id === 'hawks')!)
    for (const pl of old.players) {
      const u = STAR_UPDATES.find((x) => x.playerId === pl.id)
      if (u) pl.stars = u.from
      delete pl.pro
    }
    old.players.find((p) => p.id === 'hawks-qb')!.stars = 2 // a coach typed 2 for Everest (old card said 4)
    saveTeams([old])
    const hawks = loadTeams().find((t) => t.id === 'hawks')!
    const get = (id: string) => hawks.players.find((p) => p.id === id)!
    expect(get('hawks-qb').stars).toBe(2) // typed in: kept
    expect(get('hawks-rb').stars).toBe(3) // Milo: old 2 → 3
    expect(get('hawks-k').stars).toBe(1) // Pip: old 2 → 1
    expect(get('hawks-wr1')).toMatchObject({ stars: 4, pro: 'Slot Technician' }) // Tre: 3 → 4, Pro filled in by name
    expect(get('hawks-s').stars).toBe(3) // Jude: unchanged
    mem.clear()
  })

  it('a team saved with the earlier yes/no Pro flag gets the ability names', () => {
    const mem = new Map<string, string>()
    globalThis.localStorage = {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0,
    } as Storage
    const old = structuredClone(rookie.teams.find((t) => t.id === 'cyclones')!)
    for (const pl of old.players) if (pl.pro) (pl as { pro?: unknown }).pro = true
    for (const pl of old.players) if (pl.id === 'cyc-qb') delete pl.pro // Mateo had no Pro before
    saveTeams([old])
    const cyc = loadTeams().find((t) => t.id === 'cyclones')!
    expect(cyc.players.find((p) => p.id === 'cyc-rb')!.pro).toBe('Downhill')
    expect(cyc.players.find((p) => p.id === 'cyc-qb')!.pro).toBe('Read Master')
    mem.clear()
  })
})
