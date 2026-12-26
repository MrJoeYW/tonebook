import { ROLE_META } from '../music/roles'
import type { RoleMeta } from '../music/roles'
import { noteValue } from '../music/rhythm'
import type { NoteValueId } from '../music/rhythm'

/** 每种时值对应的积木配色（沿用全站的角色色板） */
export function noteTone(id: NoteValueId): RoleMeta {
  const def = noteValue(id)
  if (def.rest) return ROLE_META.nonChord
  switch (id) {
    case 'whole':
      return ROLE_META.seventh
    case 'dottedHalf':
    case 'half':
      return ROLE_META.third
    case 'dottedQuarter':
    case 'quarter':
      return ROLE_META.root
    case 'dottedEighth':
    case 'eighth':
      return ROLE_META.fifth
    default:
      return ROLE_META.extension
  }
}

const FLAGS: Partial<Record<NoteValueId, number>> = {
  eighth: 1,
  dottedEighth: 1,
  tripletEighth: 1,
  sixteenth: 2,
}

const FILLED: ReadonlySet<NoteValueId> = new Set([
  'quarter',
  'dottedQuarter',
  'eighth',
  'dottedEighth',
  'sixteenth',
  'tripletEighth',
])

export interface NoteGlyphProps {
  value: NoteValueId
  size?: number
  className?: string
}

/**
 * 用简单 SVG 画出音符 / 休止符图形，避免依赖系统字体里的音乐符号。
 * 休止符显示为一个带“休”字的虚线小方块。
 */
export function NoteGlyph({ value, size = 28, className }: NoteGlyphProps) {
  const def = noteValue(value)
  const cls = `note-glyph ${className ?? ''}`.trim()

  if (def.rest) {
    return (
      <svg className={cls} width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" focusable="false">
        <rect x="6.5" y="9" width="15" height="10" rx="3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeDasharray="2.6 2" />
        <text x="14" y="14.4" textAnchor="middle" dominantBaseline="central" fontSize="9.5" fontWeight="700" fill="currentColor">
          休
        </text>
      </svg>
    )
  }

  const whole = value === 'whole'
  const filled = FILLED.has(value)
  const stemmed = !whole
  const flags = FLAGS[value] ?? 0

  return (
    <svg className={cls} width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <ellipse
        cx="11.6"
        cy="19.4"
        rx={whole ? 6.8 : 5.7}
        ry="4.2"
        transform="rotate(-20 11.6 19.4)"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={filled ? 0 : 1.9}
      />
      {stemmed && <line x1="16.4" y1="18.2" x2="16.4" y2="4.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />}
      {flags >= 1 && (
        <path d="M16.4 4.8 C 20.6 6.4, 22.6 9.3, 20.8 12.7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      )}
      {flags >= 2 && (
        <path d="M16.4 8.4 C 20.6 10, 22.6 12.9, 20.8 16.3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      )}
      {def.dotted && <circle cx="20.4" cy="20.2" r="1.6" fill="currentColor" />}
      {value === 'tripletEighth' && (
        <text x="22" y="17.6" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="currentColor">
          3
        </text>
      )}
    </svg>
  )
}
