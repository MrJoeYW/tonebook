import { useLocation } from 'react-router-dom'
import { TOOLS } from '../content/tools'
import { SlideLink } from '../lib/pageTransition'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { TOOL_ICONS } from './ToolCard'

interface BottomNavItem {
  to: string
  label: string
  icon: IconName
  testId: string
  match: (pathname: string) => boolean
}

const NAV_ITEMS: BottomNavItem[] = [
  {
    to: '/',
    label: '乐理',
    icon: 'book',
    testId: 'learn',
    match: (pathname) => pathname === '/' || pathname.startsWith('/lesson/'),
  },
  {
    to: '/tools',
    label: '工具',
    icon: 'tool',
    testId: 'tools',
    match: (pathname) => pathname === '/tools',
  },
  {
    to: '/me',
    label: '我的',
    icon: 'user',
    testId: 'me',
    match: (pathname) => pathname === '/me' || pathname.startsWith('/me/'),
  },
]

/**
 * 底部浮动主导航：固定在最上层，磨砂玻璃胶囊 + 选中项深色标签展开。
 * - 主导航：乐理 / 工具 / 我的
 * - 具体工具页：切换为六个工具（钢琴 / 指板 / 和弦 / 五度圈 / 听音 / 节拍器）
 */
export function BottomNav() {
  const location = useLocation()
  const { pathname } = location
  const activeTool = TOOLS.find((tool) => pathname === tool.path)

  if (activeTool) {
    return (
      <nav className="bottom-nav bottom-nav-tools" aria-label="工具切换">
        <div className="bottom-nav-shell is-tools">
          {TOOLS.map((tool) => {
            const active = tool.id === activeTool.id
            return (
              <SlideLink
                key={tool.id}
                to={tool.path}
                state={location.state}
                className={`bottom-nav-item ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                aria-label={tool.short}
                title={tool.short}
                data-testid={`tool-nav-${tool.id}`}
                onClick={(event) => {
                  if (!active) return
                  event.preventDefault()
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              >
                <span className="bottom-nav-icon" aria-hidden="true">
                  <Icon name={TOOL_ICONS[tool.id]} size={20} />
                </span>
                <span className="bottom-nav-label">{tool.short}</span>
              </SlideLink>
            )
          })}
        </div>
      </nav>
    )
  }

  return (
    <nav className="bottom-nav" aria-label="主导航">
      <div className="bottom-nav-shell">
        {NAV_ITEMS.map((item) => {
          const active = item.match(pathname)
          return (
            <SlideLink
              key={item.to}
              to={item.to}
              className={`bottom-nav-item ${active ? 'is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              data-testid={`bottom-nav-${item.testId}`}
              onClick={(event) => {
                if (pathname !== item.to) return
                event.preventDefault()
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            >
              <span className="bottom-nav-icon" aria-hidden="true">
                <Icon name={item.icon} size={22} />
              </span>
              <span className="bottom-nav-label">{item.label}</span>
            </SlideLink>
          )
        })}
      </div>
    </nav>
  )
}
