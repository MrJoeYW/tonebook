import { TOOLS } from '../content/tools'
import { useDocumentTitle } from '../lib/hooks'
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
      </div>
    </div>
  )
}
