// Everything is saved in this browser's localStorage. No accounts, no server.

import { DECK_UPDATES, LINEUP_UPDATES, ROSTER_UPDATES, STAR_UPDATES, rookie, settings as defaultSettings } from './rules/rookie-v0.3.1'
import type { Settings, Team } from './rules/types'
import type { SavedGame } from './engine/types'
import type { SeasonRecord, Seasons } from './engine/season'

const KEYS = {
  current: 'gridstars.currentGame',
  history: 'gridstars.history',
  teams: 'gridstars.teams',
  settings: 'gridstars.settings',
  prefs: 'gridstars.prefs',
  seasons: 'gridstars.seasons',
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (err) {
    console.error('Could not save', key, err)
  }
}

export const loadCurrent = () => read<SavedGame | null>(KEYS.current, null)
export const saveCurrent = (g: SavedGame | null) =>
  g ? write(KEYS.current, g) : localStorage.removeItem(KEYS.current)

export const loadHistory = () => read<SavedGame[]>(KEYS.history, [])
export const saveHistory = (games: SavedGame[]) => write(KEYS.history, games)

/** Add or replace a finished game in History. */
export function upsertHistory(game: SavedGame): SavedGame[] {
  const list = loadHistory().filter((g) => g.setup.id !== game.setup.id)
  list.unshift(game)
  saveHistory(list)
  return list
}
export function removeFromHistory(id: string): SavedGame[] {
  const list = loadHistory().filter((g) => g.setup.id !== id)
  saveHistory(list)
  return list
}

/** Teams as edited in Settings (rosters, names). Defaults come from the rules file. */
export function loadTeams(): Team[] {
  const saved = read<Team[]>(KEYS.teams, [])
  // Rating changes in the rules file reach saved teams too, unless the coach changed that Player.
  for (const u of ROSTER_UPDATES) {
    const pl = saved.find((t) => t.id === u.teamId)?.players.find((x) => x.id === u.playerId)
    if (pl && sameRatings(pl.ratings, u.from)) pl.ratings = { ...u.to }
  }
  // Stars changed to match the printed cards: only where the saved Stars are still the old printed ones.
  for (const u of STAR_UPDATES) {
    const pl = saved.find((t) => t.id === u.teamId)?.players.find((x) => x.id === u.playerId)
    if (pl && pl.stars === u.from) pl.stars = u.to
  }
  // Pro abilities (printed on the card, not editable) come from the rules file, by name.
  for (const t of saved) {
    const rules = rookie.teams.find((r) => r.id === t.id)
    for (const pl of t.players) {
      const r = rules?.players.find((x) => x.id === pl.id)
      // (a team saved earlier on Dec 22 may hold `true` instead of the ability's name)
      if (r?.pro && (pl.pro === undefined || (pl.pro as unknown) === true)) pl.pro = r.pro
    }
  }
  // Stars and clubs added to the rules file later (Owls, Ironclads) fill in saved Players that still have none.
  for (const t of saved) {
    const rules = rookie.teams.find((r) => r.id === t.id)
    for (const pl of t.players) {
      const r = rules?.players.find((x) => x.id === pl.id)
      if (r && !pl.stars && !pl.club) {
        pl.stars = r.stars
        pl.club = r.club
      }
    }
  }
  // Deck changes reach saved teams too, unless the coach changed that card's copies.
  for (const u of DECK_UPDATES) {
    const c = saved.find((t) => t.id === u.teamId)?.cards.find((x) => x.id === u.cardId)
    if (c && c.copies === u.from) c.copies = u.to
  }
  for (const u of LINEUP_UPDATES) {
    const team = saved.find((t) => t.id === u.teamId)
    if (!team) continue
    const players = Object.keys(u.bench).map((id) => team.players.find((x) => x.id === id))
    if (players.every((pl, i) => pl && pl.bench === !u.bench[Object.keys(u.bench)[i]])) {
      for (const pl of players) pl!.bench = u.bench[pl!.id]
    }
  }
  // Edited teams win; any team in the rules file that isn't saved yet (e.g. a new team) is added.
  const missing = rookie.teams.filter((t) => !saved.some((s) => s.id === t.id))
  return [...saved, ...structuredClone(missing)]
}
export const saveTeams = (teams: Team[] | null) =>
  teams ? write(KEYS.teams, teams) : localStorage.removeItem(KEYS.teams)

/** Settings for new games. Defaults come from the rules file; saved changes override them. */
export const loadSettings = (): Settings => ({ ...defaultSettings, ...read<Partial<Settings>>(KEYS.settings, {}) })
export const saveSettings = (s: Partial<Settings> | null) =>
  s ? write(KEYS.settings, s) : localStorage.removeItem(KEYS.settings)

export interface Prefs {
  checkMath: boolean
  /** "Before the roll" screen with the dice grid (only when Check my math is off) */
  showDiceGrid: boolean
  /** sound effects (off until someone turns them on) */
  sound: boolean
  /** player portraits (card art) on this device */
  portraits: boolean
}
export const loadPrefs = (): Prefs => ({ checkMath: true, showDiceGrid: true, sound: false, portraits: true, ...read<Partial<Prefs>>(KEYS.prefs, {}) })
export const savePrefs = (p: Prefs) => write(KEYS.prefs, p)

// ---------- Seasons ----------

const newSeason = (n: number, gameIds: string[] = []): SeasonRecord => ({
  id: `s-${Date.now()}`, name: `Season ${n}`, startedAt: new Date().toISOString(), gameIds,
})

/** The first time, Season 1 starts with every finished game already in History. */
export function loadSeasons(): Seasons {
  const saved = read<Seasons | null>(KEYS.seasons, null)
  if (saved) return saved
  const first: Seasons = { current: newSeason(1, loadHistory().filter((g) => g.finished).map((g) => g.setup.id)), past: [] }
  saveSeasons(first)
  return first
}
export const saveSeasons = (s: Seasons) => write(KEYS.seasons, s)

/** Add a game to (or take it out of) the current season. */
export function setInSeason(gameId: string, inSeason: boolean): Seasons {
  const s = loadSeasons()
  const ids = s.current.gameIds.filter((id) => id !== gameId)
  const next = { ...s, current: { ...s.current, gameIds: inSeason ? [...ids, gameId] : ids } }
  saveSeasons(next)
  return next
}

/** Archive the current season (it stays viewable) and start an empty one. */
export function startNewSeason(): Seasons {
  const s = loadSeasons()
  const next: Seasons = {
    current: newSeason(s.past.length + 2),
    past: [{ ...s.current, endedAt: new Date().toISOString() }, ...s.past],
  }
  saveSeasons(next)
  return next
}

function sameRatings(a: Record<string, number | undefined>, b: Record<string, number | undefined>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)].filter((k) => a[k] !== undefined || b[k] !== undefined))
  return [...keys].every((k) => a[k] === b[k])
}
