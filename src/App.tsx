import { useEffect } from 'react'
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Layout } from './components/Layout'
import type { HandoffLocationState } from './lib/navigation'
import { HomePage } from './pages/HomePage'
import { LessonPage } from './pages/LessonPage'
import { MePage } from './pages/MePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ToolPage } from './pages/ToolPage'
import { ToolsHubPage } from './pages/ToolsHubPage'

/** 立即滚动（临时关闭 CSS 的平滑滚动，避免返回课程时还在缓慢滚动） */
function instantScrollTo(top: number) {
  const root = document.documentElement
  const previous = root.style.scrollBehavior
  root.style.scrollBehavior = 'auto'
  window.scrollTo(0, top)
  root.style.scrollBehavior = previous
}

/**
 * 路由切换时的滚动管理：
 * - 从工具返回课程时（location.state.restoreScrollY）立即恢复到离开课程时的滚动位置
 * - 其他页面切换回到顶部
 */
function ScrollManager() {
  const location = useLocation()
  useEffect(() => {
    const state = (location.state ?? null) as HandoffLocationState | null
    if (typeof state?.restoreScrollY === 'number') {
      const y = state.restoreScrollY
      const id = window.setTimeout(() => instantScrollTo(y), 0)
      return () => window.clearTimeout(id)
    }
    instantScrollTo(0)
    // 只在路径变化时触发；查询参数变化（例如工具内切换标签）不重置滚动
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])
  return null
}

/** 路由表单独导出，方便测试用 MemoryRouter 包裹 */
export function AppRoutes() {
  return (
    <>
      <ScrollManager />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/lesson/:lessonId" element={<LessonPage />} />
          <Route path="/tools" element={<ToolsHubPage />} />
          <Route path="/tools/:toolId" element={<ToolPage />} />
          <Route path="/me" element={<MePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  )
}
