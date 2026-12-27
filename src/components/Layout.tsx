import { Outlet } from 'react-router-dom'
import { BottomNav } from './BottomNav'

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
  return (
    <div className="site">
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <main id="main-content" className="site-main" tabIndex={-1}>
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
