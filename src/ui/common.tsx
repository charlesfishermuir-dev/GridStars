import { useEffect, useState, type ReactNode } from 'react'
import { ink, teamVars } from './fx'
import type { GameSetup, GameState, Side } from '../engine/types'

export function TopBar({ title, onBack, right }: { title: ReactNode; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className="topbar">
      {onBack ? <button className="ghost" onClick={onBack}>‹ Back</button> : <span />}
      <h1>{title}</h1>
      <div className="topbar-right">{right}</div>
    </header>
  )
}

export function MomentumDots({ value, cap, color }: { value: number; cap: number; color: string }) {
  return (
    <span className="pips" style={teamVars(color)} aria-label={`Momentum ${value} of ${cap}`}>
      {Array.from({ length: cap }, (_, i) => <span key={i} className={`pip ${i < value ? 'lit' : ''}`} />)}
    </span>
  )
}

// Where the ball and the first-down line were last drawn, per game: the strip slides from there.
const lastSpot = new Map<string, { ball: number; line: number }>()

/** Field drawn with Team A's goal on the left. The ball and the yellow line slide when they move. */
export function FieldBar({ setup, state }: { setup: GameSetup; state: GameState }) {
  const [a, b] = setup.teams
  const toX = (yard: number) => (state.possession === 0 ? yard : 100 - yard)
  const ball = toX(state.ballOn)
  const line = toX(Math.min(100, state.lineToGain))
  const [pos, setPos] = useState(() => lastSpot.get(setup.id) ?? { ball, line })
  useEffect(() => {
    lastSpot.set(setup.id, { ball, line })
    let id2 = 0
    const id1 = requestAnimationFrame(() => { id2 = requestAnimationFrame(() => setPos({ ball, line })) })
    return () => { cancelAnimationFrame(id1); cancelAnimationFrame(id2) }
  }, [setup.id, ball, line])
  return (
    <div className="field" aria-label="Field">
      <div className="endzone left" style={{ background: a.color, color: ink(a.color) }}>{a.short.slice(0, 1)}</div>
      <div className="turf">
        {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((y) => (
          <span key={y} className={`yardline ${y === 50 ? 'mid' : ''}`} style={{ left: `${y}%` }}>
            <small>{y <= 50 ? y : 100 - y}</small>
          </span>
        ))}
        {state.phase === 'regular' && state.lineToGain < 100 && (
          <span className="firstdown" style={{ left: `${pos.line}%` }} />
        )}
        <span className="scrimmage" style={{ left: `${pos.ball}%` }} />
        <span className="ball ball-shape" style={{ left: `${pos.ball}%` }} />
      </div>
      <div className="endzone right" style={{ background: b.color, color: ink(b.color) }}>{b.short.slice(0, 1)}</div>
    </div>
  )
}

export function DiePad({ value, onPick, label }: { value: number | null; onPick: (n: number) => void; label: string }) {
  return (
    <div className="diepad">
      <div className="label">{label}</div>
      <div className="dice">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <button key={n} className={`die ${value === n ? 'on' : ''}`} onClick={() => onPick(n)}>{n}</button>
        ))}
      </div>
    </div>
  )
}

/** Big number buttons for kids to answer a math question. */
export function NumberPad({ onPick, min = 0, max = 20 }: { onPick: (n: number) => void; min?: number; max?: number }) {
  const nums = Array.from({ length: max - min + 1 }, (_, i) => min + i)
  return (
    <div className="numpad">
      {nums.map((n) => (
        <button key={n} onClick={() => onPick(n)}>{n}</button>
      ))}
    </div>
  )
}

export function useTick(ms = 1000) {
  const [, set] = useState(0)
  useEffect(() => {
    const id = setInterval(() => set((x) => x + 1), ms)
    return () => clearInterval(id)
  }, [ms])
}

export const fmtClock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const teamColor = (setup: GameSetup, s: Side) => setup.teams[s].color

export const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`)

/** Save text as a CSV file (opens in Excel / Sheets / Numbers). */
export function download(name: string, text: string) {
  const blob = new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
