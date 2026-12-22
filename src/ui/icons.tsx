// One small set of bold line icons, drawn inline (no image files, no icon font, no emoji).
// They use the text color, so they follow the team color of whatever they sit in.

import type { ReactNode } from 'react'

function Icon({ children, size = 34, label }: { children: ReactNode; size?: number; label?: string }) {
  return (
    <svg
      className="icon" width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor"
      strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
    >
      {children}
    </svg>
  )
}

/** RUN: a runner in stride */
export const RunIcon = () => (
  <Icon>
    <circle cx="20" cy="5.5" r="2.6" />
    <path d="M18.5 10 L15 18.5" />
    <path d="M12 12.5 L17.5 10.5 L22.5 14" />
    <path d="M15 18.5 L20.5 22.5 L19 28.5" />
    <path d="M15 18.5 L11 23.5 L5.5 24" />
  </Icon>
)

/** SHORT: a short, straight arrow */
export const ShortIcon = () => (
  <Icon>
    <path d="M7 16 H23" />
    <path d="M17.5 10.5 L23 16 L17.5 21.5" />
  </Icon>
)

/** DEEP: a long arcing arrow */
export const DeepIcon = () => (
  <Icon>
    <path d="M4 27 Q 11 4 27 10" />
    <path d="M21 6.5 L27 10 L22.5 15" />
  </Icon>
)

/** RUN STOP: a brick wall */
export const WallIcon = () => (
  <Icon>
    <rect x="4.5" y="8" width="23" height="17" rx="1.5" />
    <path d="M4.5 16.5 H27.5" />
    <path d="M16 8 V16.5" />
    <path d="M10.5 16.5 V25 M21.5 16.5 V25" />
  </Icon>
)

/** COVER: a shield */
export const ShieldIcon = () => (
  <Icon>
    <path d="M16 3.5 L26 7.5 V15 C26 21.5 21.5 25.8 16 28.5 C10.5 25.8 6 21.5 6 15 V7.5 Z" />
  </Icon>
)

/** BLITZ: a lightning bolt */
export const BoltIcon = () => (
  <Icon>
    <path d="M18.5 3 L8 18 H15.5 L13.5 29 L24 13.5 H16.5 Z" />
  </Icon>
)

export function CallIcon({ call }: { call: string }) {
  switch (call) {
    case 'RUN': return <RunIcon />
    case 'SHORT': return <ShortIcon />
    case 'DEEP': return <DeepIcon />
    case 'RUN STOP': return <WallIcon />
    case 'COVER': return <ShieldIcon />
    case 'BLITZ': return <BoltIcon />
    default: return null
  }
}

/** The scoreboard's mute button: a speaker with sound waves, or crossed out. */
export const SpeakerIcon = ({ on }: { on: boolean }) => (
  <Icon size={24}>
    <path d="M5 12.5 H10 L16 7.5 V24.5 L10 19.5 H5 Z" />
    {on
      ? <><path d="M20.5 12.5 Q23 16 20.5 19.5" /><path d="M23.5 9 Q28.5 16 23.5 23" /></>
      : <><path d="M21 12.5 L28 19.5" /><path d="M28 12.5 L21 19.5" /></>}
  </Icon>
)
