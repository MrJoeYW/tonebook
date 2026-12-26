import { Link } from 'react-router-dom'
import { BrandMark } from '../components/Layout'
import { Icon } from '../components/Icon'

export function NotFoundPage() {
  return (
    <div className="page container narrow-page">
      <div className="notfound-panel">
        <BrandMark size={54} />
        <span className="eyebrow">404 · 走错琴房了</span>
        <h1>这里没有可学习的内容</h1>
        <p>链接可能写错了，或者这一课已经搬到了别处。回到学习路径，从最近的课程继续吧。</p>
        <div className="notfound-actions">
          <Link to="/" className="btn btn-primary">
            <Icon name="arrowLeft" size={16} />
            返回学习路径
          </Link>
          <Link to="/tools" className="btn btn-outline">
            去工具箱看看
          </Link>
        </div>
      </div>
    </div>
  )
}
