import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import type { ToolId } from '../content/types'
import { getLesson } from '../content'
import { TOOLS, getTool } from '../content/tools'
import { ChordExplorerTool } from '../components/tools/ChordExplorerTool'
import { EarTrainingTool } from '../components/tools/EarTrainingTool'
import { FretboardTool } from '../components/tools/FretboardTool'
import { MetronomeTool } from '../components/tools/MetronomeTool'
import { PianoTool } from '../components/tools/PianoTool'
import { CircleExplorer } from '../components/interactive/CircleExplorer'
import { Icon } from '../components/Icon'
import { TOOL_ICONS } from '../components/ToolCard'
import { useHandoff } from '../lib/navigation'
import { useDocumentTitle } from '../lib/hooks'
import { NotFoundPage } from './NotFoundPage'

function renderTool(id: ToolId) {
  switch (id) {
    case 'piano':
      return <PianoTool />
    case 'fretboard':
      return <FretboardTool />
    case 'chords':
      return <ChordExplorerTool />
    case 'circle':
      return (
        <div className="tool-panel">
          <CircleExplorer syncUrl persistKey="tool-circle" />
        </div>
      )
    case 'ear-training':
      return <EarTrainingTool />
    case 'metronome':
      return <MetronomeTool />
    default:
      return null
  }
}

export function ToolPage() {
  const { toolId } = useParams()
  const tool = toolId ? getTool(toolId) : undefined
  const location = useLocation()
  const navigate = useNavigate()
  const handoff = useHandoff()
  const fromLesson = handoff.fromLessonId ? getLesson(handoff.fromLessonId) : undefined
  useDocumentTitle(tool ? `${tool.name} · 工具箱` : '找不到页面')

  if (!tool) return <NotFoundPage />

  const switchTool = (id: ToolId) => {
    // 保留 location.state，这样在工具之间切换后仍能返回原来的课程
    navigate(`/tools/${id}`, { state: location.state })
  }

  return (
    <div className="page tool-page" data-tool={tool.id}>
      <div className="container">
        <div className="tool-topbar">
          {fromLesson ? (
            <Link
              to={`/lesson/${fromLesson.id}`}
              state={{ restoreScrollY: handoff.scrollY }}
              className="back-link"
              data-testid="back-to-lesson"
            >
              <Icon name="arrowLeft" size={15} />
              返回第 {fromLesson.number} 课 · {fromLesson.title}
            </Link>
          ) : (
            <Link to="/tools" className="back-link">
              <Icon name="arrowLeft" size={15} />
              工具箱
            </Link>
          )}
          {fromLesson && <span className="handoff-note">返回课程时会回到你离开时的位置</span>}
        </div>

        <header className="tool-header">
          <span className="tool-header-icon" aria-hidden="true">
            <Icon name={TOOL_ICONS[tool.id]} size={30} />
          </span>
          <div>
            <span className="eyebrow">工具箱 · {tool.number}</span>
            <h1>{tool.name}</h1>
            <p>{tool.description}</p>
          </div>
        </header>

        <nav className="tool-tabs" aria-label="切换工具">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tool-tab ${t.id === tool.id ? 'is-active' : ''}`}
              aria-current={t.id === tool.id ? 'page' : undefined}
              onClick={() => switchTool(t.id)}
            >
              <Icon name={TOOL_ICONS[t.id]} size={16} />
              <span>{t.short}</span>
            </button>
          ))}
        </nav>

        <div className="tool-body">{renderTool(tool.id)}</div>
      </div>
    </div>
  )
}
