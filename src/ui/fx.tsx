// The "TV broadcast" look: team colors, the 3D die, banners, confetti, toasts and the screen shake.
// Looks only: nothing here reads or changes the rules, the math or the saved game.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { sfx, unlockAudio } from './sound'

// ---------- motion ----------

export const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Tap anywhere to skip: any tap finishes every running (non-looping) animation at once,
 * and tells the JS-driven ones (die, count-up) to jump to the end.
 */
export function installTapToSkip(): void {
  window.addEventListener('pointerdown', () => {
    unlockAudio()
    const list = typeof document.getAnimations === 'function' ? document.getAnimations() : []
    for (const a of list) {
      const t = a.effect?.getComputedTiming()
      if (!t || t.iterations === Infinity || a.playState !== 'running') continue
      try { a.finish() } catch { /* ignore */ }
    }
    window.dispatchEvent(new Event('gs-skip'))
  }, { capture: true })
}

function useSkip(fn: () => void) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    const h = () => ref.current()
    window.addEventListener('gs-skip', h)
    return () => window.removeEventListener('gs-skip', h)
  }, [])
}

/** A small shake of the whole screen (doubles). Skipped with reduce motion. */
export function shakeScreen(): void {
  if (reducedMotion()) return
  const el = document.querySelector('main')
  el?.animate?.(
    [
      { transform: 'translate(0,0)' }, { transform: 'translate(-7px,3px)' }, { transform: 'translate(6px,-3px)' },
      { transform: 'translate(-5px,-2px)' }, { transform: 'translate(4px,2px)' }, { transform: 'translate(0,0)' },
    ],
    { duration: 450, easing: 'ease-out' },
  )
}

// ---------- team colors ----------

