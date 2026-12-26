import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { resetProgress } from '../progress/store'

// jsdom 没有实现这些滚动 API，用空函数替代，避免测试输出噪音
Object.defineProperty(window, 'scrollTo', { value: vi.fn(), writable: true, configurable: true })
Element.prototype.scrollIntoView = vi.fn()

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  resetProgress()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
