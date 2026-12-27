import type { SlotPattern } from '../../music/metronome'

export interface MetronomeGlyphProps {
  pattern: SlotPattern
  /** 渲染宽度（CSS px），高度按 56:30 的比例自动缩放 */
  width?: number
  className?: string
}

/**
 * 单拍节奏示意图：在每个细分格上画出音符头（发声）或空心小点（留空），
 * 三连音分组会标注“3”。只作视觉辅助，文字标签始终同时给出。
 */
export function MetronomeGlyph({ pattern, width = 56, className }: MetronomeGlyphProps) {
  const slots = Math.max(1, pattern.slots)
  const height = Math.round((width / 56) * 30)
  const xAt = (index: number) => (slots === 1 ? 28 : 8 + (index / (slots - 1)) * 40)

  return (
    <svg
      className={`metro-glyph ${className ?? ''}`.trim()}
      width={width}
      height={height}
      viewBox="0 0 56 30"
      aria-hidden="true"
      focusable="false"
    >
      <line x1="5" y1="26" x2="51" y2="26" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.2" strokeLinecap="round" />
      {Array.from({ length: slots }, (_, index) => {
        const x = xAt(index)
        const sounding = Boolean(pattern.sounding[index])
        return (
          <g key={index}>
            <line
              x1={x}
              y1="26"
              x2={x}
              y2="22.6"
              stroke="currentColor"
              strokeOpacity={sounding ? 0.55 : 0.22}
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            {sounding ? (
              <>
                <line
                  x1={x + 2.9}
                  y1="12.4"
                  x2={x + 2.9}
                  y2="3.4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <ellipse
                  cx={x}
                  cy="13.4"
                  rx="3.5"
                  ry="2.6"
                  transform={`rotate(-18 ${x} 13.4)`}
                  fill="currentColor"
                />
              </>
            ) : (
              <circle cx={x} cy="13.6" r="1.7" fill="none" stroke="currentColor" strokeOpacity="0.32" strokeWidth="1.1" />
            )}
          </g>
        )
      })}
      {pattern.triplet && (
        <text x="52.5" y="8" textAnchor="end" fontSize="8.5" fontWeight="800" fill="currentColor">
          3
        </text>
      )}
    </svg>
  )
}
