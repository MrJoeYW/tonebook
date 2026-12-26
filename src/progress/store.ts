export const STORAGE_KEY = 'tonebook:progress:v1'
/** 旧品牌名时期使用的存储键：只在读取时用于一次性迁移，不再写入 */
const LEGACY_STORAGE_KEY = 'yueli-shoutie:progress:v1'
export const PASS_RATIO = 0.6
const MAX_MISTAKES = 40

export interface LessonProgress {
  visited: boolean
  completed: boolean
  /** 历史最好成绩（百分比 0-100） */
  bestScore: number | null
  /** 最近一次成绩（百分比 0-100） */
  lastScore: number | null
  totalQuestions: number | null
  attempts: number
  taskDone: boolean
  lastVisitedAt: number | null
  completedAt: number | null
}

export interface MistakeRecord {
  id: string
  source: 'lesson' | 'ear-training'
  lessonId?: string
  questionId: string
  prompt: string
  chosen: string
  correct: string
  explanation: string
  createdAt: number
}

export interface EarTrainingStats {
  total: number
  correct: number
  streak: number
  bestStreak: number
}

export interface ProgressState {
  version: 1
  lessons: Record<string, LessonProgress>
  mistakes: MistakeRecord[]
  toolSettings: Record<string, unknown>
  earTraining: EarTrainingStats
  lastLessonId: string | null
}

type Listener = () => void

export function createEmptyProgress(): ProgressState {
  return {
    version: 1,
    lessons: {},
    mistakes: [],
    toolSettings: {},
    earTraining: { total: 0, correct: 0, streak: 0, bestStreak: 0 },
    lastLessonId: null,
  }
}

export function createEmptyLessonProgress(): LessonProgress {
  return {
    visited: false,
    completed: false,
    bestScore: null,
    lastScore: null,
    totalQuestions: null,
    attempts: 0,
    taskDone: false,
    lastVisitedAt: null,
    completedAt: null,
  }
}

function sanitizeLesson(raw: unknown): LessonProgress {
  const base = createEmptyLessonProgress()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Partial<LessonProgress>
  return {
    visited: Boolean(r.visited),
    completed: Boolean(r.completed),
    bestScore: typeof r.bestScore === 'number' ? r.bestScore : null,
    lastScore: typeof r.lastScore === 'number' ? r.lastScore : null,
    totalQuestions: typeof r.totalQuestions === 'number' ? r.totalQuestions : null,
    attempts: typeof r.attempts === 'number' && r.attempts >= 0 ? Math.trunc(r.attempts) : 0,
    taskDone: Boolean(r.taskDone),
    lastVisitedAt: typeof r.lastVisitedAt === 'number' ? r.lastVisitedAt : null,
    completedAt: typeof r.completedAt === 'number' ? r.completedAt : null,
  }
}

function sanitizeState(raw: unknown): ProgressState {
  const empty = createEmptyProgress()
  if (!raw || typeof raw !== 'object') return empty
  const r = raw as Partial<ProgressState>
  const lessons: Record<string, LessonProgress> = {}
  if (r.lessons && typeof r.lessons === 'object') {
    for (const [id, value] of Object.entries(r.lessons)) {
      lessons[id] = sanitizeLesson(value)
    }
  }
  const mistakes = Array.isArray(r.mistakes)
    ? r.mistakes.filter(
        (m): m is MistakeRecord =>
          Boolean(m) &&
          typeof m === 'object' &&
          typeof (m as MistakeRecord).id === 'string' &&
          typeof (m as MistakeRecord).prompt === 'string' &&
          typeof (m as MistakeRecord).correct === 'string',
      )
    : []
  const ear = r.earTraining && typeof r.earTraining === 'object' ? r.earTraining : empty.earTraining
  return {
    version: 1,
    lessons,
    mistakes: mistakes.slice(0, MAX_MISTAKES),
    toolSettings: r.toolSettings && typeof r.toolSettings === 'object' ? { ...r.toolSettings } : {},
    earTraining: {
      total: typeof ear.total === 'number' ? ear.total : 0,
      correct: typeof ear.correct === 'number' ? ear.correct : 0,
      streak: typeof ear.streak === 'number' ? ear.streak : 0,
      bestStreak: typeof ear.bestStreak === 'number' ? ear.bestStreak : 0,
    },
    lastLessonId: typeof r.lastLessonId === 'string' ? r.lastLessonId : null,
  }
}

function readStorage(): ProgressState {
  if (typeof window === 'undefined') return createEmptyProgress()
  try {
    let text = window.localStorage.getItem(STORAGE_KEY)
    if (!text) {
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY)
      if (legacy) {
        text = legacy
        try {
          window.localStorage.setItem(STORAGE_KEY, legacy)
        } catch {
          /* 迁移写入失败时仍使用旧数据 */
        }
      }
    }
    if (!text) return createEmptyProgress()
    return sanitizeState(JSON.parse(text))
  } catch {
    return createEmptyProgress()
  }
}

