import { TOOLS } from '../content/tools'
import { useDocumentTitle } from '../lib/hooks'
import { Icon } from '../components/Icon'
import { ToolCard } from '../components/ToolCard'

export function ToolsHubPage() {
  useDocumentTitle('工具箱')
  return (
    <div className="page tools-hub-page">
      <section className="page-hero">
        <div className="container">
          <span className="eyebrow">工具箱 · TOOLBOX</span>
          <h1>六件随手可用的小乐器</h1>
          <p>不用按课程顺序，随时打开。课程里选中的和弦、音阶或单音，会在对应工具里继续亮着；节拍器与调音器也可以独立使用，调好节奏、对准音准再开始练习。</p>
        </div>
      </section>

      <div className="container">
        <div className="tool-grid tool-grid-hub">
          {TOOLS.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>

        <div className="tools-note-card">
          <div className="tools-note-item">
            <span className="tools-note-icon"><Icon name="target" size={19} /></span>
            <strong>从课程带着选择来</strong>
            <p>在课程的交互区点“在…中打开”，当前的和弦、音阶、调或单音会通过链接带进工具；点“返回第 N 课”会回到原来的滚动位置。</p>
          </div>
          <div className="tools-note-item">
            <span className="tools-note-icon"><Icon name="check" size={19} /></span>
            <strong>设置自动保存</strong>
            <p>钢琴的文字模式、指板显示的音阶与和弦、五度圈当前选中的调，都会记在本地，下次打开还是你离开时的样子。</p>
          </div>
          <div className="tools-note-item">
            <span className="tools-note-icon"><Icon name="ear" size={19} /></span>
            <strong>进度只存在本机</strong>
            <p>不需要注册账户。学习进度、错题本与听音统计都保存在浏览器 localStorage 中，清除浏览器数据会一并清除。</p>
          </div>
        </div>
      </div>
    </div>
  )
}
