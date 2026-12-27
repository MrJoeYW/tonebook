/**
 * 节拍器数据层：BPM、拍号、每拍强弱与节奏型、全局细分、合成音色、Tap Tempo 与预设清洗。
 * 只做纯计算，不依赖 DOM、React 或音频。
 */

/* ------------------------------------------------------------------ */
/* BPM 与速度术语                                                       */
/* ------------------------------------------------------------------ */

export const METRONOME_BPM_MIN = 10
export const METRONOME_BPM_MAX = 300
export const METRONOME_BPM_DEFAULT = 120

export function clampBpm(value: number): number {
  if (!Number.isFinite(value)) return METRONOME_BPM_DEFAULT
  return Math.min(METRONOME_BPM_MAX, Math.max(METRONOME_BPM_MIN, Math.round(value)))
}

/** 每一拍（拍号中的 1 拍）持续多少秒 */
export function metronomeBeatSeconds(bpm: number): number {
  return 60 / clampBpm(bpm)
}

export interface TempoMarking {
  italian: string
  zh: string
}

/** 按 BPM 给出意大利语速度术语与中文对照 */
export function tempoMarking(bpm: number): TempoMarking {
  const value = clampBpm(bpm)
  if (value < 40) return { italian: 'Grave', zh: '庄板' }
  if (value < 60) return { italian: 'Largo', zh: '广板' }
  if (value < 76) return { italian: 'Adagio', zh: '柔板' }
  if (value < 108) return { italian: 'Andante', zh: '行板' }
  if (value < 120) return { italian: 'Moderato', zh: '中板' }
  if (value < 168) return { italian: 'Allegro', zh: '快板' }
  if (value < 200) return { italian: 'Presto', zh: '急板' }
  return { italian: 'Prestissimo', zh: '最急板' }
}

/* ------------------------------------------------------------------ */
/* Tap Tempo                                                            */
/* ------------------------------------------------------------------ */

export type TapTempoState = 'primed' | 'collecting' | 'locked' | 'outlier'

export interface TapTempoUpdate {
  state: TapTempoState
  sampleCount: number
  bpm: number | null
}

export interface TapTempoOptions {
  /** 参与平均的间隔数量上限 */
  windowSize?: number
  /** 超过多久没有点按就重新开始，毫秒 */
  timeoutMs?: number
  /** 与平均间隔相差多少比例以内算稳定 */
  outlierTolerance?: number
}

/**
 * Tap Tempo 算法（移植自 metronome_app 的纯 Dart 实现）：
 * 超时重置、异常间隔剔除、滑动平均与快速变速适配。
 */
export class TapTempoTracker {
  private readonly windowSize: number
  private readonly timeoutMs: number
  private readonly outlierTolerance: number
  private intervals: number[] = []
  private lastTapAt: number | null = null
  private pendingInterval: number | null = null

  constructor(options: TapTempoOptions = {}) {
    this.windowSize = options.windowSize ?? 6
    this.timeoutMs = options.timeoutMs ?? 2000
    this.outlierTolerance = options.outlierTolerance ?? 0.3
  }

  get sampleCount(): number {
    if (this.lastTapAt === null) return 0
    return Math.min(this.intervals.length + 1, this.windowSize)
  }

  reset(): void {
    this.intervals = []
    this.lastTapAt = null
    this.pendingInterval = null
  }

  registerTap(nowMs: number): TapTempoUpdate {
    const lastTapAt = this.lastTapAt
    if (lastTapAt === null || nowMs - lastTapAt > this.timeoutMs) {
      this.intervals = []
      this.pendingInterval = null
      this.lastTapAt = nowMs
      return { state: 'primed', sampleCount: 1, bpm: null }
    }

    const intervalMs = nowMs - lastTapAt
    this.lastTapAt = nowMs

    if (intervalMs <= 0) {
      return { state: 'outlier', sampleCount: this.sampleCount, bpm: null }
    }

    if (this.intervals.length === 0) {
      this.intervals.push(intervalMs)
      this.pendingInterval = null
      return {
        state: 'collecting',
        bpm: Math.round(60000 / intervalMs),
        sampleCount: this.sampleCount,
      }
    }

    const averageInterval = this.meanInterval
    if (this.withinTolerance(intervalMs, averageInterval)) {
      this.pendingInterval = null
      this.acceptInterval(intervalMs)
      return {
        state: this.intervals.length >= 2 ? 'locked' : 'collecting',
        bpm: Math.round(60000 / this.meanInterval),
        sampleCount: this.sampleCount,
      }
    }

    const pending = this.pendingInterval
    if (pending !== null && this.withinTolerance(intervalMs, pending)) {
      this.intervals = [pending, intervalMs]
      this.pendingInterval = null
      return {
        state: 'collecting',
        bpm: Math.round(60000 / this.meanInterval),
        sampleCount: this.sampleCount,
      }
    }

    this.pendingInterval = intervalMs
    return { state: 'outlier', sampleCount: this.sampleCount, bpm: null }
  }

