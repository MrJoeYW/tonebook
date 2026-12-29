import { useCallback } from 'react'
import { useLocation } from 'react-router-dom'
import type { ToolId } from '../content/types'
import { useSlideNavigate } from './pageTransition'

export interface HandoffLocationState {
  /** 从哪一节课程跳转而来 */
  fromLessonId?: string
  /** 跳转时课程页面的滚动位置 */
  scrollY?: number
  /** 从工具返回课程时，需要恢复的滚动位置 */
  restoreScrollY?: number
}

export type QueryParams = Record<string, string | number | undefined | null>

export function toSearchString(params: QueryParams = {}): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

/** 打开工具箱页面，并记下来源课程与滚动位置 */
export function useOpenTool() {
  const navigate = useSlideNavigate()
  return useCallback(
    (tool: ToolId, params: QueryParams = {}, fromLessonId?: string) => {
      const state: HandoffLocationState = {
        fromLessonId,
        scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
      }
      navigate(`/tools/${tool}${toSearchString(params)}`, { state })
    },
    [navigate],
  )
}

/** 工具页读取跳转来源，并生成“返回第 N 课”的导航状态 */
export function useHandoff() {
  const location = useLocation()
  const state = (location.state ?? null) as HandoffLocationState | null
  return {
    fromLessonId: state?.fromLessonId ?? null,
    scrollY: typeof state?.scrollY === 'number' ? state.scrollY : 0,
    restoreScrollY: typeof state?.restoreScrollY === 'number' ? state.restoreScrollY : undefined,
  }
}
