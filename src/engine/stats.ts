// Player and team stats, worked out from the play log. Shootout plays are left out.

import type { GameSetup, GameState, PlayRecord, Side } from './types'

export interface PlayerLine {
  id: string
  team: Side
  name: string
  slot: string
  rushAtt: number
  rushYds: number
  targets: number
  catches: number
  recYds: number
  passYds: number
  sacks: number
  ints: number
  fumblesForced: number
  used: number
}

export interface TeamLine {
  totalYards: number
  rushYds: number
  passYds: number
  firstDowns: number
  turnovers: number
  plays: number
  playsPerDrive: number[]
  points: number
}

export const regularPlays = (state: GameState): PlayRecord[] => state.log.filter((r) => r.phase === 'regular')

export function playerStats(setup: GameSetup, state: GameState): PlayerLine[] {
  const lines = new Map<string, PlayerLine>()
  setup.teams.forEach((team, t) =>
    team.players.forEach((pl) =>
      lines.set(pl.id, {
        id: pl.id, team: t as Side, name: pl.name, slot: pl.slot,
        rushAtt: 0, rushYds: 0, targets: 0, catches: 0, recYds: 0, passYds: 0,
        sacks: 0, ints: 0, fumblesForced: 0, used: 0,
      }),
    ),
  )
  const get = (id: string | null | undefined) => (id ? lines.get(id) : undefined)

  for (const r of regularPlays(state)) {
    if (r.kind !== 'play' || !r.offenseParts || !r.defenseParts) continue
    const op = r.offenseParts
    const dp = r.defenseParts
    for (const id of [op.anchor.id, op.pick.id, dp.anchor.id, dp.pick.id]) {
      const l = get(id)
      if (l) l.used += 1
    }
    const carrier = get(op.pick.id)
    const qb = get(op.anchor.id)
    const defender = get(dp.pick.id)
    if (op.call === 'RUN') {
      if (carrier) {
        carrier.rushAtt += 1
        if (r.result === 'gain') carrier.rushYds += r.yards
      }
    } else if (r.result !== 'sack') {
      if (carrier) carrier.targets += 1
      if (r.result === 'gain') {
        if (carrier) {
          carrier.catches += 1
          carrier.recYds += r.yards
        }
        if (qb) qb.passYds += r.yards
      }
    }
    if (defender) {
      if (r.result === 'sack') defender.sacks += 1
      if (r.result === 'interception') defender.ints += 1
      if (r.result === 'fumble' || r.stripSack) defender.fumblesForced += 1
    }
  }
  return [...lines.values()]
}

export function teamStats(state: GameState): [TeamLine, TeamLine] {
  const make = (): TeamLine => ({
    totalYards: 0, rushYds: 0, passYds: 0, firstDowns: 0, turnovers: 0, plays: 0, playsPerDrive: [], points: 0,
  })
  const out: [TeamLine, TeamLine] = [make(), make()]
  for (const r of regularPlays(state)) {
    const t = out[r.offense]
    t.plays += 1
    if (r.kind !== 'play') continue
    if (r.result === 'gain' || r.result === 'sack') {
      t.totalYards += r.yards
      if (r.offenseParts?.call === 'RUN') t.rushYds += r.yards
      else t.passYds += r.yards
    }
    if (r.firstDown) t.firstDowns += 1
    if (r.turnover) t.turnovers += 1
  }
  for (const d of state.drives) out[d.team].playsPerDrive.push(d.plays)
  out[0].points = state.score[0]
  out[1].points = state.score[1]
  return out
}
