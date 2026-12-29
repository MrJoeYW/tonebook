import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import {
  PageTransitionProvider,
  SlideLink,
  resolvePageSlideDirection,
} from '../pageTransition'

afterEach(() => {
  Reflect.deleteProperty(document, 'startViewTransition')
  delete document.documentElement.dataset.pageTransition
})

function installFakeViewTransitions() {
  const transitions: Array<{ finish: () => void }> = []
  const start = vi.fn((update: () => void | Promise<void>) => {
    let resolveFinished!: () => void
    const finished = new Promise<void>((resolve) => {
      resolveFinished = resolve
    })
    transitions.push({ finish: () => resolveFinished() })
    // 模拟浏览器：提交回调更新 DOM，动画在之后才结束
    void update()
    return { finished, ready: Promise.resolve(), updateCallbackDone: Promise.resolve() }
  })
  Object.defineProperty(document, 'startViewTransition', {
    value: start,
    configurable: true,
    writable: true,
  })
  return { start, transitions }
}

function SlideScene() {
  const location = useLocation()
  return (
    <div>
      <output data-testid="path">{location.pathname}</output>
      <SlideLink to="/tools">去工具</SlideLink>
      <SlideLink to="/me">去我的</SlideLink>
      <SlideLink to="/">去乐理</SlideLink>
    </div>
  )
}

function renderSlideScene(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <PageTransitionProvider>
        <SlideScene />
      </PageTransitionProvider>
    </MemoryRouter>,
  )
}

describe('resolvePageSlideDirection', () => {
  it('主导航按 乐理 → 工具 → 我的 的视觉顺序判断方向，课程页算作乐理', () => {
    expect(resolvePageSlideDirection('/', '/tools')).toBe('forward')
    expect(resolvePageSlideDirection('/lesson/lesson-1', '/tools')).toBe('forward')
    expect(resolvePageSlideDirection('/tools', '/me')).toBe('forward')
    expect(resolvePageSlideDirection('/me', '/tools')).toBe('backward')
    expect(resolvePageSlideDirection('/tools', '/lesson/lesson-1')).toBe('backward')
    expect(resolvePageSlideDirection('/me', '/')).toBe('backward')
  })

  it('工具栏按六个工具的排列判断方向，并忽略查询参数与 hash', () => {
    expect(resolvePageSlideDirection('/tools/piano', '/tools/chords?a=1#top')).toBe('forward')
    expect(resolvePageSlideDirection('/tools/metronome?x=1', '/tools/piano')).toBe('backward')
    expect(resolvePageSlideDirection('/tools/fretboard', '/tools/fretboard?x=1')).toBeNull()
  })

  it('工具栏与工具箱、课程、我的之间保持一致的进入 / 返回方向', () => {
    expect(resolvePageSlideDirection('/tools', '/tools/piano')).toBe('forward')
    expect(resolvePageSlideDirection('/tools/piano', '/tools')).toBe('backward')
    expect(resolvePageSlideDirection('/lesson/lesson-1', '/tools/piano')).toBe('forward')
    expect(resolvePageSlideDirection('/tools/piano', '/lesson/lesson-1')).toBe('backward')
    expect(resolvePageSlideDirection('/me', '/tools/piano')).toBe('backward')
    expect(resolvePageSlideDirection('/tools/piano', '/me')).toBe('forward')
  })

  it('同一分区内的普通跳转不强制左右滑动', () => {
    expect(resolvePageSlideDirection('/', '/lesson/lesson-1')).toBeNull()
    expect(resolvePageSlideDirection('/lesson/lesson-1', '/lesson/lesson-2')).toBeNull()
    expect(resolvePageSlideDirection('/tools/piano', '/tools/not-a-tool')).toBeNull()
  })
})

describe('PageTransitionProvider + SlideLink', () => {
  it('按方向设置过渡属性并同步提交页面，过渡中连续点击只保留最后一次目标', async () => {
    const { start, transitions } = installFakeViewTransitions()
    renderSlideScene('/')

    fireEvent.click(screen.getByRole('link', { name: '去工具' }))
    expect(document.documentElement.dataset.pageTransition).toBe('forward')
    expect(screen.getByTestId('path')).toHaveTextContent('/tools')
    expect(start).toHaveBeenCalledTimes(1)

    // 第一段还在动画中又点了「我的」：先只记录下来，不再开启并行过渡
    fireEvent.click(screen.getByRole('link', { name: '去我的' }))
    expect(start).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('path')).toHaveTextContent('/tools')

    await act(async () => {
      transitions[0].finish()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(start).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('path')).toHaveTextContent('/me')
    expect(document.documentElement.dataset.pageTransition).toBe('forward')

    await act(async () => {
      transitions[1].finish()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(document.documentElement.dataset.pageTransition).toBeUndefined()

    fireEvent.click(screen.getByRole('link', { name: '去乐理' }))
    expect(start).toHaveBeenCalledTimes(3)
    expect(screen.getByTestId('path')).toHaveTextContent('/')
    expect(document.documentElement.dataset.pageTransition).toBe('backward')
  })

  it('不支持 View Transition 时直接跳转', () => {
    renderSlideScene('/')
    fireEvent.click(screen.getByRole('link', { name: '去我的' }))
    expect(screen.getByTestId('path')).toHaveTextContent('/me')
    expect(document.documentElement.dataset.pageTransition).toBeUndefined()
  })
})
