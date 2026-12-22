// Stars from ratings, the way the printed cards work them out (rule numbers in the rules file).

import { STAR_RULE } from '../rules/rookie-v0.3.1'
import type { Player } from '../rules/types'

/** Call ratings in full, extras at half, +1 for a named Pro ability. */
export function starScore(pl: Pick<Player, 'ratings' | 'pro'>): number {
  let score = pl.pro ? STAR_RULE.proBonus : 0
  for (const [k, v] of Object.entries(pl.ratings)) {
    if (!v) continue
    if (STAR_RULE.calls.includes(k as never)) score += v
    else if (STAR_RULE.extras.includes(k as never)) score += v * STAR_RULE.extraWeight
  }
  return score
}

/** 0–1.5 = 1★, 2–3 = 2★, 3.5–4.5 = 3★, 5–6 = 4★, 6.5+ = 5★ */
export function starsFromScore(score: number): number {
  const i = STAR_RULE.bands.findIndex((max) => score <= max)
  return i === -1 ? STAR_RULE.max : STAR_RULE.min + i
}

export const starsFor = (pl: Pick<Player, 'ratings' | 'pro'>): number => starsFromScore(starScore(pl))

/** Keep typed-in Stars inside 1–5. */
export const clampStars = (n: number): number => Math.min(STAR_RULE.max, Math.max(STAR_RULE.min, Math.round(n) || STAR_RULE.min))
