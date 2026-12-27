import type { JSX } from 'react'

export type IconName =
  | 'play'
  | 'pause'
  | 'stop'
  | 'check'
  | 'lock'
  | 'arrowRight'
  | 'arrowLeft'
  | 'external'
  | 'clock'
  | 'sparkle'
  | 'refresh'
  | 'volume'
  | 'close'
  | 'book'
  | 'tool'
  | 'piano'
  | 'guitar'
  | 'fretboard'
  | 'chords'
  | 'circle'
  | 'ear'
  | 'metronome'
  | 'target'
  | 'chevronRight'
  | 'note'
  | 'user'

const PATHS: Record<IconName, JSX.Element> = {
  play: <path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="7" y="5.5" width="3.6" height="13" rx="1" fill="currentColor" stroke="none" />
      <rect x="13.4" y="5.5" width="3.6" height="13" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="1.8" fill="currentColor" stroke="none" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
  lock: (
    <>
      <rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  arrowRight: <path d="M4.5 12h15m-5.5-5.5L19.5 12 14 17.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  arrowLeft: <path d="M19.5 12h-15M10 6.5 4.5 12 10 17.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  external: <path d="M13.5 5.5h5v5M18.5 5.5 11 13M9 6.5H6.5a1.5 1.5 0 0 0-1.5 1.5v9.5A1.5 1.5 0 0 0 6.5 19H16a1.5 1.5 0 0 0 1.5-1.5V15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  sparkle: <path d="M12 3.5c.7 4.4 2.6 6.3 7 7-4.4.7-6.3 2.6-7 7-.7-4.4-2.6-6.3-7-7 4.4-.7 6.3-2.6 7-7Zm6.5 11c.3 1.8 1.1 2.6 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.4 2.7-1.2 3-3Z" fill="currentColor" stroke="none" />,
  refresh: <path d="M19 8.5A8 8 0 1 0 20 14M19 4.5v4.5h-4.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />,
  volume: (
    <>
      <path d="M4.5 9.5h3.2L12 6v12l-4.3-3.5H4.5v-5Z" fill="currentColor" stroke="none" />
      <path d="M15 9a4.2 4.2 0 0 1 0 6M17.6 6.4a7.8 7.8 0 0 1 0 11.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  book: (
    <>
      <path d="M4.5 5.5c2.8-.7 5.2-.3 7.5 1.2 2.3-1.5 4.7-1.9 7.5-1.2v12.4c-2.8-.7-5.2-.3-7.5 1.2-2.3-1.5-4.7-1.9-7.5-1.2V5.5Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 6.7v12.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </>
  ),
  tool: (
    <>
      <path d="M8.6 7.6V6.4A1.9 1.9 0 0 1 10.5 4.5h3A1.9 1.9 0 0 1 15.4 6.4v1.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <rect x="3.5" y="7.6" width="17" height="12" rx="3.1" fill="none" stroke="currentColor" strokeWidth="1.9" />
      <path d="M3.5 12.1h17" fill="none" stroke="currentColor" strokeWidth="1.9" />
      <rect x="10.2" y="10.9" width="3.6" height="2.4" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  piano: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.2 5.5v7.2M12 5.5v7.2M15.8 5.5v7.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9.4 5.5v4.2h1.4V5.5M13.2 5.5v4.2h1.4V5.5" fill="currentColor" stroke="none" />
    </>
  ),
  guitar: (
    <>
      <path d="M14.8 4.2 19.8 9.2M17.3 6.7l-5.8 5.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M11.5 12.5c-1.6-1.2-3.6-.8-4.8.4-1.1 1.1-1 2.1-1.7 2.8-.8.8-1.5 1-1.3 2.1.2 1.3 1.6 2.5 3 2.7 1.1.2 1.3-.5 2.1-1.3.7-.7 1.7-.6 2.8-1.7 1.2-1.2 1.6-3.2.4-4.8l-.5-.2Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="9.3" cy="15.4" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  fretboard: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M7.6 5v14M12 5v14M16.4 5v14" fill="none" stroke="currentColor" strokeWidth="1.3" opacity="0.7" />
      <path d="M3 8.5h18M3 12h18M3 15.5h18" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="9.8" cy="10.2" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="14.2" cy="13.8" r="1.05" fill="currentColor" stroke="none" />
    </>
  ),
  chords: (
    <>
      <circle cx="8" cy="8" r="3" fill="currentColor" stroke="none" />
      <circle cx="16" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="16" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 11v2" stroke="currentColor" strokeWidth="1.8" />
    </>
  ),
  circle: (
    <>
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="4.5" r="1.9" fill="currentColor" stroke="none" />
      <circle cx="18.6" cy="15.8" r="1.9" fill="currentColor" stroke="none" />
      <circle cx="5.4" cy="15.8" r="1.9" fill="currentColor" stroke="none" />
      <path d="M12 8.5V12l2.4 1.6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </>
  ),
  ear: (
    <>
      <path d="M7 10.5a5 5 0 1 1 10 0c0 2.5-1.6 3.4-2.6 4.5-.8.9-1 2-1.4 3a2 2 0 0 1-3.8.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M10 10.5a2 2 0 1 1 4 0c0 1.3-1.1 1.7-1.7 2.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  metronome: (
    <>
      <path d="M9.6 4.5h4.8L18.9 19H5.1L9.6 4.5Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 16.2 15.8 7.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="15.8" cy="7.4" r="1.45" fill="currentColor" stroke="none" />
      <path d="M8.1 16.2h7.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="4.3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  chevronRight: <path d="m9.5 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  note: (
    <>
      <path d="M9.5 17.5V6.5l9-2v11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <ellipse cx="7.2" cy="17.5" rx="2.7" ry="2.1" fill="currentColor" stroke="none" />
      <ellipse cx="16.2" cy="15.5" rx="2.7" ry="2.1" fill="currentColor" stroke="none" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.2" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5.2 19.5c.7-3.4 3.3-5.2 6.8-5.2s6.1 1.8 6.8 5.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
}

export interface IconProps {
  name: IconName
  size?: number | string
  className?: string
  strokeWidth?: number
}

export function Icon({ name, size = '1em', className, strokeWidth }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth ?? 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  )
}
