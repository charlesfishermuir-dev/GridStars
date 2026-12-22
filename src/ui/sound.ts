// Sound effects, made in the browser with Web Audio (no files, nothing downloaded). OFF by default.

export type Sfx = 'dice' | 'cheer' | 'whistle' | 'ohhh'

let on = false
let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  return ctx
}

export function setSoundOn(v: boolean): void {
  on = v
  if (v) audio()
}

/** Phones only allow sound after a tap: wake the audio up on the next tap. */
export function unlockAudio(): void {
  if (on) audio()
}

function noise(c: AudioContext, seconds: number): AudioBufferSourceNode {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  return src
}

function env(c: AudioContext, t0: number, peak: number, attack: number, hold: number, release: number): GainNode {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack)
  g.gain.setValueAtTime(peak, t0 + attack + hold)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + release)
  return g
}

export function sfx(name: Sfx): void {
  if (!on) return
  const c = audio()
  if (!c) return
  try {
    const t = c.currentTime + 0.01
    const out = c.createGain()
    out.gain.value = 0.5
    out.connect(c.destination)

    if (name === 'dice') {
      // A handful of clicks: plastic on a table.
      for (let i = 0; i < 9; i++) {
        const at = t + i * 0.06 + Math.random() * 0.04
        const n = noise(c, 0.05)
        const bp = c.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.value = 2500 + Math.random() * 2500
        bp.Q.value = 3
        const g = env(c, at, 0.6 - i * 0.05, 0.002, 0.005, 0.035)
        n.connect(bp).connect(g).connect(out)
        n.start(at)
        n.stop(at + 0.06)
      }
    } else if (name === 'whistle') {
      // A referee's whistle: a high tone with a fast trill.
      const o = c.createOscillator()
      o.frequency.value = 2900
      const lfo = c.createOscillator()
      lfo.frequency.value = 32
      const depth = c.createGain()
      depth.gain.value = 140
      lfo.connect(depth).connect(o.frequency)
      const g = env(c, t, 0.22, 0.02, 0.38, 0.1)
      o.connect(g).connect(out)
      o.start(t); lfo.start(t)
      o.stop(t + 0.55); lfo.stop(t + 0.55)
    } else if (name === 'cheer') {
      // A crowd roar: filtered noise that swells and fades.
      const n = noise(c, 2.6)
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 1100
      bp.Q.value = 0.6
      const g = env(c, t, 0.9, 0.35, 0.9, 1.2)
      n.connect(bp).connect(g).connect(out)
      n.start(t)
      n.stop(t + 2.6)
    } else if (name === 'ohhh') {
      // A crowd "ohhh": a few low voices sliding down together.
      for (const f of [190, 230, 260, 310]) {
        const o = c.createOscillator()
        o.type = 'sawtooth'
        o.frequency.setValueAtTime(f * (1 + Math.random() * 0.03), t)
        o.frequency.exponentialRampToValueAtTime(f * 0.78, t + 1.2)
        const lp = c.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.value = 650
        const g = env(c, t, 0.12, 0.15, 0.55, 0.6)
        o.connect(lp).connect(g).connect(out)
        o.start(t)
        o.stop(t + 1.35)
      }
    }
  } catch {
    /* sound is optional */
  }
}
