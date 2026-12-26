import { Link, NavLink, Outlet } from 'react-router-dom'
import { lessonIds, lessons } from '../content'
import { countCompletedLessons } from '../progress/logic'
import { useProgress } from '../progress/useProgress'

export function BrandMark({ size = 38 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="11" fill="#1F4D3F" />
      <path d="M8 13.5h24M8 20h24M8 26.5h24" stroke="#FFF8EC" strokeOpacity="0.2" strokeWidth="1.2" />
      <circle cx="13.5" cy="26.5" r="4.4" fill="#FF9B5C" />
      <circle cx="20.5" cy="20" r="4.4" fill="#FF8FB8" />
      <circle cx="27.5" cy="13.5" r="4.4" fill="#86B9FF" />
      <circle cx="13.5" cy="26.5" r="1.6" fill="#1F4D3F" />
      <circle cx="20.5" cy="20" r="1.6" fill="#1F4D3F" />
      <circle cx="27.5" cy="13.5" r="1.6" fill="#1F4D3F" />
    </svg>
  )
}

export function Layout() {
  const progress = useProgress()
  const completed = countCompletedLessons(progress, lessonIds)
  const percent = Math.round((completed / lessons.length) * 100)

  return (
    <div className="site">
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand" aria-label="乐理手帖 · 返回学习路径">
            <BrandMark />
            <span className="brand-text">
              <strong>乐理手帖</strong>
              <small>把乐理弹给你听</small>
            </span>
          </Link>
          <nav className="site-nav" aria-label="主导航">
            <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
              学习路径
            </NavLink>
            <NavLink to="/tools" className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
              工具箱
            </NavLink>
          </nav>
          <Link
            to="/"
            className="header-progress"
            aria-label={`学习进度：已完成 ${completed} / ${lessons.length} 课，点击查看学习路径`}
            title="学习进度保存在当前浏览器"
          >
            <span className="header-progress-text">
              已完成 <strong>{completed}</strong> / {lessons.length}
            </span>
            <span className="header-progress-track" aria-hidden="true">
              <i style={{ width: `${percent}%` }} />
            </span>
          </Link>
        </div>
      </header>

      <main id="main-content" className="site-main" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <BrandMark size={34} />
            <div>
              <strong>乐理手帖</strong>
              <p>原创课程 · 无需登录 · 学习进度与错题只保存在这台设备上</p>
            </div>
          </div>
          <nav className="footer-nav" aria-label="页脚导航">
            <Link to="/">学习路径</Link>
            <Link to="/tools">工具箱</Link>
            <Link to="/tools/piano">虚拟钢琴</Link>
            <Link to="/tools/ear-training?tab=practice">听音练习</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
