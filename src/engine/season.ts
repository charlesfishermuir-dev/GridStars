// Season mode: standings, team stats, player leaders and awards over a set of finished games.
// Only games played in the app count (each has its full play-by-play). Shootout plays are left out of
// stats like everywhere else; cards and dead hands from the shootout still count.

import { replay } from './game'
import { toCsv } from './playtest'
import type { GameState, PlayRecord, SavedGame } from './types'

export interface SeasonRecord {
  id: string
  name: string
  startedAt: string
  endedAt?: string
  gameIds: string[]
}

export interface Seasons {
  current: SeasonRecord
  past: SeasonRecord[]
}

const OFF_CALLS = ['RUN', 'SHORT', 'DEEP'] as const
const DEF_CALLS = ['RUN STOP', 'BLITZ', 'COVER'] as const

export interface TeamSeason {
  id: string
  name: string
  short: string
  color: string
  games: number
  w: number
  l: number
  t: number
  pf: number
  pa: number
  /** scrimmage plays on offense (punts and field goals are counted on their own) */
  plays: number
  yards: number
  ypp: number
  tds: number
  fgMade: number
  fgTries: number
  bigPlays: number
  punts: number
  /** fumbles and interceptions lost */
  turnovers: number
  /** fumbles and interceptions forced by this defense */
  takeaways: number
  /** sacks made by this defense */
  sacks: number
  /** 4th-down stops made by this defense */
  fourthDownStops: number
  /** opponent punts forced */
  puntsForced: number
  /** stops = punts forced + 4th-down stops + takeaways (Defense of the Year) */
  stops: number
  offenseMix: Record<string, number>
  defenseMix: Record<string, number>
  cardsPlayed: number
  cardsWorked: number
  deadHands: number
}

export interface PlayerSeason {
  key: string
  teamId: string
  team: string
  name: string
  slot: string
  // passing (QB anchor on SHORT/DEEP)
  comp: number
  att: number
  passYds: number
  passTd: number
  int: number
  sacked: number
  // receiving (playmaker on a completed SHORT/DEEP)
  catches: number
  recYds: number
  recTd: number
  // rushing (playmaker on RUN)
  carries: number
  rushYds: number
  rushTd: number
  // defense
  sacks: number
  ints: number
  /** forced fumbles (the defense's playmaker), Strip Sacks included */
  ff: number
}

export interface Award {
  title: string
  /** who won (several names on a tie), or "—" if nobody qualifies */
  winner: string
  why: string
}

export interface SeasonStats {
  games: number
  teams: TeamSeason[]
  players: PlayerSeason[]
  awards: Award[]
}

/** The season's games: in the season, finished, and still in History. */
export const seasonGames = (season: SeasonRecord, history: SavedGame[]): SavedGame[] =>
  history.filter((g) => g.finished && season.gameIds.includes(g.setup.id))

const regular = (s: GameState) => s.log.filter((r) => r.phase === 'regular')

export function seasonStats(games: SavedGame[]): SeasonStats {
  const teams = new Map<string, TeamSeason>()
  const players = new Map<string, PlayerSeason>()

  const team = (g: SavedGame, side: 0 | 1): TeamSeason => {
    const t = g.setup.teams[side]
    let ts = teams.get(t.id)
    if (!ts) {
      ts = {
        id: t.id, name: t.name, short: t.short, color: t.color,
        games: 0, w: 0, l: 0, t: 0, pf: 0, pa: 0, plays: 0, yards: 0, ypp: 0, tds: 0, fgMade: 0, fgTries: 0,
        bigPlays: 0, punts: 0, turnovers: 0, takeaways: 0, sacks: 0, fourthDownStops: 0, puntsForced: 0, stops: 0,
        offenseMix: Object.fromEntries(OFF_CALLS.map((c) => [c, 0])),
        defenseMix: Object.fromEntries(DEF_CALLS.map((c) => [c, 0])),
        cardsPlayed: 0, cardsWorked: 0, deadHands: 0,
      }
      teams.set(t.id, ts)
    }
    return ts
  }

  const player = (g: SavedGame, side: 0 | 1, id: string | null | undefined): PlayerSeason | undefined => {
    if (!id) return undefined
    const t = g.setup.teams[side]
    const p = t.players.find((x) => x.id === id)
    if (!p) return undefined
    const key = `${t.id}:${p.id}`
    let ps = players.get(key)
    if (!ps) {
      ps = {
        key, teamId: t.id, team: t.short, name: p.name, slot: p.slot,
        comp: 0, att: 0, passYds: 0, passTd: 0, int: 0, sacked: 0,
        catches: 0, recYds: 0, recTd: 0, carries: 0, rushYds: 0, rushTd: 0, sacks: 0, ints: 0, ff: 0,
      }
      players.set(key, ps)
    }
    return ps
  }

  for (const g of games) {
    const s = replay(g.setup, g.actions)
    const sides = [team(g, 0), team(g, 1)] as const
    sides.forEach((ts, i) => {
      ts.games += 1
      ts.pf += s.score[i]
      ts.pa += s.score[1 - i]
      if (s.winner === i) ts.w += 1
      else if (s.winner === null) ts.t += 1
      else ts.l += 1
    })

    // Cards and dead hands: every play, shootout included.
    for (const r of s.log) {
      if (r.kind !== 'play') continue
      for (const [side, card, dead] of [
        [r.offense, r.offenseCard, r.offenseDeadHand],
        [r.defense, r.defenseCard, r.defenseDeadHand],
      ] as const) {
        if (card) {
          sides[side].cardsPlayed += 1
          if (card.status === 'worked') sides[side].cardsWorked += 1
        }
        if (dead) sides[side].deadHands += 1
      }
    }

    for (const r of regular(s)) {
      const off = sides[r.offense]
      const def = sides[r.defense]
      if (r.kind === 'kickoff') continue
      if (r.kind === 'punt') {
        off.punts += 1
        def.puntsForced += 1
        continue
      }
      if (r.kind === 'fieldGoal') {
        off.fgTries += 1
        if (r.result === 'fgGood') off.fgMade += 1
        continue
      }
      addPlay(g, r, off, def, (side, id) => player(g, side, id))
    }
  }

  for (const ts of teams.values()) {
    ts.ypp = ts.plays ? round1(ts.yards / ts.plays) : 0
    ts.stops = ts.puntsForced + ts.fourthDownStops + ts.takeaways
  }
  const teamList = [...teams.values()].sort((a, b) => b.w - a.w || a.l - b.l || (b.pf - b.pa) - (a.pf - a.pa) || a.name.localeCompare(b.name))
  const playerList = [...players.values()]
  return { games: games.length, teams: teamList, players: playerList, awards: awards(teamList, playerList) }
}

