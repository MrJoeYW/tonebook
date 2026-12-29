import { describe, expect, it, vi } from 'vitest'
import {
  STORAGE_KEY,
  clearMistakes,
  exportProgress,
  getLessonProgress,
  getProgress,
  importProgress,
  isQuizPassed,
  passThreshold,
  recordEarAnswer,
  recordLessonVisit,
  recordMistake,
  recordQuizAttempt,
  resetProgress,
  setTaskDone,
  setToolSetting,
} from '../store'
import { getLessonStatus } from '../logic'
import { lessons } from '../../content'

const lesson1 = lessons[0]
const lesson2 = lessons[1]

describe('学习进度与持久化', () => {
  it('通过线为 60%：5 题至少答对 3 题', () => {
    expect(passThreshold(5)).toBe(3)
    expect(passThreshold(4)).toBe(3)
    expect(isQuizPassed(2, 5)).toBe(false)
    expect(isQuizPassed(3, 5)).toBe(true)
  })

  it('访问课程会记录 visited 与 lastLessonId', () => {
    expect(getProgress().lessons['lesson-1']).toBeUndefined()
    recordLessonVisit('lesson-1')
    const p = getLessonProgress(getProgress(), 'lesson-1')
    expect(p.visited).toBe(true)
    expect(p.completed).toBe(false)
    expect(getProgress().lastLessonId).toBe('lesson-1')
  })

  it('所有课程默认开放；通过小练习后标记完成，未通过不标记完成', () => {
    const p0 = getProgress()
    expect(getLessonStatus(p0, lesson1)).toBe('available')
    expect(getLessonStatus(p0, lesson2)).toBe('available')
    expect(lessons.every((lesson) => getLessonStatus(p0, lesson) === 'available')).toBe(true)

    recordQuizAttempt('lesson-1', { correct: 2, total: 5, passed: false })
    let p = getProgress()
    expect(p.lessons['lesson-1'].completed).toBe(false)
    expect(p.lessons['lesson-1'].attempts).toBe(1)
    expect(p.lessons['lesson-1'].lastScore).toBe(40)
    expect(getLessonStatus(p, lesson1)).toBe('available')
    expect(getLessonStatus(p, lessons[8])).toBe('available')

    recordQuizAttempt('lesson-1', { correct: 4, total: 5, passed: true })
    p = getProgress()
    expect(p.lessons['lesson-1'].completed).toBe(true)
    expect(p.lessons['lesson-1'].attempts).toBe(2)
    expect(p.lessons['lesson-1'].bestScore).toBe(80)
    expect(p.lessons['lesson-1'].lastScore).toBe(80)
    expect(p.lessons['lesson-1'].completedAt).not.toBeNull()
    expect(getLessonStatus(p, lesson1)).toBe('completed')
    expect(getLessonStatus(p, lesson2)).toBe('available')

    // 通过后再做一次低分，不取消已完成状态，但 bestScore 保留最高分
    recordQuizAttempt('lesson-1', { correct: 1, total: 5, passed: false })
    p = getProgress()
    expect(p.lessons['lesson-1'].completed).toBe(true)
    expect(p.lessons['lesson-1'].bestScore).toBe(80)
    expect(p.lessons['lesson-1'].lastScore).toBe(20)
  })

  it('课后任务勾选状态被保存', () => {
    setTaskDone('lesson-1', true)
    expect(getLessonProgress(getProgress(), 'lesson-1').taskDone).toBe(true)
    setTaskDone('lesson-1', false)
    expect(getLessonProgress(getProgress(), 'lesson-1').taskDone).toBe(false)
  })

  it('错题记录去重、清空，并限制数量', () => {
    recordMistake({
      source: 'lesson',
      lessonId: 'lesson-1',
      questionId: 'l1-q1',
      prompt: '第一题的题干',
      chosen: 'B',
      correct: 'A',
      explanation: '这是具体原因。',
    })
    recordMistake({
      source: 'lesson',
      lessonId: 'lesson-1',
      questionId: 'l1-q1',
      prompt: '第一题的题干',
      chosen: 'C',
      correct: 'A',
      explanation: '更新后的原因。',
    })
    let mistakes = getProgress().mistakes
    expect(mistakes).toHaveLength(1)
    expect(mistakes[0].chosen).toBe('C')
    expect(mistakes[0].explanation).toBe('更新后的原因。')

    for (let i = 0; i < 45; i += 1) {
      recordMistake({
        source: 'ear-training',
        questionId: `ear-${i}`,
        prompt: `听辨音程 ${i}`,
        chosen: '大二度',
        correct: '纯五度',
        explanation: '相距 7 个半音。',
      })
    }
    mistakes = getProgress().mistakes
    expect(mistakes).toHaveLength(40)
    expect(mistakes[0].questionId).toBe('ear-44')

    clearMistakes()
    expect(getProgress().mistakes).toEqual([])
  })

  it('听音统计：连对、最佳连对与正确率', () => {
    recordEarAnswer(true)
    recordEarAnswer(true)
    recordEarAnswer(true)
    recordEarAnswer(false)
    recordEarAnswer(true)
    const ear = getProgress().earTraining
    expect(ear.total).toBe(5)
    expect(ear.correct).toBe(4)
    expect(ear.streak).toBe(1)
    expect(ear.bestStreak).toBe(3)
  })

  it('工具设置保存在 toolSettings 中', () => {
    setToolSetting('piano', { labels: 'name', baseOctave: 3 })
    expect(getProgress().toolSettings.piano).toEqual({ labels: 'name', baseOctave: 3 })
  })

  it('进度写入 localStorage，刷新（重新加载模块）后仍然存在', async () => {
    recordLessonVisit('lesson-1')
    recordQuizAttempt('lesson-1', { correct: 5, total: 5, passed: true })
    setTaskDone('lesson-1', true)
    setToolSetting('fretboard', { kind: 'chord', root: 'A', quality: 'minor' })
    recordMistake({
      source: 'lesson',
      lessonId: 'lesson-1',
      questionId: 'l1-q2',
      prompt: '题干',
      chosen: 'A',
      correct: 'B',
      explanation: '原因',
    })

    const raw = window.localStorage.getItem(STORAGE_KEY)
    expect(raw).toBeTruthy()
    const saved = JSON.parse(raw as string) as { lessons: Record<string, { completed: boolean; taskDone: boolean }> }
    expect(saved.lessons['lesson-1'].completed).toBe(true)
    expect(saved.lessons['lesson-1'].taskDone).toBe(true)

    // 模拟刷新页面：重置模块注册表并重新加载进度模块（它从 localStorage 读取）
    vi.resetModules()
    const fresh = await import('../store')
    const reloaded = fresh.getProgress()
    expect(reloaded.lessons['lesson-1'].completed).toBe(true)
    expect(reloaded.lessons['lesson-1'].taskDone).toBe(true)
    expect(reloaded.lessons['lesson-1'].bestScore).toBe(100)
    expect(reloaded.mistakes).toHaveLength(1)
    expect(reloaded.toolSettings.fretboard).toEqual({ kind: 'chord', root: 'A', quality: 'minor' })
    fresh.resetProgress()
  })

  it('旧存储键 yueli-shoutie:progress:v1 的数据会迁移到新键', async () => {
    const legacy = {
      version: 1,
      lessons: {
        'lesson-1': {
          visited: true,
          completed: true,
          bestScore: 100,
          lastScore: 100,
          totalQuestions: 5,
          attempts: 1,
          taskDone: true,
          lastVisitedAt: 1,
          completedAt: 1,
        },
      },
      mistakes: [],
      toolSettings: {},
      earTraining: { total: 1, correct: 1, streak: 1, bestStreak: 1 },
      lastLessonId: 'lesson-1',
    }
    window.localStorage.removeItem(STORAGE_KEY)
    window.localStorage.setItem('yueli-shoutie:progress:v1', JSON.stringify(legacy))

    vi.resetModules()
    const fresh = await import('../store')
    const state = fresh.getProgress()
    expect(state.lessons['lesson-1'].completed).toBe(true)
    expect(state.earTraining.total).toBe(1)
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify(legacy))
    fresh.resetProgress()
  })

  it('损坏的本地数据不会导致应用崩溃', async () => {
    window.localStorage.setItem(STORAGE_KEY, '{broken json')
    vi.resetModules()
    const fresh = await import('../store')
    const state = fresh.getProgress()
    expect(state.version).toBe(1)
    expect(state.lessons).toEqual({})
    expect(state.mistakes).toEqual([])
  })

  it('导出进度为 JSON，可以完整导入到另一份（被清空后的）进度里', () => {
    recordLessonVisit('lesson-1')
    recordQuizAttempt('lesson-1', { correct: 5, total: 5, passed: true })
    setTaskDone('lesson-1', true)
    recordEarAnswer(true)
    const exported = exportProgress()
    expect(JSON.parse(exported).lessons['lesson-1'].completed).toBe(true)

    resetProgress()
    expect(getProgress().lessons['lesson-1']).toBeUndefined()

    const result = importProgress(exported)
    expect(result).toEqual({ ok: true })
    expect(getProgress().lessons['lesson-1']).toMatchObject({ completed: true, taskDone: true, bestScore: 100 })
    expect(getProgress().earTraining.total).toBe(1)
    // 导入后写入 localStorage，刷新后仍在
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) as string) as { lessons: Record<string, { completed: boolean }> }
    expect(saved.lessons['lesson-1'].completed).toBe(true)
  })

  it('导入无效内容时给出具体错误，且不会覆盖现有进度', () => {
    recordLessonVisit('lesson-1')
    recordQuizAttempt('lesson-1', { correct: 5, total: 5, passed: true })

    expect(importProgress('{broken json')).toEqual({
      ok: false,
      error: '不是有效的 JSON 文本，请确认备份内容复制完整。',
    })
    expect(importProgress('[]')).toEqual({
      ok: false,
      error: '备份内容格式不正确，需要是拾音导出的进度 JSON。',
    })
    expect(importProgress('{"foo":1}')).toEqual({
      ok: false,
      error: '没有找到 version 或 lessons 字段，这不是拾音导出的进度备份。',
    })
    // 现有进度保持不变
    expect(getProgress().lessons['lesson-1'].completed).toBe(true)

    // 合法 JSON 中的脏数据会被清洗，不会让应用崩溃
    const result = importProgress('{"version":1,"lessons":{"lesson-2":{"visited":true,"completed":0,"bestScore":"oops"}}}')
    expect(result).toEqual({ ok: true })
    expect(getProgress().lessons['lesson-2']).toMatchObject({ visited: true, completed: false, bestScore: null })
    expect(getProgress().lessons['lesson-1']).toBeUndefined()
  })

  it('resetProgress 清空所有记录', () => {
    recordLessonVisit('lesson-1')
    recordEarAnswer(true)
    resetProgress()
    const p = getProgress()
    expect(p.lessons).toEqual({})
    expect(p.earTraining.total).toBe(0)
    expect(p.lastLessonId).toBeNull()
  })
})