  private get meanInterval(): number {
    if (this.intervals.length === 0) return 0
    return this.intervals.reduce((total, value) => total + value, 0) / this.intervals.length
  }

  private acceptInterval(intervalMs: number): void {
    this.intervals.push(intervalMs)
    if (this.intervals.length > this.windowSize) this.intervals.shift()
  }

  private withinTolerance(intervalMs: number, baselineMs: number): boolean {
    if (baselineMs <= 0) return true
    return Math.abs(intervalMs - baselineMs) / baselineMs <= this.outlierTolerance
  }
}

/* ------------------------------------------------------------------ */
/* 每拍强弱                                                             */
/* ------------------------------------------------------------------ */

export type BeatType = 'accent' | 'secondary' | 'light' | 'rest'

/** 点击单拍循环的顺序：弱 → 次强 → 重音 → 休止 → 弱 */
export const BEAT_TYPE_CYCLE: BeatType[] = ['light', 'secondary', 'accent', 'rest']

export interface BeatTypeMeta {
  label: string
  short: string
  /** 与全站角色色板一致：根音橙、五度蓝、扩展音绿、非和弦音灰 */
  color: string
  soft: string
  hint: string
}

export const BEAT_TYPE_META: Record<BeatType, BeatTypeMeta> = {
  accent: { label: '重音', short: '强', color: '#C2410C', soft: '#FFE4D1', hint: '最响的一拍，通常落在每小节开头' },
  secondary: { label: '次强', short: '次', color: '#1D5FBF', soft: '#DCE9FF', hint: '比弱拍突出、比重音轻，常用来分组' },
  light: { label: '弱拍', short: '弱', color: '#0A7E63', soft: '#D6F3EA', hint: '普通轻拍' },
  rest: { label: '休止', short: '休', color: '#7A6F63', soft: '#ECE5DA', hint: '这一拍整拍静音，不发声' },
}

export function isBeatType(value: unknown): value is BeatType {
  return value === 'accent' || value === 'secondary' || value === 'light' || value === 'rest'
}

export function nextBeatType(type: BeatType): BeatType {
  const index = BEAT_TYPE_CYCLE.indexOf(type)
  return BEAT_TYPE_CYCLE[(index + 1) % BEAT_TYPE_CYCLE.length]
}

/* ------------------------------------------------------------------ */
/* 拍号                                                                 */
/* ------------------------------------------------------------------ */

export const METRONOME_BEATS_MIN = 1
export const METRONOME_BEATS_MAX = 16

export const NOTE_VALUE_OPTIONS = [1, 2, 4, 8, 16, 32] as const
export type MeterNoteValue = (typeof NOTE_VALUE_OPTIONS)[number]

export function isMeterNoteValue(value: unknown): value is MeterNoteValue {
  return typeof value === 'number' && (NOTE_VALUE_OPTIONS as readonly number[]).includes(value)
}

export function clampBeats(value: number): number {
  if (!Number.isFinite(value)) return 4
  return Math.min(METRONOME_BEATS_MAX, Math.max(METRONOME_BEATS_MIN, Math.round(value)))
}

export function noteValueName(value: MeterNoteValue): string {
  switch (value) {
    case 1:
      return '全音符'
    case 2:
      return '二分音符'
    case 4:
      return '四分音符'
    case 8:
      return '八分音符'
    case 16:
      return '十六分音符'
    case 32:
      return '三十二分音符'
  }
}

export interface QuickMeter {
  id: string
  label: string
  beats: number
  noteValue: MeterNoteValue
}

