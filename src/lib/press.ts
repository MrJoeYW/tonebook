import { useEffect, useRef } from 'react'
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'

/** 指针抬起后等待浏览器补发 click 的宽限时间；指针按住多久都不会提前失效 */
export const POINTER_CLICK_RELEASE_GRACE_MS = 1000

export interface PointerLike {
  pointerType?: string
  button?: number
}

/** 只响应主指针（触摸 / 笔，或鼠标左键） */
export function isPrimaryPointer(event: PointerLike): boolean {
  return !(event.pointerType === 'mouse' && typeof event.button === 'number' && event.button !== 0)
}

/**
 * 记录每个按键（用数字标识）已经由 pointerdown 触发过、等待被吞掉的 click。
 * 每次按下分配唯一 token 并绑定 pointerId：长按到任意时长，抬起后的那个 click 都会被吞掉；
 * 只有 pointerup 之后才开始宽限清理，且只清理本次抬起对应的 token，不会误伤之后的新按键。
 * 多指同时按不同琴键或同一琴键也互不影响。
 */
export function usePointerClickGuard() {
  const pending = useRef(new Map<number, number[]>())
  const pointerOf = useRef(new Map<number, number>())
  const tokenSeq = useRef(0)
  const timers = useRef(new Set<number>())

  useEffect(() => {
    const pendingMap = pending.current
    const pointerMap = pointerOf.current
    const timerSet = timers.current

    const releaseTokensForPointer = (pointerId: number): Set<number> => {
      const tokens = new Set<number>()
      for (const list of pendingMap.values()) {
        for (const token of list) {
          if (pointerMap.get(token) === pointerId) tokens.add(token)
        }
      }
      return tokens
    }

    const removeTokens = (tokens: Set<number>) => {
      if (tokens.size === 0) return
      for (const [key, list] of pendingMap) {
        const next = list.filter((token) => !tokens.has(token))
        if (next.length === 0) pendingMap.delete(key)
        else pendingMap.set(key, next)
      }
      tokens.forEach((token) => pointerMap.delete(token))
    }

    const onPointerUp = (event: PointerEvent) => {
      const tokens = releaseTokensForPointer(event.pointerId ?? 0)
      if (tokens.size === 0) return
      // click 通常在 pointerup 之后紧跟着同步派发；给较慢的触摸浏览器留足宽限期
      const timer = window.setTimeout(() => {
        timerSet.delete(timer)
        removeTokens(tokens)
      }, POINTER_CLICK_RELEASE_GRACE_MS)
      timerSet.add(timer)
    }
    const onPointerCancel = (event: PointerEvent) => {
      removeTokens(releaseTokensForPointer(event.pointerId ?? 0))
    }

    window.addEventListener('pointerup', onPointerUp, true)
    window.addEventListener('pointercancel', onPointerCancel, true)
    return () => {
      window.removeEventListener('pointerup', onPointerUp, true)
      window.removeEventListener('pointercancel', onPointerCancel, true)
      timerSet.forEach((timer) => window.clearTimeout(timer))
      timerSet.clear()
      pendingMap.clear()
      pointerMap.clear()
    }
  }, [])

  return {
    markPointerDown(key: number, pointerId = 0) {
      tokenSeq.current += 1
      const token = tokenSeq.current
      const existing = pending.current.get(key)
      if (existing) existing.push(token)
      else pending.current.set(key, [token])
      pointerOf.current.set(token, pointerId)
    },
    shouldSuppressClick(key: number): boolean {
      const tokens = pending.current.get(key)
      if (!tokens || tokens.length === 0) return false
      const token = tokens.shift() as number
      if (tokens.length === 0) pending.current.delete(key)
      pointerOf.current.delete(token)
      return true
    },
  }
}

type PressEvent<E extends Element> = ReactPointerEvent<E> | ReactMouseEvent<E>

/**
 * 让按钮在 pointerdown 时立即响应，同时保留 click 兜底（键盘 Enter / 空格、读屏器、
 * 测试里的 fireEvent.click），并吞掉同一手势紧随的 click 避免触发两次。
 */
export function useImmediatePress<E extends Element = Element>(
  onPress: (event: PressEvent<E>) => void,
  enabled = true,
) {
  const guard = usePointerClickGuard()

  if (!enabled) return {}

  return {
    onPointerDown: (event: ReactPointerEvent<E>) => {
      if (!isPrimaryPointer(event)) return
      guard.markPointerDown(0, event.pointerId ?? 0)
      onPress(event)
    },
    onClick: (event: ReactMouseEvent<E>) => {
      if (guard.shouldSuppressClick(0)) return
      onPress(event)
    },
  }
}
