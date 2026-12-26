import { useCallback, useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'

/** 页面标题，例如“音程 · 乐理手帖” */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · 乐理手帖` : '乐理手帖 · 把乐理弹给你听'
  }, [title])
}

/** 监听 prefers-reduced-motion，动画与轮播在用户选择减少动态效果时暂停自动播放 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const listener = (event: MediaQueryListEvent) => setReduced(event.matches)
    query.addEventListener?.('change', listener)
    return () => query.removeEventListener?.('change', listener)
  }, [])
  return reduced
}

const SESSION_PREFIX = 'yueli-shoutie:session:'

/**
 * 与 sessionStorage 同步的 state：在同一标签页内切换页面（如从课程跳到工具箱再返回）时保留交互选择。
 */
export function usePersistentState<T>(
  key: string,
  initial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    const fallback = () => (typeof initial === 'function' ? (initial as () => T)() : initial)
    if (typeof window === 'undefined') return fallback()
    try {
      const raw = window.sessionStorage.getItem(SESSION_PREFIX + key)
      if (raw !== null) return JSON.parse(raw) as T
    } catch {
      /* 忽略损坏的缓存 */
    }
    return fallback()
  })

  const update = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => {
      setValue((prev) => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
        try {
          window.sessionStorage.setItem(SESSION_PREFIX + key, JSON.stringify(resolved))
        } catch {
          /* 隐私模式等场景下忽略 */
        }
        return resolved
      })
    },
    [key],
  )

  return [value, update]
}

/** 步骤轮播：每隔 intervalMs 前进一步并循环 */
export function useStepCycle(
  length: number,
  intervalMs: number,
  playing = true,
): [number, (step: number) => void] {
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (!playing || length <= 1) return
    const id = window.setInterval(() => {
      setStep((prev) => (prev + 1) % length)
    }, intervalMs)
    return () => window.clearInterval(id)
  }, [length, intervalMs, playing])
  return [step, setStep]
}

/** 组件卸载时自动清理的定时器集合 */
export function useTimeoutBag() {
  const bag = useRef<number[]>([])
  const clearAll = useCallback(() => {
    bag.current.forEach((id) => window.clearTimeout(id))
    bag.current = []
  }, [])
  const set = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms)
    bag.current.push(id)
    return id
  }, [])
  useEffect(() => clearAll, [clearAll])
  return { set, clearAll }
}
