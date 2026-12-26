/**
 * 节奏篇的乐理数据层：音符时值、拍号、强弱规律、节奏型与 BPM 换算。
 * 本文件只做纯计算，不依赖 DOM、React 或音频。
 */

const EPSILON = 1e-6

/* ------------------------------------------------------------------ */
/* 音符时值                                                            */
/* ------------------------------------------------------------------ */

export type NoteValueId =
  | 'whole'
  | 'dottedHalf'
  | 'half'
  | 'dottedQuarter'
  | 'quarter'
  | 'dottedEighth'
  | 'eighth'
  | 'sixteenth'
  | 'tripletEighth'
  | 'wholeRest'
  | 'halfRest'
  | 'quarterRest'
  | 'eighthRest'

export interface NoteValueDef {
  id: NoteValueId
  /** 中文全名，如“附点四分音符” */
  zh: string
  /** 短名，用于按钮与积木，如“附点四分” */
  short: string
  /** 时值，以四分音符 = 1 拍计 */
  beats: number
  /** 是否休止符（只占时间，不发声） */
  rest: boolean
  /** 是否带附点（时值为原时值的 1.5 倍） */
  dotted: boolean
}

const NOTE_VALUE_LIST: NoteValueDef[] = [
  { id: 'whole', zh: '全音符', short: '全音符', beats: 4, rest: false, dotted: false },
  { id: 'dottedHalf', zh: '附点二分音符', short: '附点二分', beats: 3, rest: false, dotted: true },
  { id: 'half', zh: '二分音符', short: '二分音符', beats: 2, rest: false, dotted: false },
  { id: 'dottedQuarter', zh: '附点四分音符', short: '附点四分', beats: 1.5, rest: false, dotted: true },
  { id: 'quarter', zh: '四分音符', short: '四分音符', beats: 1, rest: false, dotted: false },
  { id: 'dottedEighth', zh: '附点八分音符', short: '附点八分', beats: 0.75, rest: false, dotted: true },
  { id: 'eighth', zh: '八分音符', short: '八分音符', beats: 0.5, rest: false, dotted: false },
  { id: 'sixteenth', zh: '十六分音符', short: '十六分', beats: 0.25, rest: false, dotted: false },
  { id: 'tripletEighth', zh: '八分三连音', short: '三连音', beats: 1 / 3, rest: false, dotted: false },
  { id: 'wholeRest', zh: '全休止符', short: '全休止', beats: 4, rest: true, dotted: false },
  { id: 'halfRest', zh: '二分休止符', short: '二分休止', beats: 2, rest: true, dotted: false },
  { id: 'quarterRest', zh: '四分休止符', short: '四分休止', beats: 1, rest: true, dotted: false },
  { id: 'eighthRest', zh: '八分休止符', short: '八分休止', beats: 0.5, rest: true, dotted: false },
]

export const NOTE_VALUES: Record<NoteValueId, NoteValueDef> = Object.fromEntries(
  NOTE_VALUE_LIST.map((def) => [def.id, def]),
) as Record<NoteValueId, NoteValueDef>

export const NOTE_VALUE_IDS: NoteValueId[] = NOTE_VALUE_LIST.map((def) => def.id)

export function isNoteValueId(value: unknown): value is NoteValueId {
  return typeof value === 'string' && value in NOTE_VALUES
}

export function noteValue(id: NoteValueId): NoteValueDef {
  return NOTE_VALUES[id]
}

/** 把拍数格式化成友好文字：1 → “1 拍”，0.5 → “½ 拍”，1.5 → “1½ 拍”，3.5 → “3½ 拍” */
export function formatBeats(beats: number): string {
  const sign = beats < 0 ? '-' : ''
  const abs = Math.abs(beats)
  const whole = Math.floor(abs + EPSILON)
  const frac = abs - whole
  const prefix = whole > 0 ? `${whole}` : ''
  const fraction = (glyph: string) => `${sign}${prefix}${glyph} 拍`

  if (frac < EPSILON) return `${sign}${prefix || '0'} 拍`
  if (Math.abs(frac - 0.25) < EPSILON) return fraction('¼')
  if (Math.abs(frac - 1 / 3) < EPSILON) return fraction('⅓')
  if (Math.abs(frac - 0.5) < EPSILON) return fraction('½')
  if (Math.abs(frac - 2 / 3) < EPSILON) return fraction('⅔')
  if (Math.abs(frac - 0.75) < EPSILON) return fraction('¾')
  return `${sign}${Math.round(abs * 100) / 100} 拍`
}

/* ------------------------------------------------------------------ */
/* 拍号与强弱规律                                                      */
/* ------------------------------------------------------------------ */

export type TimeSignatureId = '2/4' | '3/4' | '4/4' | '6/8'
export type Accent = 'strong' | 'medium' | 'weak'