export const QUICK_METERS: QuickMeter[] = [
  { id: '2-4', label: '2/4', beats: 2, noteValue: 4 },
  { id: '3-4', label: '3/4', beats: 3, noteValue: 4 },
  { id: '4-4', label: '4/4', beats: 4, noteValue: 4 },
  { id: '5-4', label: '5/4', beats: 5, noteValue: 4 },
  { id: '6-8', label: '6/8', beats: 6, noteValue: 8 },
]

export function meterLabel(beats: number, noteValue: number): string {
  return `${beats}/${noteValue}`
}

export function describeMeter(beats: number, noteValue: MeterNoteValue): string {
  const key = `${beats}/${noteValue}`
  switch (key) {
    case '2/4':
      return '二四拍：以四分音符为一拍，每小节 2 拍，强弱规律通常是“强 · 弱”。'
    case '3/4':
      return '三四拍：以四分音符为一拍，每小节 3 拍，强弱规律通常是“强 · 弱 · 弱”。'
    case '4/4':
      return '四四拍：以四分音符为一拍，每小节 4 拍，强弱规律通常是“强 · 弱 · 次强 · 弱”。'
    case '5/4':
      return '五四拍：每小节 5 个四分音符，常分成 3+2 或 2+3 两组，可以调整每拍强弱来听出分组。'
    case '6/8':
      return '六八拍：每小节 6 个八分音符，通常分成 3+3 两大拍（强 · 弱 · 弱 · 次强 · 弱 · 弱）。'
    default:
      return `${beats}/${noteValue}：每小节 ${beats} 拍，以${noteValueName(noteValue)}为一拍。`
  }
}

/** 常用拍号的默认强弱规律（重音 / 次强 / 弱拍） */
export function defaultBeatPattern(beats: number, noteValue: number): BeatType[] {
  const count = clampBeats(beats)
  if (count === 4 && noteValue === 4) return ['accent', 'light', 'secondary', 'light']
  if (count === 6 && noteValue === 8) {
    return ['accent', 'light', 'light', 'secondary', 'light', 'light']
  }
  if (count === 5 && noteValue === 4) return ['accent', 'light', 'light', 'secondary', 'light']
  return Array.from({ length: count }, (_, index) => (index === 0 ? 'accent' : 'light'))
}

/** 改变每小节拍数时保留已有的强弱编辑，新增的拍默认第一拍重音、其余弱拍 */
export function resizeBeatTypes(types: readonly BeatType[], beats: number): BeatType[] {
  const count = clampBeats(beats)
  return Array.from({ length: count }, (_, index) => {
    const existing = types[index]
    if (isBeatType(existing)) return existing
    return index === 0 ? 'accent' : 'light'
  })
}

/* ------------------------------------------------------------------ */
/* 全局细分与每拍节奏型                                                 */
/* ------------------------------------------------------------------ */

export interface SlotPattern {
  /** 一拍被均分成多少份 */
  slots: number
  /** 每一份是否发声（false 表示这一份留空，类似休止） */
  sounding: boolean[]
  /** 是否是三连音分组（用于界面标注） */
  triplet: boolean
}

function makePattern(sounding: number[], triplet = false): SlotPattern {
  return { slots: sounding.length, sounding: sounding.map(Boolean), triplet }
}

export type SubdivisionId =
  | 'quarter'
  | 'eighth'
  | 'sixteenth'
  | 'triplet'
  | 'sixteenthTriplet'
  | 'eighthTwoSixteenth'
  | 'twoSixteenthEighth'
  | 'dottedEighthSixteenth'
  | 'sixteenthDottedEighth'
  | 'sixteenthEighthSixteenth'
  | 'swingEighth'

export interface SubdivisionDef {
  id: SubdivisionId
  label: string
  /** 简短说明，如“每拍均分 2 下” */
  description: string
  pattern: SlotPattern
}

