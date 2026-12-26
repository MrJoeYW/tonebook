import { useSyncExternalStore } from 'react'
import { getProgress, subscribeProgress } from './store'

/** 订阅持久化在 localStorage 里的学习进度 */
export function useProgress() {
  return useSyncExternalStore(subscribeProgress, getProgress, getProgress)
}
