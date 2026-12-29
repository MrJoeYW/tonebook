import type { ToolDef } from '../content/tools'
import type { ToolId } from '../content/types'
import { SlideLink } from '../lib/pageTransition'
import { Icon } from './Icon'
import type { IconName } from './Icon'

export const TOOL_ICONS: Record<ToolId, IconName> = {
  piano: 'piano',
  fretboard: 'fretboard',
  chords: 'chords',
  circle: 'circle',
  'ear-training': 'ear',
  metronome: 'metronome',
}

export function ToolCard({ tool, compact = false }: { tool: ToolDef; compact?: boolean }) {
  return (
    <SlideLink to={tool.path} className={`tool-card tool-card-${tool.id} ${compact ? 'is-compact' : ''}`}>
      <div className="tool-card-head">
        <span className="tool-icon" aria-hidden="true">
          <Icon name={TOOL_ICONS[tool.id]} size={compact ? 22 : 25} />
        </span>
        <span className="tool-num">{tool.number}</span>
      </div>
      <h3>{tool.name}</h3>
      <p>{tool.description}</p>
      {!compact && (
        <ul className="tool-tags" aria-label="工具特性">
          {tool.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      )}
      <span className="tool-cta">
        {tool.cta}
        <Icon name="arrowRight" size={15} />
      </span>
    </SlideLink>
  )
}