function rgbOf(hex: string): [number, number, number] {
  let h = (hex || '').replace('#', '').trim()
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h.slice(0, 6), 16)
  if (Number.isNaN(n) || h.length < 6) return [255, 210, 63]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const lum = ([r, g, b]: [number, number, number]) => {
  const f = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const hex = ([r, g, b]: [number, number, number]) => '#' + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** The team color, lightened just enough to read as text on the dark stadium. */
export function tc(color: string): string {
  const c = rgbOf(color)
  for (let t = 0; t <= 1; t += 0.05) {
    const m = mix(c, [255, 255, 255], t)
    if (lum(m) >= 0.3) return hex(m)
  }
  return '#ffffff'
}
/** Black or white text, whichever reads better on a team-color fill. */
export const ink = (color: string) => (lum(rgbOf(color)) > 0.35 ? '#141414' : '#ffffff')
export const rgba = (color: string, a: number) => `rgba(${rgbOf(color).join(',')},${a})`

/** CSS variables for one team: border, fill, text and glow all follow the team color. */
export function teamVars(color: string): CSSProperties {
  return {
    '--team': color,
    '--team-text': tc(color),
    '--team-ink': ink(color),
    '--team-soft': rgba(color, 0.22),
    '--team-glow': rgba(tc(color), 0.65),
  } as CSSProperties
}

// ---------- count-up number ----------

export function CountUp({ from, to, ms = 800 }: { from: number; to: number; ms?: number }) {
  const [v, setV] = useState(reducedMotion() ? to : from)
  const done = useRef(false)
  useSkip(() => { done.current = true; setV(to) })
  useEffect(() => {
    if (reducedMotion()) { setV(to); return }
    done.current = false
    const start = performance.now()
    let id = 0
    const step = (now: number) => {
      if (done.current) return
      const k = Math.min(1, (now - start) / ms)
      setV(Math.round(from + (to - from) * (1 - (1 - k) ** 3)))
      if (k < 1) id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [from, to, ms])
  return <>{v}</>
}

// ---------- the 3D die ----------

const PIPS: Record<number, number[]> = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }
// Which way to turn the cube so a face points at you (1 front, 2 right, 3 top, 4 bottom, 5 left, 6 back).
const FACE_TURN: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }

function Face({ n }: { n: number }) {
  return (
    <div className={`d3-face f${n}`}>
      {Array.from({ length: 9 }, (_, i) => <span key={i} className={PIPS[n].includes(i + 1) ? 'pip-on' : ''} />)}
    </div>
  )
}

/** A die that tumbles for about a second and lands on `value`. Tap to skip; reduce motion lands at once. */
export function Die3D({ value, color, onLanded, size = 64 }: { value: number; color: string; onLanded?: () => void; size?: number }) {
  const cube = useRef<HTMLDivElement>(null)
  const hop = useRef<HTMLDivElement>(null)
  const landed = useRef(onLanded)
  landed.current = onLanded
  const [rx, ry] = FACE_TURN[value] ?? [0, 0]
  useEffect(() => {
    const el = cube.current
    if (reducedMotion() || !el?.animate) { landed.current?.(); return }
    sfx('dice')
    const spinX = 720 + (value % 2 ? 360 : 0)
    const spinY = 720
    const a = el.animate(
      [
        { transform: `rotateX(${rx + spinX}deg) rotateY(${ry - spinY}deg)` },
        { transform: `rotateX(${rx + spinX / 3}deg) rotateY(${ry - spinY / 4}deg)`, offset: 0.6 },
        { transform: `rotateX(${rx}deg) rotateY(${ry}deg)` },
      ],
      { duration: 1000, easing: 'cubic-bezier(.15,.6,.3,1)' },
    )
    hop.current?.animate?.(
      [
        { transform: 'translateY(-34px)' }, { transform: 'translateY(0)', offset: 0.35 },
        { transform: 'translateY(-14px)', offset: 0.55 }, { transform: 'translateY(0)', offset: 0.75 },
        { transform: 'translateY(-4px)', offset: 0.87 }, { transform: 'translateY(0)' },
      ],
      { duration: 1000, easing: 'ease-in' },
    )
    a.onfinish = () => landed.current?.()
    return () => a.cancel()
  }, [value, rx, ry])
  return (
    <div className="d3" style={{ ...teamVars(color), '--d3': `${size}px` } as CSSProperties} aria-label={`Die: ${value}`}>
      <div className="d3-hop" ref={hop}>
        <div className="d3-cube" ref={cube} style={{ transform: `rotateX(${rx}deg) rotateY(${ry}deg)` }}>
          {[1, 2, 3, 4, 5, 6].map((n) => <Face key={n} n={n} />)}
        </div>
      </div>
    </div>
  )
}

// ---------- confetti, banners, toasts ----------

export function Confetti({ color, count = 70 }: { color: string; count?: number }) {
  const [bits] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.5,
      dur: 1.6 + Math.random() * 0.9,
      rot: Math.random() * 720 - 360,
      drift: Math.random() * 80 - 40,
      c: i % 4 === 0 ? '#ffffff' : i % 2 ? color : tc(color),
      w: 6 + Math.random() * 6,
    })))
  if (reducedMotion()) return null
  return (
    <div className="confetti" aria-hidden>
      {bits.map((b, i) => (
        <span key={i} style={{
          left: `${b.left}%`, background: b.c, width: b.w, height: b.w * 0.45,
          animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`,
          '--rot': `${b.rot}deg`, '--drift': `${b.drift}px`,
        } as CSSProperties} />
      ))}
    </div>
  )
}

/** A full-width banner across the middle of the screen (≤ 2.6 s, tap to skip). */
export function Banner({ text, sub, color, confetti, onDone }: {
  text: string; sub?: string; color: string; confetti?: boolean; onDone: () => void
}) {
  return (
    <div className="banner-wrap" onClick={onDone} role="status">
      {confetti && <Confetti color={color} />}
      <div className="banner" style={teamVars(color)} onAnimationEnd={(e) => e.target === e.currentTarget && onDone()}>
        <div className="banner-text">{text}</div>
        {sub && <div className="banner-sub">{sub}</div>}
      </div>
    </div>
  )
}

export function Toast({ children, color, className = '' }: { children: ReactNode; color: string; className?: string }) {
  const [on, setOn] = useState(true)
  if (!on) return null
  return (
    <div className={`toast ${className}`} style={teamVars(color)} onAnimationEnd={(e) => e.target === e.currentTarget && setOn(false)} role="status">
      {children}
    </div>
  )
}

/** Text from the engine without emoji (e.g. award titles): the interface uses words, not emoji. */
export const plainText = (s: string) =>
  s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]\u{FE0F}?\s*/gu, '').trim()
