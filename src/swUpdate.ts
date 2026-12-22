// Keeps an installed app on the newest version. When a new version has been downloaded, the app reloads
// into it right away, unless a play is being entered (Huddle → dice), in which case it waits until that
// play is done. Saved games live in localStorage, so a reload never loses one.

import { registerSW } from 'virtual:pwa-register'

let busy = false
let waiting = false
let apply: ((reload?: boolean) => Promise<void>) | null = null

/** PlayFlow calls this while a play is being entered. */
export function setPlayInProgress(v: boolean): void {
  busy = v
  if (!v && waiting && apply) void apply(true)
}

export function startUpdates(): void {
  if (!('serviceWorker' in navigator)) return
  apply = registerSW({
    immediate: true,
    onNeedRefresh() {
      waiting = true
      if (!busy) void apply?.(true)
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return
      // look for a new version whenever the app comes back to the front, and once an hour while it's open
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void reg.update().catch(() => {})
      })
      setInterval(() => void reg.update().catch(() => {}), 60 * 60 * 1000)
    },
  })
}