export interface TimeSignatureDef {
  id: TimeSignatureId
  numerator: number
  denominator: number
  /** 读法，如“四四拍” */
  name: string
  /** 一句话解释 */
  summary: string
  /** 每小节总时值，以四分音符 = 1 拍计 */
  beatsPerBar: number
  /** 每一下“哒”声的时值：2/4、3/4、4/4 为 1 拍；6/8 为半个四分音符（一个八分音符） */
  pulseBeats: number
  /** 每小节有几下“哒”声（pulse 数量） */
  pulsesPerBar: number
  /** 每一下的强弱：strong = 强，medium = 次强，weak = 弱 */
  accents: Accent[]
  /** 大拍分组：2/4 → [2]；3/4 → [3]；4/4 → [4]；6/8 → [3, 3] */
  groups: number[]
  /** 强弱规律的文字，如“强 · 弱 · 次强 · 弱” */
  accentText: string
}

const TIME_SIGNATURE_LIST: TimeSignatureDef[] = [
  {
    id: '2/4',
    numerator: 2,
    denominator: 4,
    name: '二四拍',
    summary: '以四分音符为一拍，每小节 2 拍。',
    beatsPerBar: 2,
    pulseBeats: 1,
    pulsesPerBar: 2,
    accents: ['strong', 'weak'],
    groups: [2],
    accentText: '强 · 弱',
  },
  {
    id: '3/4',
    numerator: 3,
    denominator: 4,
    name: '三四拍',
    summary: '以四分音符为一拍，每小节 3 拍。',
    beatsPerBar: 3,
    pulseBeats: 1,
    pulsesPerBar: 3,
    accents: ['strong', 'weak', 'weak'],
    groups: [3],
    accentText: '强 · 弱 · 弱',
  },
  {
    id: '4/4',
    numerator: 4,
    denominator: 4,
    name: '四四拍',
    summary: '以四分音符为一拍，每小节 4 拍。',
    beatsPerBar: 4,
    pulseBeats: 1,
    pulsesPerBar: 4,
    accents: ['strong', 'weak', 'medium', 'weak'],
    groups: [4],
    accentText: '强 · 弱 · 次强 · 弱',
  },
  {
    id: '6/8',
    numerator: 6,
    denominator: 8,
    name: '六八拍',
    summary: '每小节 6 个八分音符，通常分成两大拍（每大拍 3 个八分音符）。',
    beatsPerBar: 3,
    pulseBeats: 0.5,
    pulsesPerBar: 6,
    accents: ['strong', 'weak', 'weak', 'medium', 'weak', 'weak'],
    groups: [3, 3],
    accentText: '强 · 弱 · 弱 · 次强 · 弱 · 弱',
  },
]

export const TIME_SIGNATURES: Record<TimeSignatureId, TimeSignatureDef> = Object.fromEntries(
  TIME_SIGNATURE_LIST.map((def) => [def.id, def]),
) as Record<TimeSignatureId, TimeSignatureDef>

export const TIME_SIGNATURE_IDS: TimeSignatureId[] = TIME_SIGNATURE_LIST.map((def) => def.id)

export function isTimeSignatureId(value: unknown): value is TimeSignatureId {
  return typeof value === 'string' && value in TIME_SIGNATURES
}

export function timeSignature(id: TimeSignatureId): TimeSignatureDef {
  return TIME_SIGNATURES[id]
}

/** 强弱标记的中文名 */
export function accentLabel(accent: Accent): string {
  return accent === 'strong' ? '强' : accent === 'medium' ? '次强' : '弱'
}

/* ------------------------------------------------------------------ */
/* BPM 与时值换算                                                      */
/* ------------------------------------------------------------------ */

/** 一“拍”（四分音符）的毫秒数：60 ÷ BPM → 秒，再 × 1000 */
export function beatMs(bpm: number): number {
  return 60000 / bpm
}

/** 把“四分音符拍数”换算成毫秒 */
export function beatsToMs(beats: number, bpm: number): number {
  return beats * beatMs(bpm)
}

/** 一小节的毫秒数 */
export function barDurationMs(meter: TimeSignatureId, bpm: number): number {
  return beatsToMs(timeSignature(meter).beatsPerBar, bpm)
}

/* ------------------------------------------------------------------ */
/* 小节的布局与校验                                                    */
/* ------------------------------------------------------------------ */

export interface LaidOutEvent {
  index: number
  id: NoteValueId
  def: NoteValueDef
  /** 从小节开头算起的起始拍（四分音符 = 1 拍） */
  startBeat: number
  endBeat: number
}

