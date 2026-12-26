import { Key } from 'tonal'
import { buildChord } from './chords'
import type { ChordQualityId, DiatonicChord } from './model'

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii']

/** 从三和弦符号中解析根音与性质，如 "F#m" → { root: "F#", suffix: "m" } */
export function parseTriadSymbol(symbol: string): { root: string; qualityId: ChordQualityId } {
  const match = /^([A-G][#b]?)(.*)$/.exec(symbol)
  if (!match) throw new Error(`无法解析和弦符号：${symbol}`)
  const [, root, suffix] = match
  const qualityId: ChordQualityId =
    suffix === '' ? 'major' : suffix === 'm' ? 'minor' : suffix === 'dim' ? 'dim' : (suffix as ChordQualityId)
  return { root, qualityId }
}

function toDiatonicChord(symbol: string, degree: number): DiatonicChord {
  const { root, qualityId } = parseTriadSymbol(symbol)
  const selection = buildChord(root, qualityId)
  const roman =
    qualityId === 'major'
      ? ROMAN_UPPER[degree - 1]
      : `${ROMAN_LOWER[degree - 1]}${qualityId === 'dim' ? '°' : ''}`
  return {
    degree,
    roman,
    symbol: selection.symbol,
    root,
    qualityId,
    label: selection.label,
    selection,
  }
}

/** 大调调内七个三和弦：I ii iii IV V vi vii° */
export function buildDiatonicChords(major: string): DiatonicChord[] {
  const key = Key.majorKey(major)
  if (key.type !== 'major') throw new Error(`无法构造大调：${major}`)
  return key.triads.map((symbol, i) => toDiatonicChord(symbol, i + 1))
}

/** 关系自然小调的七个三和弦：i ii° III iv v VI VII */
export function buildMinorDiatonicChords(major: string): DiatonicChord[] {
  const minorRoot = Key.majorKey(major).minorRelative
  const key = Key.minorKey(minorRoot)
  return key.natural.triads.map((symbol, i) => toDiatonicChord(symbol, i + 1))
}

/** 关系小调名称，如 C → "A 小调" */
export function relativeMinorLabel(major: string): string {
  const minorRoot = Key.majorKey(major).minorRelative
  return `${minorRoot.replace(/#/g, '♯').replace(/b/g, '♭')} 小调`
}
