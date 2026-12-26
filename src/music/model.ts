import type { DegreeRole, NoteRole } from './roles'

export type HarmonyKind = 'chord' | 'scale' | 'mode' | 'note'

/** 带八度与 MIDI 的音，用于播放与实际排列展示 */
export interface VoicingNote extends NoteRole {
  midi: number
  /** 带八度的拼写音名，如 Eb4 */
  withOctave: string
  /** 展示用，如 E♭4 */
  prettyOctave: string
}

/** 低音 / 转位信息：根音（和弦身份）与低音（实际最低音）是两件事 */
export interface BassInfo {
  pc: number
  name: string
  pretty: string
  role: DegreeRole
  roleLabel: string
  degree: string
  intervalLabel: string
  /** 0 = 原位，1 = 第一转位…… */
  inversion: number
  inversionLabel: string
}

export interface ModeMeta {
  /** 0-6，对应大调第 1-7 级 */
  index: number
  nameZh: string
  english: string
  summary: string
  /** 调式的特征音在音阶中的下标，没有则为 null */
  featureIndex: number | null
  /** 来自大调的第几级 */
  parentDegree: number
}

/**
 * 统一音乐选择模型：
 * 同一组音符可以同时渲染为钢琴高亮、指板位置、和弦名称、音程标签和播放序列。
 */
export interface HarmonySelection {
  /** 稳定可比较的 id，如 chord:C:maj7 或 scale:C:major */
  id: string
  kind: HarmonyKind
  /** 根音拼写，如 C、Eb、F# */
  root: string
  rootPretty: string
  /** 中文全称，如 "C 大三和弦"、"C 大调音阶" */
  label: string
  /** 紧凑名称，如 "C"、"Am"、"C 大调" */
  symbol: string
  /** 音级列表（每个音级只出现一次，按根音向上排列） */
  notes: NoteRole[]
  /** 音阶结构，如 "全 · 全 · 半 · 全 · 全 · 全 · 半" */
  formula?: string
  /** 音阶各级名称：主音、上主音…… */
  degreeNames?: string[]
  /** 低音 / 转位信息（和弦使用） */
  bass?: BassInfo
  /** 斜线和弦写法，如 Cmaj7/E */
  slashSymbol?: string
  /** 原位排列（和弦使用；含八度与 MIDI） */
  voicing?: VoicingNote[]
  /** 和弦性质 id */
  qualityId?: ChordQualityId
  /** 调式的父调，如 C 大调 */
  parentKey?: string
  parentKeyPretty?: string
  modeMeta?: ModeMeta
  description?: string
}

export type ChordQualityId =
  | 'major'
  | 'minor'
  | 'dim'
  | 'aug'
  | 'maj7'
  | 'm7'
  | 'dom7'
  | 'm7b5'

export interface ChordQualityDef {
  id: ChordQualityId
  /** tonal 的和弦类型名 */
  tonalType: string
  /** 中文名称 */
  nameZh: string
  /** 和弦符号后缀（大三和弦为空） */
  suffix: string
  group: 'triad' | 'seventh'
  /** 三度叠置公式 */
  formula: string
  roles: DegreeRole[]
  degrees: string[]
  /** 一句话说明 */
  summary: string
}

export interface DiatonicChord {
  /** 1-7 级 */
  degree: number
  /** 级数罗马数字，如 I、vi、vii° */
  roman: string
  /** 和弦符号，如 C、Am、Bdim */
  symbol: string
  root: string
  qualityId: ChordQualityId
  label: string
  selection: HarmonySelection
}