function addPlay(
  _g: SavedGame, r: PlayRecord, off: TeamSeason, def: TeamSeason,
  player: (side: 0 | 1, id: string | null | undefined) => PlayerSeason | undefined,
): void {
  const op = r.offenseParts
  const dp = r.defenseParts
  if (!op || !dp) return
  off.plays += 1
  off.offenseMix[op.call] += 1
  def.defenseMix[dp.call] += 1
  if (r.result === 'gain' || r.result === 'sack') off.yards += r.yards
  if (r.touchdown) off.tds += 1
  if (r.bigPlay) off.bigPlays += 1
  if (r.turnover) {
    off.turnovers += 1
    def.takeaways += 1
  }
  if (r.result === 'sack') def.sacks += 1
  if (r.turnoverOnDowns) def.fourthDownStops += 1

  const carrier = player(r.offense, op.pick.id)
  if (op.call === 'RUN') {
    if (carrier) {
      carrier.carries += 1
      if (r.result === 'gain') carrier.rushYds += r.yards
      if (r.touchdown) carrier.rushTd += 1
    }
  } else {
    const qb = player(r.offense, op.anchor.id)
    if (r.result === 'sack') {
      if (qb) qb.sacked += 1
    } else {
      if (qb) qb.att += 1
      if (r.result === 'gain') {
        if (qb) {
          qb.comp += 1
          qb.passYds += r.yards
          if (r.touchdown) qb.passTd += 1
        }
        if (carrier) {
          carrier.catches += 1
          carrier.recYds += r.yards
          if (r.touchdown) carrier.recTd += 1
        }
      }
      if (r.result === 'interception' && qb) qb.int += 1
    }
  }
  const defAnchor = player(r.defense, dp.anchor.id)
  const defPick = player(r.defense, dp.pick.id)
  if (r.result === 'sack') {
    // A sack is split: half to the defensive anchor, half to the playmaker.
    if (defAnchor) defAnchor.sacks += 0.5
    if (defPick) defPick.sacks += 0.5
  }
  if (r.result === 'interception' && defPick) defPick.ints += 1
  if ((r.result === 'fumble' || r.stripSack) && defPick) defPick.ff += 1
}

const round1 = (n: number) => Math.round(n * 10) / 10
export const totalYards = (p: PlayerSeason) => p.rushYds + p.recYds + p.passYds
export const totalTds = (p: PlayerSeason) => p.rushTd + p.recTd + p.passTd
export const mvpScore = (p: PlayerSeason) => totalYards(p) + 20 * totalTds(p)

/** Everyone tied for the top score (score > 0), or "—". */
function best<T>(items: T[], score: (x: T) => number, name: (x: T) => string): { winner: string; top: number } {
  const scored = items.map((x) => ({ x, s: score(x) })).filter((x) => x.s > 0)
  if (!scored.length) return { winner: '—', top: 0 }
  const top = Math.max(...scored.map((x) => x.s))
  return { winner: scored.filter((x) => x.s === top).map((x) => name(x.x)).sort().join(' & '), top }
}

