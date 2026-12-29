import { describe, expect, it } from 'vitest'
import { CHORD_QUALITIES } from '../chords'
import {
  createEarQuestionGenerator,
  describeEarQuestion,
  EAR_NATURAL_NOTES,
  EAR_REFERENCE_MIDI,
  earMistakePrompt,
  earOptionLabel,
  isEarPracticeMode,
} from '../earTraining'
import type { EarChordQuestion, EarIntervalQuestion, EarNoteQuestion } from '../earTraining'
import { LESSON_INTERVALS } from '../intervals'

/** 小型确定性随机数生成器，用于验证“随机但不固定”的出题序列 */
function seeded(seed: number): () => number {
  let value = seed >>> 0
  return () => {
    value += 0x6d2b79f5
    let t = value
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('听音出题器 · 单音', () => {
  it('每轮抽完七个白键音且不连续重复，选项顺序和正确答案位置都会变化', () => {
    const generator = createEarQuestionGenerator(seeded(7))
    const questions = Array.from({ length: 35 }, () => generator.next('note') as EarNoteQuestion)

    expect(EAR_REFERENCE_MIDI).toBe(60)
    for (let start = 0; start < questions.length; start += EAR_NATURAL_NOTES.length) {
      const round = questions.slice(start, start + EAR_NATURAL_NOTES.length)
      expect(new Set(round.map((q) => q.noteLabel))).toEqual(new Set(EAR_NATURAL_NOTES.map((n) => n.id)))
    }
    for (let i = 1; i < questions.length; i += 1) {
      expect(questions[i].noteLabel).not.toBe(questions[i - 1].noteLabel)
    }

    const optionOrders = new Set<string>()
    const correctIndexes = new Set<number>()
    for (const q of questions) {
      expect(q.kind).toBe('note')
      expect(q.options).toHaveLength(7)
      expect(new Set(q.options.map((o) => o.id)).size).toBe(7)
      expect(q.options.map((o) => o.id).sort()).toEqual(EAR_NATURAL_NOTES.map((n) => n.id).sort())
      expect(q.midi).toBeGreaterThanOrEqual(60)
      expect(q.midi).toBeLessThanOrEqual(71)
      expect(q.correctOptionId).toBe(q.noteLabel)
      expect(q.correctLabel).toBe(`${q.noteLabel}（${q.solfege}）`)
      optionOrders.add(q.options.map((o) => o.id).join(','))
      correctIndexes.add(q.options.findIndex((o) => o.id === q.correctOptionId))
      expect(describeEarQuestion(q)).toContain(q.degreeName)
      expect(earMistakePrompt(q)).toBe('听辨单音：这是哪一个音？')
    }
    expect(optionOrders.size).toBeGreaterThan(1)
    expect(correctIndexes.size).toBeGreaterThan(1)
    expect(earOptionLabel({ id: 'C', label: 'C', hint: 'Do', color: '#000' })).toBe('C（Do）')
  })
})

describe('听音出题器 · 音程', () => {
  it('每轮覆盖六个常用音程且不连续重复，根音、演奏方式与选项顺序随机', () => {
    const generator = createEarQuestionGenerator(seeded(11))
    const questions = Array.from({ length: 36 }, () => generator.next('interval') as EarIntervalQuestion)

    for (let start = 0; start < questions.length; start += LESSON_INTERVALS.length) {
      const round = questions.slice(start, start + LESSON_INTERVALS.length)
      expect(new Set(round.map((q) => q.semitones))).toEqual(new Set(LESSON_INTERVALS))
    }
    for (let i = 1; i < questions.length; i += 1) {
      expect(questions[i].semitones).not.toBe(questions[i - 1].semitones)
    }

    const optionOrders = new Set<string>()
    const correctIndexes = new Set<number>()
    const playModes = new Set<string>()
    const roots = new Set<number>()
    for (const q of questions) {
      expect(q.high - q.low).toBe(q.semitones)
      expect(q.options).toHaveLength(6)
      expect(q.options.map((o) => o.id).sort()).toEqual(LESSON_INTERVALS.map(String).sort())
      expect(q.options.some((o) => o.id === q.correctOptionId)).toBe(true)
      expect(describeEarQuestion(q)).toContain(`${q.semitones} 个半音`)
      expect(describeEarQuestion(q)).toContain(q.intervalName)
      expect(earMistakePrompt(q)).toContain(q.playMode === 'melodic' ? '先后弹奏' : '同时弹奏')
      optionOrders.add(q.options.map((o) => o.id).join(','))
      correctIndexes.add(q.options.findIndex((o) => o.id === q.correctOptionId))
      playModes.add(q.playMode)
      roots.add(q.low)
    }
    expect(optionOrders.size).toBeGreaterThan(1)
    expect(correctIndexes.size).toBeGreaterThan(1)
    expect(playModes).toEqual(new Set(['melodic', 'harmonic']))
    expect(roots.size).toBeGreaterThan(1)
  })
})

describe('听音出题器 · 和弦', () => {
  it('每轮覆盖全部和弦性质且不连续重复，根音、排列、选项顺序与正确答案位置随机', () => {
    const generator = createEarQuestionGenerator(seeded(23))
    const questions = Array.from({ length: 40 }, () => generator.next('chord') as EarChordQuestion)
    const allQualities = CHORD_QUALITIES.map((q) => q.id)

    for (let start = 0; start < questions.length; start += allQualities.length) {
      const round = questions.slice(start, start + allQualities.length)
      expect(new Set(round.map((q) => q.qualityId))).toEqual(new Set(allQualities))
    }
    for (let i = 1; i < questions.length; i += 1) {
      expect(questions[i].qualityId).not.toBe(questions[i - 1].qualityId)
    }

    const optionOrders = new Set<string>()
    const correctIndexes = new Set<number>()
    const roots = new Set<string>()
    for (const q of questions) {
      const quality = CHORD_QUALITIES.find((item) => item.id === q.qualityId)!
      expect(q.kind).toBe('chord')
      expect(q.options).toHaveLength(CHORD_QUALITIES.length)
      expect(q.options.map((o) => o.id).sort()).toEqual([...allQualities].sort())
      expect(q.options.some((o) => o.id === q.correctOptionId)).toBe(true)
      expect(q.qualityLabel).toBe(quality.nameZh)
      expect(q.voicing).toHaveLength(quality.roles.length)
      expect([...q.voicing].sort((a, b) => a - b)).toEqual(q.voicing)
      expect(q.notesText).not.toMatch(/##|bb|♯♯|♭♭/)
      const explanation = describeEarQuestion(q)
      expect(explanation).toContain(q.symbol)
      expect(explanation).toContain(quality.nameZh)
      expect(explanation).toContain(quality.formula)
      expect(earMistakePrompt(q)).toBe('听辨和弦性质：这是哪种和弦？')
      optionOrders.add(q.options.map((o) => o.id).join(','))
      correctIndexes.add(q.options.findIndex((o) => o.id === q.correctOptionId))
      roots.add(q.root)
    }
    expect(optionOrders.size).toBeGreaterThan(1)
    expect(correctIndexes.size).toBeGreaterThan(1)
    expect(roots.size).toBeGreaterThan(1)
  })
})

describe('听音出题器 · 混合模式', () => {
  it('每三个题型各出现一次，但题型排列随机变化，不是固定循环', () => {
    const generator = createEarQuestionGenerator(seeded(20261229))
    const questions = Array.from({ length: 60 }, () => generator.next('mixed'))

    for (let start = 0; start < questions.length; start += 3) {
      const round = questions.slice(start, start + 3)
      expect(new Set(round.map((q) => q.kind))).toEqual(new Set(['note', 'interval', 'chord']))
    }
    for (let i = 1; i < questions.length; i += 1) {
      expect(questions[i].kind).not.toBe(questions[i - 1].kind)
    }

    const patterns = new Set<string>()
    for (let start = 0; start < questions.length; start += 3) {
      patterns.add(questions.slice(start, start + 3).map((q) => q.kind).join('>'))
    }
    expect(patterns.size).toBeGreaterThan(1)
    // 三道题一组整体轮换之外，具体顺序也并非固定模板
    expect(patterns.has('note>interval>chord')).toBe(true)
    expect([...patterns].some((pattern) => pattern !== 'note>interval>chord')).toBe(true)
  })

  it('只接受合法的练习模式', () => {
    expect(['mixed', 'note', 'interval', 'chord'].every(isEarPracticeMode)).toBe(true)
    expect(isEarPracticeMode('scale')).toBe(false)
    expect(isEarPracticeMode(undefined)).toBe(false)
  })
})