function writeStorage(state: ProgressState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    /* 隐私模式或空间不足时，至少保留内存中的进度 */
  }
}

let state: ProgressState = readStorage()
const listeners = new Set<Listener>()

function notify(): void {
  listeners.forEach((listener) => listener())
}

function commit(next: ProgressState): void {
  state = next
  writeStorage(state)
  notify()
}

export function subscribeProgress(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** 供 useSyncExternalStore 使用：状态对象只在变更时替换，引用保持稳定 */
export function getProgress(): ProgressState {
  return state
}

/** 从 localStorage 重新读取（多标签页或测试使用） */
export function reloadProgress(): void {
  state = readStorage()
  notify()
}

export function getLessonProgress(progress: ProgressState, lessonId: string): LessonProgress {
  return progress.lessons[lessonId] ?? createEmptyLessonProgress()
}

export function recordLessonVisit(lessonId: string): void {
  const now = Date.now()
  const prevLesson = getLessonProgress(state, lessonId)
  commit({
    ...state,
    lastLessonId: lessonId,
    lessons: {
      ...state.lessons,
      [lessonId]: {
        ...prevLesson,
        visited: true,
        lastVisitedAt: prevLesson.lastVisitedAt ?? now,
      },
    },
  })
}

export function recordQuizAttempt(
  lessonId: string,
  result: { correct: number; total: number; passed: boolean },
): void {
  const now = Date.now()
  const prevLesson = getLessonProgress(state, lessonId)
  const percent = result.total > 0 ? Math.round((result.correct / result.total) * 100) : 0
  const bestScore = prevLesson.bestScore === null ? percent : Math.max(prevLesson.bestScore, percent)
  const completed = prevLesson.completed || result.passed
  commit({
    ...state,
    lessons: {
      ...state.lessons,
      [lessonId]: {
        ...prevLesson,
        visited: true,
        completed,
        completedAt: prevLesson.completedAt ?? (result.passed ? now : null),
        bestScore,
        lastScore: percent,
        totalQuestions: result.total,
        attempts: prevLesson.attempts + 1,
      },
    },
  })
}

export function setTaskDone(lessonId: string, done: boolean): void {
  const prevLesson = getLessonProgress(state, lessonId)
  commit({
    ...state,
    lessons: {
      ...state.lessons,
      [lessonId]: { ...prevLesson, taskDone: done },
    },
  })
}

export function recordMistake(input: Omit<MistakeRecord, 'id' | 'createdAt'>): void {
  const id = `${input.source}:${input.lessonId ?? ''}:${input.questionId}`
  const record: MistakeRecord = { ...input, id, createdAt: Date.now() }
  const rest = state.mistakes.filter((m) => m.id !== id)
  commit({
    ...state,
    mistakes: [record, ...rest].slice(0, MAX_MISTAKES),
  })
}

export function clearMistakes(): void {
  commit({ ...state, mistakes: [] })
}

export function recordEarAnswer(correct: boolean): void {
  const prev = state.earTraining
  const streak = correct ? prev.streak + 1 : 0
  commit({
    ...state,
    earTraining: {
      total: prev.total + 1,
      correct: prev.correct + (correct ? 1 : 0),
      streak,
      bestStreak: Math.max(prev.bestStreak, streak),
    },
  })
}

export function resetEarTraining(): void {
  commit({
    ...state,
    earTraining: { total: 0, correct: 0, streak: 0, bestStreak: 0 },
  })
}

export function setToolSetting(tool: string, value: unknown): void {
  if (state.toolSettings[tool] === value) return
  commit({
    ...state,
    toolSettings: { ...state.toolSettings, [tool]: value },
  })
}

export function resetProgress(): void {
  commit(createEmptyProgress())
}

/** 导出当前进度为格式化 JSON 文本（用于备份 / 换机） */
export function exportProgress(): string {
  return JSON.stringify(state, null, 2)
}

export type ImportProgressResult = { ok: true } | { ok: false; error: string }

/** 从 JSON 文本导入进度：校验成功后整体替换当前进度并写回 localStorage */
export function importProgress(text: string): ImportProgressResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: '不是有效的 JSON 文本，请确认备份内容复制完整。' }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '备份内容格式不正确，需要是拾音导出的进度 JSON。' }
  }
  const raw = parsed as Partial<ProgressState>
  if (raw.version !== 1 || !raw.lessons || typeof raw.lessons !== 'object' || Array.isArray(raw.lessons)) {
    return { ok: false, error: '没有找到 version 或 lessons 字段，这不是拾音导出的进度备份。' }
  }
  commit(sanitizeState(parsed))
  return { ok: true }
}

export function passThreshold(total: number): number {
  return Math.max(1, Math.ceil(total * PASS_RATIO))
}

export function isQuizPassed(correct: number, total: number): boolean {
  return total > 0 && correct >= passThreshold(total)
}
