import type { ToolId } from '../content/types'
import { useOpenTool } from '../lib/navigation'
import type { QueryParams } from '../lib/navigation'
import { Icon } from './Icon'

export interface OpenInToolButtonProps {
  tool: ToolId
  params?: QueryParams
  fromLessonId?: string
  label: string
  variant?: 'outline' | 'ghost'
  className?: string
}

/** 从课程交互区或首页打开工具箱，并携带当前选择的查询参数 */
export function OpenInToolButton({
  tool,
  params,
  fromLessonId,
  label,
  variant = 'outline',
  className,
}: OpenInToolButtonProps) {
  const openTool = useOpenTool()
  return (
    <button
      type="button"
      className={`btn btn-${variant} btn-sm tool-link-btn ${className ?? ''}`}
      onClick={() => openTool(tool, params, fromLessonId)}
    >
      <span>{label}</span>
      <Icon name="external" size={15} />
    </button>
  )
}
