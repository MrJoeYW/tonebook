import type { ProgressState } from './store'
import { getLessonProgress } from './store'

/** 课程元数据里的前置课程信息（只用于学习路径提示，不用于锁定课程） */
export interface UnlockRule {
  type: 'none' | 'lessons'
  lessonIds?: string[]
}

export type LessonStatus = 'completed' | 'available'

/** 当前版本不按前置课程锁定，所有课时均可直接进入；完成状态只取决于小练习是否通过 */
export function getLessonStatus(progress: ProgressState, lesson: { id: string }): LessonStatus {
  return getLessonProgress(progress, lesson.id).completed ? 'completed' : 'available'
}

export function countCompletedLessons(progress: ProgressState, lessonIds: string[]): number {
  return lessonIds.filter((id) => progress.lessons[id]?.completed).length
}
