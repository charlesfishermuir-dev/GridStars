import type { CardUse, SideParts } from './types'

/** How a playmaker's number is shown. Display only: the play math (SideParts) is unchanged. */
export interface ShownPick {
  /** the rating name shown next to the Player ("YAC", "RUN"), when it isn't the call's own number */
  key?: string
  /** the number shown for the Player */
  rating: number
  /** what's left to show on the card's own line (WR Reverse's YAC moves onto the carrier) */
  card: number
}

/**
 * WR Reverse: the carrier's YAC is added as the card's bonus. It's shown on the carrier
 * ("Tre Kestrel YAC +2") and taken off the card's line, so the parts still add up to the total.
 * A carrier with a RUN number too (Rio Banks in old games) shows both: "RUN + YAC +3".
 * RB Screen: the target already uses his RUN number (pick.key), so it's labelled RUN.
 */
export function shownPick(parts: SideParts, card?: CardUse | null): ShownPick {
  if (card?.status === 'worked' && card.cardId === 'wr-reverse') {
    const yac = card.bonus
    const run = parts.pick.rating
    return { key: run ? 'RUN + YAC' : 'YAC', rating: run + yac, card: parts.card - yac }
  }
  return { key: parts.pick.key, rating: parts.pick.rating, card: parts.card }
}

const sgn = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`)

/** "Tre Kestrel YAC +2", "Brooks Muir RUN +3", "Theo Brandt +2" */
export function pickLabel(parts: SideParts, card?: CardUse | null, name = parts.pick.name): string {
  const s = shownPick(parts, card)
  return `${name}${s.key ? ` ${s.key}` : ''} ${sgn(s.rating)}`
}