export const SUBDIVISIONS: SubdivisionDef[] = [
  { id: 'quarter', label: '四分', description: '每拍 1 下', pattern: makePattern([1]) },
  { id: 'eighth', label: '八分', description: '每拍均分 2 下', pattern: makePattern([1, 1]) },
  { id: 'sixteenth', label: '十六分', description: '每拍均分 4 下', pattern: makePattern([1, 1, 1, 1]) },
  { id: 'triplet', label: '三连音', description: '每拍均分 3 下', pattern: makePattern([1, 1, 1], true) },
  {
    id: 'sixteenthTriplet',
    label: '十六分三连音',
    description: '每拍均分 6 下（两组三连音）',
    pattern: makePattern([1, 1, 1, 1, 1, 1], true),
  },
  {
    id: 'eighthTwoSixteenth',
    label: '前八后十六',
    description: '一个八分 + 两个十六分',
    pattern: makePattern([1, 0, 1, 1]),
  },
  {
    id: 'twoSixteenthEighth',
    label: '前十六后八',
    description: '两个十六分 + 一个八分',
    pattern: makePattern([1, 1, 1, 0]),
  },
  {
    id: 'dottedEighthSixteenth',
    label: '附点八分+十六分',
    description: '长—短',
    pattern: makePattern([1, 0, 0, 1]),
  },
  {
    id: 'sixteenthDottedEighth',
    label: '十六分+附点八分',
    description: '短—长',
    pattern: makePattern([1, 1, 0, 0]),
  },
  {
    id: 'sixteenthEighthSixteenth',
    label: '十六+八+十六',
    description: '切分感觉：中间长、两头短',
    pattern: makePattern([1, 1, 0, 1]),
  },
  {
    id: 'swingEighth',
    label: '摇摆八分',
    description: '三连音网格上的长—短摇摆',
    pattern: makePattern([1, 0, 1], true),
  },
]

export const SUBDIVISION_BY_ID: Record<SubdivisionId, SubdivisionDef> = Object.fromEntries(
  SUBDIVISIONS.map((item) => [item.id, item]),
) as Record<SubdivisionId, SubdivisionDef>

export function isSubdivisionId(value: unknown): value is SubdivisionId {
  return typeof value === 'string' && value in SUBDIVISION_BY_ID
}

export function getSubdivision(id: SubdivisionId): SubdivisionDef {
  return SUBDIVISION_BY_ID[id] ?? SUBDIVISION_BY_ID.quarter
}

export type BeatRhythmId =
  | 'quarter'
  | 'eighthPair'
  | 'eighthTriplet'
  | 'sixteenthFour'
  | 'dottedEighthSixteenth'
  | 'sixteenthDottedEighth'
  | 'eighthTwoSixteenth'
  | 'twoSixteenthEighth'
  | 'sixteenthEighthSixteenth'
  | 'sixteenthTriplet'

export interface BeatRhythmDef {
  id: BeatRhythmId
  label: string
  description: string
  /** null 表示跟随全局细分（四分音符拍） */
  pattern: SlotPattern | null
}

export const BEAT_RHYTHMS: BeatRhythmDef[] = [
  { id: 'quarter', label: '四分音符', description: '跟随全局细分', pattern: null },
  { id: 'eighthPair', label: '两个八分音符', description: '均分两下', pattern: makePattern([1, 1]) },
  { id: 'eighthTriplet', label: '八分三连音', description: '均分三下', pattern: makePattern([1, 1, 1], true) },
  { id: 'sixteenthFour', label: '四个十六分', description: '均分四下', pattern: makePattern([1, 1, 1, 1]) },
  {
    id: 'dottedEighthSixteenth',
    label: '附点八分 + 十六分',
    description: '长—短',
    pattern: makePattern([1, 0, 0, 1]),
  },
  {
    id: 'sixteenthDottedEighth',
    label: '十六分 + 附点八分',
    description: '短—长',
    pattern: makePattern([1, 1, 0, 0]),
  },
  {
    id: 'eighthTwoSixteenth',
    label: '前八后十六',
    description: '八分 + 两个十六分',
    pattern: makePattern([1, 0, 1, 1]),
  },
  {
    id: 'twoSixteenthEighth',
    label: '前十六后八',
    description: '两个十六分 + 八分',
    pattern: makePattern([1, 1, 1, 0]),
  },
  {
    id: 'sixteenthEighthSixteenth',
    label: '十六 + 八 + 十六',
    description: '中间长、两头短',
    pattern: makePattern([1, 1, 0, 1]),
  },
  {
    id: 'sixteenthTriplet',
    label: '十六分三连音',
    description: '均分六下（两组三连音）',
    pattern: makePattern([1, 1, 1, 1, 1, 1], true),
  },
]

export const BEAT_RHYTHM_BY_ID: Record<BeatRhythmId, BeatRhythmDef> = Object.fromEntries(
  BEAT_RHYTHMS.map((item) => [item.id, item]),
) as Record<BeatRhythmId, BeatRhythmDef>

