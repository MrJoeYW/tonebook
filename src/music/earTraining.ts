import { buildChord, CHORD_QUALITIES } from './chords'
import { intervalFromSemitones, LESSON_INTERVALS } from './intervals'
import type { ChordQualityDef, ChordQualityId } from './model'
import { FLAT_NAMES, prettyMidiName, SHARP_NAMES } from './pitch'

export type EarQuestionKind = 'note' | 'interval' | 'chord'
export type EarPracticeMode = 'mixed' | EarQuestionKind
export type IntervalPlayMode = 'melodic' | 'harmonic'

export const EAR_PRACTICE_MODES: ReadonlyArray<{ id: EarPracticeMode; label: string }> = [
  { id: 'mixed', label: '混合练习' },
  { id: 'note', label: '单音' },
  { id: 'interval', label: '音程' },
  { id: 'chord', label: '和弦' },
]

export function isEarPracticeMode(value: unknown): value is EarPracticeMode {
  return value === 'mixed' || value === 'note' || value === 'interval' || value === 'chord'
}

export interface EarOption {
  id: string
  label: string
  /** 单音题的唱名提示，如 Do */
  hint?: string
  color: string
}

interface EarQuestionBase {
  id: string
  kind: EarQuestionKind
  prompt: string
  badge: string
  options: EarOption[]
  correctOptionId: string
  correctLabel: string
}

export interface EarNoteQuestion extends EarQuestionBase {
  kind: 'note'
  midi: number
  noteLabel: string
  solfege: string
  degreeName: string
  degreeNumber: number
}

export interface EarIntervalQuestion extends EarQuestionBase {
  kind: 'interval'
  low: number
  high: number
  semitones: number
  playMode: IntervalPlayMode
  intervalName: string
}

export interface EarChordQuestion extends EarQuestionBase {
  kind: 'chord'
  root: string
  qualityId: ChordQualityId
  qualityLabel: string
  symbol: string
  voicing: number[]
  notesText: string
  formula: string
  summary: string
}

export type EarQuestion = EarNoteQuestion | EarIntervalQuestion | EarChordQuestion

export interface EarQuestionGenerator {
  next(mode: EarPracticeMode): EarQuestion
}

/** 单音题只考 C 大调七个白键音；参考音固定为 C4 */
export const EAR_REFERENCE_MIDI = 60

export const EAR_NATURAL_NOTES = [
  { id: 'C', midi: 60, solfege: 'Do', degreeNumber: 1, degreeName: '主音' },
  { id: 'D', midi: 62, solfege: 'Re', degreeNumber: 2, degreeName: '上主音' },
  { id: 'E', midi: 64, solfege: 'Mi', degreeNumber: 3, degreeName: '中音' },
  { id: 'F', midi: 65, solfege: 'Fa', degreeNumber: 4, degreeName: '下属音' },
  { id: 'G', midi: 67, solfege: 'Sol', degreeNumber: 5, degreeName: '属音' },
  { id: 'A', midi: 69, solfege: 'La', degreeNumber: 6, degreeName: '下中音' },
  { id: 'B', midi: 71, solfege: 'Si', degreeNumber: 7, degreeName: '导音' },
] as const

const INTERVAL_ROOTS = [60, 62, 64, 65, 67, 69, 71] as const
const NOTE_OPTION_COLOR = '#1F4D3F'
const TRIAD_OPTION_COLOR = '#1F4D3F'
const SEVENTH_OPTION_COLOR = '#5B36C4'
const KINDS: readonly EarQuestionKind[] = ['note', 'interval', 'chord']

const INTERVAL_TIPS: Record<number, string> = {
  3: ' 比大三度窄一个半音，色彩柔和。',
  4: ' 比小三度宽一个半音，色彩明亮。',
  7: ' 它听起来空旷、稳定。',
  12: ' 音名相同、音高翻倍。',
}

/** Fisher–Yates 洗牌，不修改原数组 */
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/**
 * 抽签牌堆：同一轮内不重复，抽完后重新洗牌；
 * 重新洗牌后也会避开上一轮最后一项，避免跨轮连续出现同一道题。
 */
function createDeck<T>(values: readonly T[], random: () => number): () => T {
  if (values.length === 0) throw new Error('题库不能为空')
  let remaining: T[] = []
  let previous: T | undefined

  const refill = () => {
    remaining = shuffle(values, random)
    if (remaining.length > 1 && remaining[remaining.length - 1] === previous) {
      const j = Math.min(remaining.length - 2, Math.max(0, Math.floor(random() * (remaining.length - 1))))
      ;[remaining[remaining.length - 1], remaining[j]] = [remaining[j], remaining[remaining.length - 1]]
    }
  }

  return () => {
    if (remaining.length === 0) refill()
    const value = remaining.pop() as T
    previous = value
    return value
  }
}

const ROOT_CANDIDATES: string[][] = SHARP_NAMES.map((sharp, pc) => {
  const options: string[] = [sharp, FLAT_NAMES[pc]]
  // B 增三和弦用 C♭ 作根音可以避开重升号 F𝄪，拼写更易读
  if (pc === 11) options.push('Cb')
  return [...new Set(options)]
})

/** 每种和弦性质挑出 12 个根音拼写（每个音级一个），优先使用不含重升 / 重降号的写法 */
function chordRootsForQuality(quality: ChordQualityDef): string[] {
  return ROOT_CANDIDATES.map((candidates) => {
    for (const root of candidates) {
      try {
        const chord = buildChord(root, quality.id)
        if (!chord.notes.some((note) => note.name.includes('##') || note.name.includes('bb'))) return root
      } catch {
        /* 尝试下一个等音拼写 */
      }
    }
    return candidates[0]
  })
}

