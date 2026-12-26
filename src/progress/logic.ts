import type { ProgressState } from './store'
import { getLessonProgress } from './store'

/** 课程元数据里与解锁相关的部分 */
export interface UnlockRule {
  type: 'none' | 'lessons'
  lessonIds?: string[]
}

export function isLessonUnlocked(progress: ProgressState, unlock: UnlockRule): boolean {
  if (unlock.type === 'none') return true
  const required = unlock.lessonIds ?? []
  return required.every((id) => progress.lessons[id]?.completed === true)
}

export type LessonStatus = 'completed' | 'available' | 'locked'

export function getLessonStatus(progress: ProgressState, lesson: { id: string; unlock: UnlockRule }): LessonStatus {
  if (getLessonProgress(progress, lesson.id).completed) return 'completed'
  if (isLessonUnlocked(progress, lesson.unlock)) return 'available'
  return 'locked'
}

export function countCompletedLessons(progress: ProgressState, lessonIds: string[]): number {
  return lessonIds.filter((id) => progress.lessons[id]?.completed).length
}