export function isBeatRhythmId(value: unknown): value is BeatRhythmId {
  return typeof value === 'string' && value in BEAT_RHYTHM_BY_ID
}

export function getBeatRhythm(id: BeatRhythmId): BeatRhythmDef {
  return BEAT_RHYTHM_BY_ID[id] ?? BEAT_RHYTHM_BY_ID.quarter
}

/** 解析某一拍实际使用的发声格子：四分音符拍跟随全局细分，其余拍用各自节奏型 */
export function resolveBeatPattern(rhythm: BeatRhythmId, subdivision: SubdivisionId): SlotPattern {
  const def = getBeatRhythm(rhythm)
  if (def.pattern) return def.pattern
  return getSubdivision(subdivision).pattern
}

/** 改变每小节拍数时保留已有的每拍节奏型，新增的拍默认四分音符 */
export function resizeBeatRhythms(rhythms: readonly BeatRhythmId[], beats: number): BeatRhythmId[] {
  const count = clampBeats(beats)
  return Array.from({ length: count }, (_, index) => {
    const existing = rhythms[index]
    return isBeatRhythmId(existing) ? existing : 'quarter'
  })
}

/* ------------------------------------------------------------------ */
/* 合成音色                                                             */
/* ------------------------------------------------------------------ */

export type MetronomeTimbre =
  | 'accent'
  | 'wood'
  | 'mechanical'
  | 'electronic'
  | 'kick'
  | 'snare'
  | 'hihat'
  | 'ride'

export interface MetronomeTimbreDef {
  id: MetronomeTimbre
  label: string
  description: string
}

export const METRONOME_TIMBRES: MetronomeTimbreDef[] = [
  { id: 'accent', label: '清脆', description: '明亮短促，适合当重拍' },
  { id: 'wood', label: '木质', description: '温润耐听，接近木鱼' },
  { id: 'mechanical', label: '机械', description: '干脆的噪声冲击，像机械节拍器' },
  { id: 'electronic', label: '电子', description: '干净的电子脉冲' },
  { id: 'kick', label: '底鼓', description: '低沉有弹性的底鼓' },
  { id: 'snare', label: '军鼓', description: '带噪声尾音的军鼓' },
  { id: 'hihat', label: '踩镲', description: '短促高频的闭镲' },
  { id: 'ride', label: '叮叮镲', description: '带金属余音的叮叮镲' },
]

export const TIMBRE_BY_ID: Record<MetronomeTimbre, MetronomeTimbreDef> = Object.fromEntries(
  METRONOME_TIMBRES.map((item) => [item.id, item]),
) as Record<MetronomeTimbre, MetronomeTimbreDef>

export function isMetronomeTimbre(value: unknown): value is MetronomeTimbre {
  return typeof value === 'string' && value in TIMBRE_BY_ID
}

export function timbreLabel(id: MetronomeTimbre): string {
  return TIMBRE_BY_ID[id]?.label ?? METRONOME_TIMBRES[0].label
}

/* ------------------------------------------------------------------ */
/* 配置、设置与预设清洗                                                 */
/* ------------------------------------------------------------------ */

export const METRONOME_TIMER_MINUTES_MIN = 1
export const METRONOME_TIMER_MINUTES_MAX = 999
export const METRONOME_TIMER_MINUTES_DEFAULT = 5
export const METRONOME_PRESET_LIMIT = 20
export const METRONOME_PRESET_NAME_MAX = 24

export interface MetronomeConfigData {
  bpm: number
  beats: number
  noteValue: MeterNoteValue
  beatTypes: BeatType[]
  beatRhythms: BeatRhythmId[]
  subdivision: SubdivisionId
  accentSound: MetronomeTimbre
  secondarySound: MetronomeTimbre
  regularSound: MetronomeTimbre
  accentVibrate: boolean
  timerEnabled: boolean
  timerMinutes: number
}

export interface SavedMetronomePreset {
  id: string
  name: string
  savedAt: number
  config: MetronomeConfigData
}

export interface MetronomeSettings extends MetronomeConfigData {
  presets: SavedMetronomePreset[]
}

