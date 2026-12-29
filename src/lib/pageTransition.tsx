import { createContext, forwardRef, useCallback, useContext, useRef } from 'react'
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { LinkProps } from 'react-router-dom'
import { TOOLS } from '../content/tools'

export type PageSlideDirection = 'forward' | 'backward'

export interface SlideNavigateOptions {
  state?: unknown
  replace?: boolean
  /** 省略时按起止路径自动判断；传 null 表示不使用滑动过渡 */
  direction?: PageSlideDirection | null
}

type SlideNavigate = (to: string, options?: SlideNavigateOptions) => void

interface ViewTransitionLike {
  finished: Promise<void>
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => ViewTransitionLike
}

interface PendingIntent {
  to: string
  options: SlideNavigateOptions
}

const PageTransitionContext = createContext<SlideNavigate | null>(null)

/** 只取路径部分，供方向判断使用（查询参数和 hash 不影响左右方向） */
function pathnameOf(to: string): string {
  const path = to.split('#')[0].split('?')[0]
  return path || '/'
}

/** 主导航中的所属分区：乐理（含课程页）= 0，工具 = 1，我的 = 2 */
function mainTabIndex(pathname: string): number | null {
  if (pathname === '/' || pathname.startsWith('/lesson/')) return 0
  if (pathname === '/tools' || pathname.startsWith('/tools/')) return 1
  if (pathname === '/me' || pathname.startsWith('/me/')) return 2
  return null
}

function toolIndex(pathname: string): number {
  return TOOLS.findIndex((tool) => tool.path === pathname)
}

/**
 * 判断一次导航应该向左还是向右滑：
 * - 主导航 / 工具体系按视觉顺序比较，序号变大 = forward（旧页左移，新页从右进）
 * - 工具箱进入具体工具视为 forward，返回工具箱视为 backward
 * - 同一分区内部但非工具切换（例如首页进入课程）不由这里强制加动画
 */
export function resolvePageSlideDirection(from: string, to: string): PageSlideDirection | null {
  const fromPath = pathnameOf(from)
  const toPath = pathnameOf(to)
  if (fromPath === toPath) return null

  const fromTool = toolIndex(fromPath)
  const toTool = toolIndex(toPath)
  if (fromTool >= 0 && toTool >= 0) return toTool > fromTool ? 'forward' : 'backward'
  if (fromPath === '/tools' && toTool >= 0) return 'forward'
  if (fromTool >= 0 && toPath === '/tools') return 'backward'

  const fromTab = mainTabIndex(fromPath)
  const toTab = mainTabIndex(toPath)
  if (fromTab === null || toTab === null || fromTab === toTab) return null
  return toTab > fromTab ? 'forward' : 'backward'
}

function canUsePageTransition(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false
  const doc = document as ViewTransitionDocument
  if (typeof doc.startViewTransition !== 'function') return false
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false
  }
  return true
}

/**
 * 全局页面滑动控制器：
 * - 路由仍由 React Router 提交，只在视觉层包一层 View Transition
 * - 过渡进行中再次点击时只保留最后一次目标，当前过渡结束后再执行，避免旧回调把页面带回上一页
 * - 不支持 View Transition 或用户选择减少动态效果时直接跳转
 */
export function PageTransitionProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const navigateRef = useRef(navigate)
  const pathRef = useRef(location.pathname)
  const activeRef = useRef<ViewTransitionLike | null>(null)
  const pendingRef = useRef<PendingIntent | null>(null)
  const runRef = useRef<(intent: PendingIntent) => void>(() => {})

  navigateRef.current = navigate
  pathRef.current = location.pathname

  runRef.current = (intent) => {
    const { to, options } = intent
    const automaticDirection = resolvePageSlideDirection(pathRef.current, to)
    const direction = options.direction === undefined ? automaticDirection : options.direction

    if (!direction || !canUsePageTransition()) {
      navigateRef.current(to, { state: options.state, replace: options.replace })
      return
    }

    const doc = document as ViewTransitionDocument
    const root = document.documentElement
    root.dataset.pageTransition = direction

    let transition: ViewTransitionLike
    try {
      transition = doc.startViewTransition!(() => {
        flushSync(() => {
          navigateRef.current(to, { state: options.state, replace: options.replace })
        })
      })
    } catch {
      delete root.dataset.pageTransition
      navigateRef.current(to, { state: options.state, replace: options.replace })
      return
    }

    activeRef.current = transition
    transition.finished
      .catch(() => undefined)
      .then(() => {
        if (activeRef.current !== transition) return
        activeRef.current = null
        const pending = pendingRef.current
        pendingRef.current = null
        if (pending) {
          runRef.current(pending)
        } else {
          delete root.dataset.pageTransition
        }
      })
  }

  const slideNavigate = useCallback<SlideNavigate>((to, options = {}) => {
    const intent: PendingIntent = { to, options }
    if (activeRef.current) {
      pendingRef.current = intent
      return
    }
    runRef.current(intent)
  }, [])

  return <PageTransitionContext.Provider value={slideNavigate}>{children}</PageTransitionContext.Provider>
}

/** 在过渡控制器内执行滑动导航；不在控制器内（例如单独渲染组件测试）时退化为普通跳转 */
export function useSlideNavigate(): SlideNavigate {
  const transitionNavigate = useContext(PageTransitionContext)
  const navigate = useNavigate()
  return useCallback<SlideNavigate>(
    (to, options = {}) => {
      if (transitionNavigate) {
        transitionNavigate(to, options)
        return
      }
      navigate(to, { state: options.state, replace: options.replace })
    },
    [navigate, transitionNavigate],
  )
}

type SlideLinkProps = Omit<LinkProps, 'to' | 'onClick' | 'viewTransition'> & {
  to: string
  onClick?: (event: ReactMouseEvent<HTMLAnchorElement>) => void
  slideDirection?: PageSlideDirection | null
}

/** 保留真实链接语义的滑动导航链接；修饰键 / 中键 / 新窗口打开仍交给浏览器 */
export const SlideLink = forwardRef<HTMLAnchorElement, SlideLinkProps>(function SlideLink(
  { to, onClick, replace, state, slideDirection, target, ...rest },
  ref,
) {
  const slideNavigate = useSlideNavigate()

  const handleClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) return
    if (event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return
    if (target && target !== '_self') return
    event.preventDefault()
    slideNavigate(to, { state, replace, direction: slideDirection })
  }

  return <Link ref={ref} to={to} target={target} replace={replace} state={state} {...rest} onClick={handleClick} />
})
