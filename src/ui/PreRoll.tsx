import { tc } from './fx'
import { useMemo, useState } from 'react'
import {
  chances, diceGrid, headStartLine, startingTotals, whatYouNeed,
  type GridCell, type PreRollInput, type StartingTotals,
} from '../engine/preroll'
import type { CardUse, GameSetup, GameState, SideParts } from '../engine/types'
import { pickLabel, shownPick } from '../engine/pickshown'

const first = (name: string) => name.split(' ')[0]
const sgn = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`)

/** "Everest +3, Tre +3, matchup +3, Quick Slant +1" */
function pieces(parts: SideParts, card: CardUse | null | undefined, cancelledBy: string | null): string[] {
  const shown = shownPick(parts, card)
  const out = [`${first(parts.anchor.name)} ${sgn(parts.anchor.rating)}`, pickLabel(parts, card, first(parts.pick.name))]
  if (parts.matchup) out.push(`matchup ${sgn(parts.matchup)}`)
  else if (cancelledBy) out.push(`matchup +0 (${cancelledBy})`)
  // WR Reverse's YAC is already on the carrier, so the card itself shows only its name
  const cardNum = card ? card.bonus - (parts.card - shown.card) : 0
  if (card) out.push(card.status === 'worked' ? (cardNum ? `${card.name} ${sgn(cardNum)}` : card.name) : `${card.name} +0 (${card.note.replace(/^Decoy, no effect \((.*)\)$/, 'decoy: $1')})`)
  return out
}

export function usePreRoll(setup: GameSetup, state: GameState, input: PreRollInput | null) {
  return useMemo(() => {
    if (!input) return null
    try {
      const totals = startingTotals(setup, state, input)
      const grid = diceGrid(setup, state, input)
      return { totals, grid, chances: chances(grid), needs: whatYouNeed(setup, state, grid) }
    } catch {
      return null
    }
  }, [setup, state, input])
}

export function PreRollView({ setup, state, data }: {
  setup: GameSetup; state: GameState
  data: { totals: StartingTotals; grid: GridCell[][]; chances: { text: string }; needs: string[] }
}) {
  const { totals: t } = data
  const off = setup.teams[state.possession]
  const def = setup.teams[1 - state.possession]
  const rec = t.sample
  // Who lost their matchup bonus to a card: the offense (Stunt, Fire Zone) or the defense (WR Reverse)?
  const offCancelledBy = rec.matchupCancelled && rec.matchupWinner === 'offense' ? rec.defenseCard?.name ?? 'card' : null
  const defCancelledBy = rec.matchupCancelled && rec.matchupWinner === 'defense' ? rec.offenseCard?.name ?? 'card' : null
  return (
    <>
      <section className="card preroll">
        <div className="startline" style={{ borderColor: off.color }}>
          <div className="startlabel" style={{ color: tc(off.color) }}>OFFENSE ({off.short}, {t.offense.call})</div>
          <div className="starttotal">{t.offenseStart} <span>+ die</span></div>
          <div className="muted">{pieces(t.offense, rec.offenseCard, offCancelledBy).join(', ')}</div>
        </div>
        <div className="startline" style={{ borderColor: def.color }}>
          <div className="startlabel" style={{ color: tc(def.color) }}>DEFENSE ({def.short}, {t.defense.call})</div>
          <div className="starttotal">{t.defenseStart} <span>+ die</span></div>
          <div className="muted">{pieces(t.defense, rec.defenseCard, defCancelledBy).join(', ')}</div>
        </div>
        <p className="big-text">{headStartLine(setup, state, t)}</p>
      </section>

      <section className="card">
        <h2>What you need</h2>
        <ul className="needs">
          {data.needs.map((n) => <li key={n}>{n}</li>)}
        </ul>
      </section>

      <DiceGrid setup={setup} state={state} grid={data.grid} chancesText={data.chances.text} />
    </>
  )
}

export function DiceGrid({ setup, state, grid, chancesText, rolled }: {
  setup: GameSetup; state: GameState; grid: GridCell[][]; chancesText: string
  rolled?: { offenseDie: number; defenseDie: number } | null
}) {
  const [picked, setPicked] = useState<GridCell | null>(null)
  const off = setup.teams[state.possession]
  const def = setup.teams[1 - state.possession]
  const rolledCell = rolled ? grid[rolled.defenseDie - 1][rolled.offenseDie - 1] : null
  const shown = picked ?? rolledCell
  return (
    <section className="card">
      <h2>Dice grid</h2>
      <p className="muted">
        <b style={{ color: tc(off.color) }}>{off.short} die →</b> across · <b style={{ color: tc(def.color) }}>{def.short} die ↓</b> down · ◆ = doubles. Tap a box to see more.
      </p>
      <div className="dicegrid" role="grid">
        <div className="dg-corner"></div>
        {[1, 2, 3, 4, 5, 6].map((n) => <div key={n} className="dg-head" style={{ color: tc(off.color) }}>{n}</div>)}
        {grid.map((row, r) => (
          <div className="dg-row" key={r} role="row">
            <div className="dg-head" style={{ color: tc(def.color) }}>{r + 1}</div>
            {row.map((cell) => {
              const isRolled = rolledCell === cell
              return (
                <button
                  key={cell.offenseDie}
                  className={`dg-cell tone-${cell.tone}${cell.doubles ? ' dbl' : ''}${isRolled ? ' rolled' : ''}${picked === cell ? ' picked' : ''}`}
                  onClick={() => setPicked(picked === cell ? null : cell)}
                  aria-label={cell.detail}
                >
                  <span className="dg-label">{cell.label}</span>
                  {cell.sub && <span className="dg-sub">{cell.sub.replace('⚡', 'Mom ')}</span>}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      {shown && <p className="dg-detail">{shown === rolledCell && !picked ? 'You rolled: ' : ''}{shown.detail}</p>}
      <p className="chances">{chancesText}</p>
      <p className="muted legend">
        <span className="sw tone-great" /> 1st down / TD <span className="sw tone-good" /> good gain <span className="sw tone-gray" /> small gain / miss <span className="sw tone-bad" /> bad for offense
      </p>
    </section>
  )
}