export function earOptionLabel(option: EarOption): string {
  return option.hint ? `${option.label}（${option.hint}）` : option.label
}

export function earMistakePrompt(question: EarQuestion): string {
  if (question.kind === 'note') return '听辨单音：这是哪一个音？'
  if (question.kind === 'interval') {
    return `听辨音程（${question.playMode === 'melodic' ? '先后弹奏' : '同时弹奏'}）：这两个音构成什么音程？`
  }
  return '听辨和弦性质：这是哪种和弦？'
}

/** 答完题后的完整解析（同时用于错题本） */
export function describeEarQuestion(question: EarQuestion): string {
  if (question.kind === 'note') {
    return `这是 ${prettyMidiName(question.midi)}（${question.solfege}），在 C 大调音阶里是第 ${question.degreeNumber} 级「${question.degreeName}」。`
  }
  if (question.kind === 'interval') {
    const base = `${prettyMidiName(question.low)} 到 ${prettyMidiName(question.high)} 相距 ${question.semitones} 个半音，是${question.intervalName}。`
    return base + (INTERVAL_TIPS[question.semitones] ?? '')
  }
  return `${question.symbol} ${question.qualityLabel}（${question.notesText}），由「${question.formula}」叠成。${question.summary}`
}

/**
 * 听音出题器：每个题型、每个候选题（音名 / 音程 / 和弦性质 / 根音）都从洗牌牌堆中抽取，
 * 同轮不重复、跨轮也不连续重复；每道题的选项顺序也会重新洗牌。
 * 混合模式用牌堆随机决定题型，不会按固定顺序轮换。
 */
export function createEarQuestionGenerator(random: () => number = Math.random): EarQuestionGenerator {
  const nextKind = createDeck(KINDS, random)
  const nextNote = createDeck(EAR_NATURAL_NOTES, random)
  const nextInterval = createDeck(LESSON_INTERVALS, random)
  const nextQuality = createDeck(CHORD_QUALITIES, random)
  const rootDecks = new Map<ChordQualityId, () => string>()
  const stamp = Date.now()
  let seq = 0

  const nextRootFor = (quality: ChordQualityDef): string => {
    let deck = rootDecks.get(quality.id)
    if (!deck) {
      deck = createDeck(chordRootsForQuality(quality), random)
      rootDecks.set(quality.id, deck)
    }
    return deck()
  }

  const nextId = () => {
    seq += 1
    return `ear-${stamp}-${seq}`
  }

  const makeNote = (): EarNoteQuestion => {
    const note = nextNote()
    const options = shuffle(
      EAR_NATURAL_NOTES.map((item) => ({
        id: item.id,
        label: item.id,
        hint: item.solfege,
        color: NOTE_OPTION_COLOR,
      })),
      random,
    )
    return {
      id: nextId(),
      kind: 'note',
      prompt: '听一听，这是哪一个音？',
      badge: '单音 · 听辨音名',
      midi: note.midi,
      noteLabel: note.id,
      solfege: note.solfege,
      degreeName: note.degreeName,
      degreeNumber: note.degreeNumber,
      options,
      correctOptionId: note.id,
      correctLabel: `${note.id}（${note.solfege}）`,
    }
  }

  const makeInterval = (): EarIntervalQuestion => {
    const semitones = nextInterval()
    const low = INTERVAL_ROOTS[Math.min(INTERVAL_ROOTS.length - 1, Math.floor(random() * INTERVAL_ROOTS.length))]
    const playMode: IntervalPlayMode = random() < 0.5 ? 'melodic' : 'harmonic'
    const interval = intervalFromSemitones(semitones)!
    const options = shuffle(
      LESSON_INTERVALS.map((value) => {
        const info = intervalFromSemitones(value)!
        return { id: String(value), label: info.nameZh, color: info.color }
      }),
      random,
    )
    return {
      id: nextId(),
      kind: 'interval',
      prompt: '听一听，这是什么音程？',
      badge: `音程 · ${playMode === 'melodic' ? '先后弹奏' : '同时弹奏'}`,
      low,
      high: low + semitones,
      semitones,
      playMode,
      intervalName: interval.nameZh,
      options,
      correctOptionId: String(semitones),
      correctLabel: interval.nameZh,
    }
  }

  const makeChord = (): EarChordQuestion => {
    const quality = nextQuality()
    const root = nextRootFor(quality)
    const chord = buildChord(root, quality.id)
    const voicing = (chord.voicing ?? []).map((note) => note.midi)
    const options = shuffle(
      CHORD_QUALITIES.map((item) => ({
        id: item.id,
        label: item.nameZh,
        color: item.group === 'triad' ? TRIAD_OPTION_COLOR : SEVENTH_OPTION_COLOR,
      })),
      random,
    )
    return {
      id: nextId(),
      kind: 'chord',
      prompt: '听一听，这是哪种和弦？',
      badge: '和弦 · 同时弹奏',
      root,
      qualityId: quality.id,
      qualityLabel: quality.nameZh,
      symbol: chord.symbol,
      voicing,
      notesText: (chord.voicing ?? []).map((note) => note.prettyOctave).join(' · '),
      formula: quality.formula,
      summary: quality.summary,
      options,
      correctOptionId: quality.id,
      correctLabel: quality.nameZh,
    }
  }

  return {
    next(mode) {
      const kind: EarQuestionKind = mode === 'mixed' ? nextKind() : mode
      if (kind === 'note') return makeNote()
      if (kind === 'interval') return makeInterval()
      return makeChord()
    },
  }
}
