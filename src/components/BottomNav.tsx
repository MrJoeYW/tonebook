import { Link, useLocation } from 'react-router-dom'
import { Icon } from './Icon'
import type { IconName } from './Icon'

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
    match: (pathname) => pathname === '/tools' || pathname.startsWith('/tools/'),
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
 * 底部浮动主导航：固定在最上层，磨砂玻璃胶囊 + 选中项黑色标签展开（图标 + 文字）。
 * 乐理覆盖学习路径与课程页；工具覆盖工具箱与各工具页；我的为个人学习记录页。
 */
export function BottomNav() {
  const { pathname } = useLocation()

  return (
    <nav className="bottom-nav" aria-label="主导航">
      <div className="bottom-nav-shell">
        {NAV_ITEMS.map((item) => {
          const active = item.match(pathname)
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`bottom-nav-item ${active ? 'is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              data-testid={`bottom-nav-${item.testId}`}
              onClick={() => {
                if (active && pathname === item.to) window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            >
              <span className="bottom-nav-icon" aria-hidden="true">
                <Icon name={item.icon} size={22} />
              </span>
              <span className="bottom-nav-label">{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