function awards(teams: TeamSeason[], players: PlayerSeason[]): Award[] {
  const who = (p: PlayerSeason) => `${p.name} (${p.team})`
  const mvp = best(players, mvpScore, who)
  const rec = best(players, (p) => p.recYds, who)
  const work = best(players, (p) => p.carries, who)
  const threat = best(players.filter((p) => p.catches >= 5), (p) => p.recYds / p.catches, who)
  const dline = best(teams, (t) => t.stops, (t) => t.name)
  return [
    { title: '🏆 MVP', winner: mvp.winner, why: mvp.top ? `${mvp.top} (total yards + 20 per TD)` : '' },
    { title: '🎯 Top Receiver', winner: rec.winner, why: rec.top ? `${rec.top} receiving yards` : '' },
    { title: '🐴 Workhorse', winner: work.winner, why: work.top ? `${work.top} carries` : '' },
    { title: '💥 Big-Play Threat', winner: threat.winner, why: threat.top ? `${round1(threat.top)} yards per catch (5+ catches)` : 'needs 5+ catches' },
    { title: '🛡 Defense of the Year', winner: dline.winner, why: dline.top ? `${dline.top} stops (punts forced + 4th-down stops + turnovers)` : '' },
  ]
}

export const pctOf = (n: number, mix: Record<string, number>) => {
  const total = Object.values(mix).reduce((a, b) => a + b, 0)
  return total ? Math.round((n / total) * 100) : 0
}

export const avg = (yds: number, n: number) => (n ? round1(yds / n) : 0)

/** One CSV with a section per table. */
export function seasonCsv(name: string, st: SeasonStats): string {
  const rows: (string | number)[][] = [[`GridStars season: ${name}`, `${st.games} games`], []]
  rows.push(['STANDINGS'], ['Team', 'W', 'L', 'T', 'PF', 'PA'])
  for (const t of st.teams) rows.push([t.name, t.w, t.l, t.t, t.pf, t.pa])
  rows.push([], ['TEAM STATS'], [
    'Team', 'Plays', 'Yards', 'Yards/play', 'TDs', 'FG made', 'FG tries', 'BIG PLAYs', 'Punts', 'Turnovers lost', 'Takeaways',
    'Sacks', '4th-down stops', 'Punts forced', 'Stops',
    ...OFF_CALLS.flatMap((c) => [`Off ${c}`, `Off ${c} %`]), ...DEF_CALLS.flatMap((c) => [`Def ${c}`, `Def ${c} %`]),
    'Cards played', 'Cards worked', 'Dead hands',
  ])
  for (const t of st.teams) {
    rows.push([
      t.name, t.plays, t.yards, t.ypp, t.tds, t.fgMade, t.fgTries, t.bigPlays, t.punts, t.turnovers, t.takeaways,
      t.sacks, t.fourthDownStops, t.puntsForced, t.stops,
      ...OFF_CALLS.flatMap((c) => [t.offenseMix[c], pctOf(t.offenseMix[c], t.offenseMix)]),
      ...DEF_CALLS.flatMap((c) => [t.defenseMix[c], pctOf(t.defenseMix[c], t.defenseMix)]),
      t.cardsPlayed, t.cardsWorked, t.deadHands,
    ])
  }
  const ps = st.players
  rows.push([], ['PASSING'], ['Player', 'Team', 'Comp', 'Att', 'Yards', 'TD', 'INT', 'Sacked'])
  for (const p of leaders(ps, 'passing')) rows.push([p.name, p.team, p.comp, p.att, p.passYds, p.passTd, p.int, p.sacked])
  rows.push([], ['RECEIVING'], ['Player', 'Team', 'Catches', 'Yards', 'Avg', 'TD'])
  for (const p of leaders(ps, 'receiving')) rows.push([p.name, p.team, p.catches, p.recYds, avg(p.recYds, p.catches), p.recTd])
  rows.push([], ['RUSHING'], ['Player', 'Team', 'Carries', 'Yards', 'Avg', 'TD'])
  for (const p of leaders(ps, 'rushing')) rows.push([p.name, p.team, p.carries, p.rushYds, avg(p.rushYds, p.carries), p.rushTd])
  rows.push([], ['DEFENSE'], ['Player', 'Team', 'Sacks', 'INT', 'Forced fumbles'])
  for (const p of leaders(ps, 'defense')) rows.push([p.name, p.team, p.sacks, p.ints, p.ff])
  rows.push([], ['AWARDS'], ['Award', 'Winner', 'Why'])
  for (const a of st.awards) rows.push([a.title.replace(/^\S+\s/, ''), a.winner, a.why])
  return toCsv(rows)
}

export type LeaderBoard = 'passing' | 'receiving' | 'rushing' | 'defense'

/** Players with something in that table, best first. */
export function leaders(ps: PlayerSeason[], board: LeaderBoard): PlayerSeason[] {
  switch (board) {
    case 'passing': return ps.filter((p) => p.att || p.sacked).sort((a, b) => b.passYds - a.passYds || b.comp - a.comp)
    case 'receiving': return ps.filter((p) => p.catches).sort((a, b) => b.recYds - a.recYds || b.catches - a.catches)
    case 'rushing': return ps.filter((p) => p.carries).sort((a, b) => b.rushYds - a.rushYds || b.carries - a.carries)
    case 'defense': return ps.filter((p) => p.sacks || p.ints || p.ff).sort((a, b) => b.sacks + b.ints + b.ff - (a.sacks + a.ints + a.ff))
  }
}
