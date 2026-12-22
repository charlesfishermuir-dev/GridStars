// Small round card-art portraits. Which set of art (and whether to show it) comes from src/portraits.json;
// each device can also turn portraits off in Settings. Players without art show their position in a team-color circle.
// The images are bundled with the app, so they work offline and nothing is loaded from anywhere else.

import config from '../portraits.json'
import { ink } from './fx'

const files = import.meta.glob('../assets/portraits/*/*.{png,jpg,jpeg,webp}', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>

const slug = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** set name → player slug → image url */
const sets: Record<string, Record<string, string>> = {}
for (const [path, url] of Object.entries(files)) {
  const [set, file] = path.split('/').slice(-2)
  ;(sets[set] ??= {})[slug(file.replace(/\.[^.]+$/, ''))] = url
}

let deviceOn = true
/** The Settings switch on this device. */
export const setPortraitsOn = (v: boolean) => { deviceOn = v }

export function portraitFor(name: string): string | undefined {
  if (!config.enabled || !deviceOn) return undefined
  return sets[config.set]?.[slug(name)]
}

export function Portrait({ name, slot, color, size = 40 }: { name: string; slot: string; color: string; size?: number }) {
  const url = portraitFor(name)
  if (url) {
    // The position rides on a small tag in the corner, so it still shows next to the art.
    return (
      <span className="portrait-art" style={{ width: size, height: size }}>
        <img
          className="portrait" src={url} alt="" width={size} height={size} loading="lazy" decoding="async"
          style={{ borderColor: color }}
        />
        {size >= 32 && <span className="portrait-tag" style={{ background: color, color: ink(color) }}>{slot}</span>}
      </span>
    )
  }
  return (
    <span
      className="portrait portrait-slot" aria-hidden
      style={{ width: size, height: size, background: color, color: ink(color), borderColor: color, fontSize: Math.max(10, size * 0.36) }}
    >
      {slot}
    </span>
  )
}
