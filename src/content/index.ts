import Lesson01, { meta as meta01 } from './lessons/01-note-names.mdx'
import Lesson02, { meta as meta02 } from './lessons/02-semitone-fretboard.mdx'
import Lesson03, { meta as meta03 } from './lessons/03-beat-tempo-note-values.mdx'
import Lesson04, { meta as meta04 } from './lessons/04-time-signature-strong-weak.mdx'
import Lesson05, { meta as meta05 } from './lessons/05-rhythm-patterns-syncopation.mdx'
import Lesson06, { meta as meta06 } from './lessons/06-intervals.mdx'
import Lesson07, { meta as meta07 } from './lessons/07-major-minor-scales.mdx'
import Lesson08, { meta as meta08 } from './lessons/08-triads.mdx'
import Lesson09, { meta as meta09 } from './lessons/09-chord-progressions.mdx'
import Lesson10, { meta as meta10 } from './lessons/10-circle-of-fifths.mdx'
import Lesson11, { meta as meta11 } from './lessons/11-sevenths-inversions-modes.mdx'
import type { Lesson, LessonMeta, ModuleGroup } from './types'

const MODULE_INFO: Array<{ name: string; nameEn: string; description: string }> = [
  { name: '准备篇', nameEn: 'FOUNDATIONS', description: '从七个音名出发，认识钢琴键盘与吉他指板上的最小距离。' },
  { name: '节奏篇', nameEn: 'RHYTHM', description: '从拍子、音符时值与拍号出发，让节奏和音高一样看得见、数得清、拍得准。' },
  { name: '旋律篇', nameEn: 'MELODY', description: '学会测量两个音之间的距离，再用全音与半音搭出大调和小调。' },
  { name: '和弦篇', nameEn: 'HARMONY', description: '把音叠起来：从三和弦到流行音乐里最常用的和弦进行。' },
  { name: '进阶篇', nameEn: 'ADVANCED', description: '用五度圈看懂十二个调，再推开七和弦、转位与调式的大门。' },
]

function toLesson(Content: Lesson['Content'], meta: LessonMeta): Lesson {
  return { ...meta, Content }
}

export const lessons: Lesson[] = [
  toLesson(Lesson01, meta01),
  toLesson(Lesson02, meta02),
  toLesson(Lesson03, meta03),
  toLesson(Lesson04, meta04),
  toLesson(Lesson05, meta05),
  toLesson(Lesson06, meta06),
  toLesson(Lesson07, meta07),
  toLesson(Lesson08, meta08),
  toLesson(Lesson09, meta09),
  toLesson(Lesson10, meta10),
  toLesson(Lesson11, meta11),
]

export const lessonsById: Record<string, Lesson> = Object.fromEntries(lessons.map((l) => [l.id, l]))

export const lessonIds: string[] = lessons.map((l) => l.id)

export const modules: ModuleGroup[] = MODULE_INFO.map((info) => ({
  ...info,
  lessons: lessons.filter((l) => l.module === info.name),
}))

export function getLesson(idOrSlug: string | undefined): Lesson | undefined {
  if (!idOrSlug) return undefined
  return lessonsById[idOrSlug] ?? lessons.find((l) => l.slug === idOrSlug)
}

export function getLessonIndex(idOrSlug: string | undefined): number {
  return lessons.findIndex((l) => l.id === idOrSlug || l.slug === idOrSlug)
}

export function getPreviousLesson(id: string): Lesson | undefined {
  const index = getLessonIndex(id)
  return index > 0 ? lessons[index - 1] : undefined
}

export function getNextLesson(id: string): Lesson | undefined {
  const index = getLessonIndex(id)
  return index >= 0 && index < lessons.length - 1 ? lessons[index + 1] : undefined
}

/** 解锁课程需要的前置课程标题，用于提示文案 */
export function describeUnlockRequirement(lesson: Lesson): string {
  const ids = lesson.unlock.lessonIds ?? []
  if (ids.length === 0) return ''
  const numbers = ids.map((id) => lessonsById[id]?.number).filter((n): n is number => typeof n === 'number')
  return numbers.map((n) => `第 ${n} 课`).join('、')
}

export const TOTAL_QUIZ_QUESTIONS = lessons.reduce((sum, l) => sum + l.quiz.length, 0)
