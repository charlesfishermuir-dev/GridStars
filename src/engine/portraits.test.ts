import { describe, expect, it } from 'vitest'
import { rookie } from '../rules/rookie-v0.3.1'
import config from '../portraits.json'
import { portraitFor, setPortraitsOn } from '../ui/Portrait'

const names = rookie.teams.flatMap((t) => t.players.map((p) => p.name))

describe('player portraits', () => {
  it('uses the placeholder set, turned on, by default', () => {
    expect(config).toEqual({ enabled: true, set: 'placeholder' })
  })

  it('the placeholder art covers exactly Everest, Brooks, Maddox, Abby and Noah; everyone else gets the position circle', () => {
    const withArt = names.filter((n) => portraitFor(n)).sort()
    expect(withArt).toEqual(['Abby Schiller', 'Brooks Muir', 'Everest Muir', 'Maddox Muir', 'Noah Schiller'])
    expect(portraitFor('Tre Kestrel')).toBeUndefined()
  })

  it('the Settings switch turns them all off on this device (and back on)', () => {
    setPortraitsOn(false)
    expect(names.some((n) => portraitFor(n))).toBe(false)
    setPortraitsOn(true)
    expect(portraitFor('Everest Muir')).toMatch(/everest-muir.*\.jpg$/)
  })
})
