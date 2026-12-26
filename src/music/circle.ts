import { Key } from 'tonal'
import { prettyNote } from './pitch'

/** 五度圈顺时针顺序（从 12 点钟方向开始），第 7 个位置是等音调 F♯ / G♭ */
export const CIRCLE_MAJORS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'] as const

export const SHARPS_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'] as const
export const FLATS_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'] as const

const FIFTHS_BY_MAJOR: Record<string, number> = {
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
  'F#': 6,
  Gb: -6,
  Db: -5,
  Ab: -4,
  Eb: -3,
  Bb: -2,
  F: -1,
}

export interface KeySignatureInfo {
  /** 大调主音拼写，如 "G"、"Eb"、"F#"、"Gb" */
  major: string
  majorPretty: string
  /** 关系小调主音，如 "E"、"C"、"D#" */
  minorRoot: string
  minorRootPretty: string
  /** 关系小调符号，如 "Em" */
  minorSymbol: string
  /** 关系小调名称，如 "E 小调" */
  minorLabel: string
  /** 调号升降号数量：正数为升号，负数为降号，-6..+6 */
  fifths: number
  /** 在五度圈上的位置 0-11（C = 0，顺时针递增） */
  index: number
  accidentalType: 'none' | 'sharp' | 'flat'
  accidentalCount: number
  /** 按调号顺序排列的升降音，如 ["F#", "C#"] */
  accidentals: string[]
  /** 中文调号描述，如 "2 个升号（F♯、C♯）" */
  signatureZh: string
  /** 紧凑调号标记，如 "0"、"1♯"、"3♭" */
  shortSignature: string
  /** 等音调大调，如 F# ↔ Gb */
  enharmonic?: string
}

function buildKeyInfo(major: string, fifths: number): KeySignatureInfo {
  const minorRoot = Key.majorKey(major).minorRelative
  const accidentalType: KeySignatureInfo['accidentalType'] = fifths > 0 ? 'sharp' : fifths < 0 ? 'flat' : 'none'
  const count = Math.abs(fifths)
  const accidentals =
    fifths > 0
      ? SHARPS_ORDER.slice(0, fifths).map((n) => `${n}#`)
      : fifths < 0
        ? FLATS_ORDER.slice(0, count).map((n) => `${n}b`)
        : []
  const word = accidentalType === 'sharp' ? '升号' : '降号'
  const signatureZh =
    count === 0 ? '无升降号' : `${count} 个${word}（${accidentals.map(prettyNote).join('、')}）`
  const shortSignature = count === 0 ? '0' : `${count}${accidentalType === 'sharp' ? '♯' : '♭'}`

  return {
    major,
    majorPretty: prettyNote(major),
    minorRoot,
    minorRootPretty: prettyNote(minorRoot),
    minorSymbol: `${prettyNote(minorRoot)}m`,
    minorLabel: `${prettyNote(minorRoot)} 小调`,
    fifths,
    index: ((fifths % 12) + 12) % 12,
    accidentalType,
    accidentalCount: count,
    accidentals,
    signatureZh,
    shortSignature,
    enharmonic: major === 'F#' ? 'Gb' : major === 'Gb' ? 'F#' : undefined,
  }
}

/** 根据大调主音拼写获取完整的调号信息 */
export function keyInfo(major: string): KeySignatureInfo {
  const fifths = FIFTHS_BY_MAJOR[major]
  if (fifths === undefined) throw new Error(`未知的调：${major}`)
  return buildKeyInfo(major, fifths)
}

/** 把任意整数五度数规范到 -6..+6（-6 视为 G♭，+6 视为 F♯） */
export function normalizeFifths(fifths: number): number {
  let f = ((fifths % 12) + 12) % 12
  if (f > 6) f -= 12
  return f
}

/** 五度位置转主音拼写：+1 = G，-1 = F，-6 = Gb，+6 = F# */
export function fifthsToMajor(fifths: number): string {
  const f = normalizeFifths(fifths)
  if (f === -6) return 'Gb'
  const entry = Object.entries(FIFTHS_BY_MAJOR).find(([, v]) => v === f)
  if (!entry) throw new Error(`无法转换五度位置：${fifths}`)
  return entry[0]
}

export function keyInfoFromFifths(fifths: number): KeySignatureInfo {
  const f = normalizeFifths(fifths)
  const major = fifthsToMajor(f)
  return buildKeyInfo(major, f)
}

/**
 * 五度圈相邻调：
 * - 顺时针一步：上行纯五度，属调（V 级），调号多一个升号 / 少一个降号
 * - 逆时针一步：上行纯四度，下属调（IV 级），调号多一个降号 / 少一个升号
 */
export function neighborKeys(major: string): {
  clockwise: KeySignatureInfo
  counterClockwise: KeySignatureInfo
} {
  const info = keyInfo(major)
  return {
    clockwise: keyInfoFromFifths(info.fifths + 1),
    counterClockwise: keyInfoFromFifths(info.fifths - 1),
  }
}

export interface CircleSlot {
  index: number
  major: string
  majorAlt?: string
  /** 圆盘上的大调标签，如 "C"、"F♯/G♭" */
  majorLabel: string
  /** 圆盘内圈的关系小调标签，如 "Am"、"D♯m/E♭m" */
  minorLabel: string
  shortSignature: string
  fifths: number
}

/** 圆盘 12 个位置的展示数据（顺时针） */
export const CIRCLE_SLOTS: CircleSlot[] = CIRCLE_MAJORS.map((major, index) => {
  const info = keyInfo(major)
  const alt = index === 6 ? keyInfo('Gb') : undefined
  return {
    index,
    major,
    majorAlt: alt?.major,
    majorLabel: alt ? `${info.majorPretty}/${alt.majorPretty}` : info.majorPretty,
    minorLabel: alt ? `${info.minorSymbol}/${alt.minorSymbol}` : info.minorSymbol,
    shortSignature: info.shortSignature,
    fifths: info.fifths,
  }
})

/** 常用大调列表（五度圈顺序：先升号方向，再降号方向） */
export const COMMON_KEYS = ['C', 'G', 'D', 'A', 'E', 'F#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'B'] as const

/** 供选择器使用的 12 个根音（混合常见拼写） */
export const ROOT_CHOICES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const

export function isMinorView(view: string): view is 'minor' {
  return view === 'minor'
}
