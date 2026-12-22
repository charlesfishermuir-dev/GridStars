// A play card drawn like the printed Rookie cards: portrait, team-color frame, name at the top,
// Momentum cost coin, what calls it fits, rules text at the bottom.

import { useEffect } from 'react'
import type { Card } from '../rules/types'
import { CallIcon } from './icons'
import { teamVars } from './fx'

export function PlayCard({ card, color, size = 'small', selected = false, dim = false, onClick, label }: {
  card: Card; color: string; size?: 'small' | 'large'; selected?: boolean; dim?: boolean
  onClick?: () => void
  /** screen-reader text for the tap (e.g. "Enlarge") */
  label?: string
}) {
  const body = (
    <>
      <div className="pc-top">
        <span className="pc-name">{card.name}</span>
        <span className={`coin ${card.cost ? '' : 'free'}`} aria-label={`Momentum cost ${card.cost}`}>{card.cost}</span>
      </div>
      <div className="pc-side">{card.side === 'offense' ? 'Offense' : 'Defense'} card</div>
      <div className="pc-art" aria-hidden>
        {card.useWith.slice(0, 2).map((c) => <CallIcon key={c} call={c} />)}
      </div>
      <div className="pc-fits">
        {card.useWith.map((c) => <span key={c} className="pc-fit">{c}</span>)}
      </div>
      <div className="pc-text">{card.text}</div>
    </>
  )
  const cls = `pcard pcard-${size} ${card.side} ${selected ? 'on' : ''} ${dim ? 'offside' : ''}`
  return onClick
    ? <button className={cls} style={teamVars(color)} onClick={onClick} aria-label={label ? `${card.name}: ${label}` : undefined} aria-pressed={selected}>{body}</button>
    : <div className={cls} style={teamVars(color)}>{body}</div>
}

/** One card, enlarged over the screen. Tap outside (or Close) to put it back. */
export function CardZoom({ card, color, onClose, onPlay, playLabel = 'Play this card' }: {
  card: Card; color: string; onClose: () => void; onPlay?: () => void; playLabel?: string
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="zoom-wrap" onClick={onClose} role="dialog" aria-label={card.name}>
      <div className="zoom-inner" onClick={(e) => e.stopPropagation()}>
        <PlayCard card={card} color={color} size="large" />
        <div className="row">
          <button className="big" onClick={onClose}>Close</button>
          {onPlay && <button className="big primary" onClick={() => { onPlay(); onClose() }}>{playLabel}</button>}
        </div>
      </div>
    </div>
  )
}