export const DEFAULT_METRONOME_CONFIG: MetronomeConfigData = {
  bpm: METRONOME_BPM_DEFAULT,
  beats: 4,
  noteValue: 4,
  beatTypes: defaultBeatPattern(4, 4),
  beatRhythms: ['quarter', 'quarter', 'quarter', 'quarter'],
  subdivision: 'quarter',
  accentSound: 'accent',
  secondarySound: 'wood',
  regularSound: 'wood',
  accentVibrate: true,
  timerEnabled: false,
  timerMinutes: METRONOME_TIMER_MINUTES_DEFAULT,
}

export const DEFAULT_METRONOME_SETTINGS: MetronomeSettings = {
  ...DEFAULT_METRONOME_CONFIG,
  beatTypes: [...DEFAULT_METRONOME_CONFIG.beatTypes],
  beatRhythms: [...DEFAULT_METRONOME_CONFIG.beatRhythms],
  presets: [],
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** 把任意来源的数据清洗成合法配置（坏字段回退默认值，不抛错） */
export function normalizeMetronomeConfig(raw: unknown): MetronomeConfigData {
  const record = asRecord(raw)
  if (!record) {
    return {
      ...DEFAULT_METRONOME_CONFIG,
      beatTypes: [...DEFAULT_METRONOME_CONFIG.beatTypes],
      beatRhythms: [...DEFAULT_METRONOME_CONFIG.beatRhythms],
    }
  }
  const bpm = isFiniteNumber(record.bpm) ? clampBpm(record.bpm) : METRONOME_BPM_DEFAULT
  const beats = isFiniteNumber(record.beats) ? clampBeats(record.beats) : 4
  const noteValue = isMeterNoteValue(record.noteValue) ? record.noteValue : 4
  const fallbackTypes = defaultBeatPattern(beats, noteValue)
  const rawTypes = Array.isArray(record.beatTypes) ? record.beatTypes : []
  const beatTypes: BeatType[] = Array.from({ length: beats }, (_, index) => {
    const value = rawTypes[index]
    return isBeatType(value) ? value : fallbackTypes[index]
  })
  const rawRhythms = Array.isArray(record.beatRhythms) ? record.beatRhythms : []
  const beatRhythms: BeatRhythmId[] = Array.from({ length: beats }, (_, index) => {
    const value = rawRhythms[index]
    return isBeatRhythmId(value) ? value : 'quarter'
  })
  const timerMinutes = isFiniteNumber(record.timerMinutes)
    ? Math.min(METRONOME_TIMER_MINUTES_MAX, Math.max(METRONOME_TIMER_MINUTES_MIN, Math.round(record.timerMinutes)))
    : METRONOME_TIMER_MINUTES_DEFAULT
  const regularSound: MetronomeTimbre = isMetronomeTimbre(record.regularSound) ? record.regularSound : 'wood'
  // 旧数据没有分「次强音色」时沿用常规音色，保持原有听感
  const secondarySound: MetronomeTimbre = isMetronomeTimbre(record.secondarySound)
    ? record.secondarySound
    : regularSound

  return {
    bpm,
    beats,
    noteValue,
    beatTypes,
    beatRhythms,
    subdivision: isSubdivisionId(record.subdivision) ? record.subdivision : 'quarter',
    accentSound: isMetronomeTimbre(record.accentSound) ? record.accentSound : 'accent',
    secondarySound,
    regularSound,
    accentVibrate: typeof record.accentVibrate === 'boolean' ? record.accentVibrate : true,
    timerEnabled: typeof record.timerEnabled === 'boolean' ? record.timerEnabled : false,
    timerMinutes,
  }
}

export function normalizePresets(raw: unknown): SavedMetronomePreset[] {
  if (!Array.isArray(raw)) return []
  const presets: SavedMetronomePreset[] = []
  for (const item of raw) {
    if (presets.length >= METRONOME_PRESET_LIMIT) break
    const record = asRecord(item)
    if (!record) continue
    const name = typeof record.name === 'string' ? record.name.trim().slice(0, METRONOME_PRESET_NAME_MAX) : ''
    if (!name) continue
    const savedAt = isFiniteNumber(record.savedAt) ? record.savedAt : 0
    let id = typeof record.id === 'string' && record.id.trim() ? record.id.trim() : `preset-${presets.length + 1}`
    let suffix = 1
    while (presets.some((preset) => preset.id === id)) {
      id = `${id}-${suffix}`
      suffix += 1
    }
    presets.push({ id, name, savedAt, config: normalizeMetronomeConfig(record.config) })
  }
  return presets
}

export function normalizeMetronomeSettings(raw: unknown): MetronomeSettings {
  const record = asRecord(raw)
  return {
    ...normalizeMetronomeConfig(raw),
    presets: normalizePresets(record?.presets),
  }
}

/** 只取出配置字段（用于保存为预设），数组做拷贝 */
export function configFromSettings(settings: MetronomeConfigData): MetronomeConfigData {
  return {
    bpm: clampBpm(settings.bpm),
    beats: clampBeats(settings.beats),
    noteValue: isMeterNoteValue(settings.noteValue) ? settings.noteValue : 4,
    beatTypes: resizeBeatTypes(settings.beatTypes, settings.beats),
    beatRhythms: resizeBeatRhythms(settings.beatRhythms, settings.beats),
    subdivision: isSubdivisionId(settings.subdivision) ? settings.subdivision : 'quarter',
    accentSound: isMetronomeTimbre(settings.accentSound) ? settings.accentSound : 'accent',
    secondarySound: isMetronomeTimbre(settings.secondarySound) ? settings.secondarySound : 'wood',
    regularSound: isMetronomeTimbre(settings.regularSound) ? settings.regularSound : 'wood',
    accentVibrate: Boolean(settings.accentVibrate),
    timerEnabled: Boolean(settings.timerEnabled),
    timerMinutes: Math.min(
      METRONOME_TIMER_MINUTES_MAX,
      Math.max(METRONOME_TIMER_MINUTES_MIN, Math.round(settings.timerMinutes || METRONOME_TIMER_MINUTES_DEFAULT)),
    ),
  }
}

export interface UpsertPresetResult {
  presets: SavedMetronomePreset[]
  preset: SavedMetronomePreset | null
  replaced: boolean
  limitReached: boolean
}

/** 保存当前配置为方案：同名覆盖、最多 20 个；名称为空时自动生成 */
export function upsertPreset(
  presets: readonly SavedMetronomePreset[],
  rawName: string,
  config: MetronomeConfigData,
  now: number = Date.now(),
): UpsertPresetResult {
  const cleanConfig = normalizeMetronomeConfig(config)
  const fallbackName = `${cleanConfig.beats}/${cleanConfig.noteValue} · ${cleanConfig.bpm} BPM`
  const name = rawName.trim().slice(0, METRONOME_PRESET_NAME_MAX) || fallbackName
  const existingIndex = presets.findIndex((preset) => preset.name === name)

  if (existingIndex >= 0) {
    const preset: SavedMetronomePreset = { ...presets[existingIndex], name, savedAt: now, config: cleanConfig }
    const next = presets.slice()
    next[existingIndex] = preset
    return { presets: next, preset, replaced: true, limitReached: false }
  }

  if (presets.length >= METRONOME_PRESET_LIMIT) {
    return { presets: presets.slice(), preset: null, replaced: false, limitReached: true }
  }

  let id = `preset-${now.toString(36)}`
  let suffix = 1
  while (presets.some((preset) => preset.id === id)) {
    id = `preset-${now.toString(36)}-${suffix}`
    suffix += 1
  }
  const preset: SavedMetronomePreset = { id, name, savedAt: now, config: cleanConfig }
  return { presets: [preset, ...presets], preset, replaced: false, limitReached: false }
}

export function deletePreset(presets: readonly SavedMetronomePreset[], id: string): SavedMetronomePreset[] {
  return presets.filter((preset) => preset.id !== id)
}

/** 把倒计时秒数格式化成 mm:ss */
export function formatTimerRemaining(totalSeconds: number): string {
  const seconds = Math.max(0, Math.ceil(totalSeconds))
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

/** 给预设列表生成一行摘要文案 */
export function presetSummary(config: MetronomeConfigData): string {
  const sounds =
    config.secondarySound === config.regularSound
      ? `${timbreLabel(config.accentSound)} / ${timbreLabel(config.regularSound)}`
      : `${timbreLabel(config.accentSound)} / ${timbreLabel(config.secondarySound)} / ${timbreLabel(config.regularSound)}`
  const base = `${meterLabel(config.beats, config.noteValue)} · ${config.bpm} BPM · ${sounds}`
  return config.timerEnabled ? `${base} · 定时 ${config.timerMinutes} 分钟` : base
}