/** 把一小节的事件排好位置：给出每个事件的起止拍 */
export function layoutEvents(events: readonly NoteValueId[], startBeat = 0): LaidOutEvent[] {
  let cursor = startBeat
  return events.map((id, index) => {
    const def = noteValue(id)
    const item: LaidOutEvent = { index, id, def, startBeat: cursor, endBeat: cursor + def.beats }
    cursor += def.beats
    return item
  })
}

export function sumBeats(events: readonly NoteValueId[]): number {
  return events.reduce((total, id) => total + noteValue(id).beats, 0)
}

export interface BarStatus {
  /** 已放入的拍数 */
  total: number
  /** 一小节容量（拍） */
  capacity: number
  /** 还差多少拍填满（负数表示超出） */
  remaining: number
  /** 正好填满 */
  ok: boolean
  /** 超出容量 */
  overflow: boolean
}

/** 检查一组事件是否正好填满指定拍号的一小节 */
export function barStatus(events: readonly NoteValueId[], meter: TimeSignatureId = '4/4'): BarStatus {
  const capacity = timeSignature(meter).beatsPerBar
  const total = sumBeats(events)
  const remaining = capacity - total
  return {
    total,
    capacity,
    remaining,
    ok: Math.abs(remaining) < EPSILON,
    overflow: remaining < -EPSILON,
  }
}

/** 能否把一个时值继续放进这一小节（不超出容量） */
export function canAppend(events: readonly NoteValueId[], next: NoteValueId, meter: TimeSignatureId = '4/4'): boolean {
  return barStatus(events, meter).remaining + EPSILON >= noteValue(next).beats
}

/**
 * 在已放置的事件里，找出覆盖某个拍点位置（拍起点的拍偏移）的事件下标。
 * 用于播放时高亮当前正在响的积木；找不到返回 -1。
 */
export function eventIndexAtBeat(events: readonly NoteValueId[], beat: number): number {
  const laidOut = layoutEvents(events)
  for (const item of laidOut) {
    if (beat + EPSILON >= item.startBeat && beat < item.endBeat - EPSILON) return item.index
  }
  return -1
}

/* ------------------------------------------------------------------ */
/* 常见节奏型（4/4 拍，一小节 4 拍）                                    */
/* ------------------------------------------------------------------ */

export interface RhythmPatternDef {
  id: string
  name: string
  /** 一句话描述 */
  description: string
  /** 一小节的事件 */
  events: NoteValueId[]
  /** 需要提醒重音（或特点）的音符下标 */
  accentIndexes?: number[]
  /** 听觉印象 / 练习小提示 */
  tip: string
}

export const RHYTHM_PATTERNS: RhythmPatternDef[] = [
  {
    id: 'quarters',
    name: '均匀四分',
    description: '每一拍敲一下，像稳定的脉搏。',
    events: ['quarter', 'quarter', 'quarter', 'quarter'],
    tip: '数“1、2、3、4”，每一下都落在拍点上。',
  },
  {
    id: 'eighths',
    name: '四分与八分',
    description: '一拍一个、一拍两个，稳中带一点流动。',
    events: ['quarter', 'eighth', 'eighth', 'quarter', 'eighth', 'eighth'],
    tip: '数“1 和 2 和 3 和 4 和”：八分音符落在“和”字上。',
  },
  {
    id: 'dotted',
    name: '附点节奏（长—短）',
    description: '长音占一拍半，短音补上半拍。',
    events: ['dottedQuarter', 'eighth', 'dottedQuarter', 'eighth'],
    tip: '像一瘸一拐地走路：长—短、长—短，前一个音要拖住。',
  },
  {
    id: 'syncopation',
    name: '切分音',
    description: '第一个音在弱位置进入，重音跨过了原本的拍点。',
    events: ['eighth', 'quarter', 'quarter', 'quarter', 'eighth'],
    accentIndexes: [1, 3],
    tip: '本来该落在拍点上的音被“挤”到了后面，听起来有一种向前推的感觉。',
  },
  {
    id: 'triplet',
    name: '三连音',
    description: '一拍平均分成三份，三个音一样长。',
    events: ['quarter', 'tripletEighth', 'tripletEighth', 'tripletEighth', 'quarter', 'quarter'],
    accentIndexes: [1],
    tip: '第 2 拍均匀地数“2-2-2、2-3-2”，三个音要一样快。',
  },
]

export function getRhythmPattern(id: string | undefined): RhythmPatternDef {
  return RHYTHM_PATTERNS.find((pattern) => pattern.id === id) ?? RHYTHM_PATTERNS[0]
}

/** 节奏型是否正好填满 4/4 拍的一小节（供测试与数据校验使用） */
export function patternFillsBar(pattern: RhythmPatternDef, meter: TimeSignatureId = '4/4'): boolean {
  return barStatus(pattern.events, meter).ok
}
