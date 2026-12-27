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
