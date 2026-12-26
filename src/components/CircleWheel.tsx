import { useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { CIRCLE_SLOTS, keyInfo } from '../music/circle'

export interface CircleCenterLabel {
  root: string
  sub: string
  signature: string
}

export interface CircleWheelProps {
  selectedIndex: number
  /** 提供后圆盘可点击，并支持方向键旋转选择 */
  onSelect?: (index: number) => void
  disabled?: boolean
  /** 是否同时高亮内圈的关系小调 */
  highlightMinor?: boolean
  centerLabel?: CircleCenterLabel
  ariaLabel?: string
  testId?: string
  className?: string
}

const CENTER = 260
const VIEW = 520
const OUTER_DECOR = 254
const MAJOR_OUT = 246
const MAJOR_IN = 162
const MINOR_OUT = 156
const MINOR_IN = 86
const CENTER_R = 78
const HALF_SPAN = 13.1

function pt(radius: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180
  return [CENTER + radius * Math.sin(rad), CENTER - radius * Math.cos(rad)]
}

function sectorPath(rOuter: number, rInner: number, centerDeg: number): string {
  const a1 = centerDeg - HALF_SPAN
  const a2 = centerDeg + HALF_SPAN
  const [x1, y1] = pt(rOuter, a1)
  const [x2, y2] = pt(rOuter, a2)
  const [x3, y3] = pt(rInner, a2)
  const [x4, y4] = pt(rInner, a1)
  return `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`
}

/**
 * 五度圈 SVG 圆盘：外圈十二个大调，内圈关系小调，中心显示当前调。
 * 提供 onSelect 时，每个扇区都是可聚焦按钮，可用方向键顺时针 / 逆时针旋转。
 */
export function CircleWheel({
  selectedIndex,
  onSelect,
  disabled = false,
  highlightMinor = false,
  centerLabel,
  ariaLabel = '五度圈',
  testId,
  className,
}: CircleWheelProps) {
  const interactive = Boolean(onSelect) && !disabled
  const safeSelected = ((selectedIndex % 12) + 12) % 12
  const [focusIndex, setFocusIndex] = useState(safeSelected)
  const safeFocus = ((focusIndex % 12) + 12) % 12
  const refs = useRef<Array<SVGGElement | null>>([])

  const moveFocus = (next: number) => {
    const n = ((next % 12) + 12) % 12
    setFocusIndex(n)
    refs.current[n]?.focus?.()
  }

  const handleKeyDown = (event: KeyboardEvent<SVGGElement>, index: number) => {
    if (!interactive) return
    switch (event.key) {
      case 'Enter':
      case ' ':
        event.preventDefault()
        onSelect?.(index)
        break
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault()
        moveFocus(index + 1)
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault()
        moveFocus(index - 1)
        break
      case 'Home':
        event.preventDefault()
        moveFocus(0)
        break
      case 'End':
        event.preventDefault()
        moveFocus(11)
        break
      default:
        break
    }
  }

  const selectedSlot = CIRCLE_SLOTS[safeSelected]
  const selectedInfo = keyInfo(selectedSlot.major)
  const center = centerLabel ?? {
    root: selectedInfo.majorPretty,
    sub: '大调',
    signature: selectedInfo.accidentalCount === 0 ? '无升降号' : `${selectedInfo.shortSignature} 调号`,
  }

  return (
    <div className={`circle-wheel-wrap ${interactive ? 'is-interactive' : 'is-static'} ${className ?? ''}`}>
      <svg
        data-testid={testId ?? 'circle-wheel'}
        className="circle-wheel-svg"
        viewBox={`0 0 ${VIEW} ${VIEW}`}
        style={{ aspectRatio: '1 / 1' }}
        role={interactive ? 'group' : 'img'}
        aria-label={ariaLabel}
      >
        <circle cx={CENTER} cy={CENTER} r={OUTER_DECOR} fill="none" stroke="#D8CCBA" strokeWidth={1.2} strokeDasharray="2 7" />
        <circle cx={CENTER} cy={CENTER} r={MAJOR_OUT} fill="#FFFDF8" stroke="#D8CCBA" strokeWidth={1.2} />

        {CIRCLE_SLOTS.map((slot, i) => {
          const deg = i * 30
          const info = keyInfo(slot.major)
          const isSelected = i === safeSelected
          const [mx, my] = pt((MAJOR_OUT + MAJOR_IN) / 2, deg)
          const [sx, sy] = pt(MAJOR_IN + 15, deg)
          const [nx, ny] = pt((MINOR_OUT + MINOR_IN) / 2, deg)
          const labelSize = slot.majorLabel.length >= 5 ? 15 : slot.majorLabel.length >= 3 ? 17 : 19.5
          const isFocusable = interactive && i === safeFocus
          const aria = `${slot.majorLabel} 大调，关系小调 ${slot.minorLabel}，调号：${info.signatureZh}`
          return (
            <g
              key={slot.index}
              ref={(node) => {
                refs.current[i] = node
              }}
              className={`circle-wedge ${isSelected ? 'is-selected' : ''}`}
              data-testid={`circle-key-${slot.major}`}
              data-major={slot.major}
              role={interactive ? 'button' : undefined}
              tabIndex={interactive ? (isFocusable ? 0 : -1) : undefined}
              aria-label={interactive ? aria : undefined}
              aria-pressed={interactive ? isSelected : undefined}
              onClick={interactive ? () => onSelect?.(i) : undefined}
              onKeyDown={interactive ? (event) => handleKeyDown(event, i) : undefined}
              onFocus={interactive ? () => setFocusIndex(i) : undefined}
            >
              {!interactive && <title>{aria}</title>}
              <path
                className="circle-sector circle-sector-major"
                d={sectorPath(MAJOR_OUT - 1, MAJOR_IN + 1, deg)}
                fill={isSelected ? '#1F4D3F' : '#FFFDF8'}
                stroke={isSelected ? '#173D31' : '#DDD2C1'}
                strokeWidth={1.3}
              />
              <path
                className={`circle-sector circle-sector-minor ${isSelected && highlightMinor ? 'is-minor-active' : ''}`}
                d={sectorPath(MINOR_OUT, MINOR_IN, deg)}
                fill={isSelected && highlightMinor ? '#9CCFB7' : isSelected ? '#DCEBE1' : '#F3EDE2'}
                stroke="#DDD2C1"
                strokeWidth={1.1}
              />
              <text
                x={mx}
                y={my - 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={labelSize}
                fontWeight={700}
                fill={isSelected ? '#FFF9EF' : '#251F19'}
                pointerEvents="none"
                style={{ fontFamily: 'inherit' }}
              >
                {slot.majorLabel}
              </text>
              <text
                x={sx}
                y={sy}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={10.5}
                fontWeight={600}
                fill={isSelected ? '#CFE4D8' : '#8B7E70'}
                pointerEvents="none"
                style={{ fontFamily: 'inherit' }}
              >
                {slot.shortSignature === '0' ? '无升降号' : slot.shortSignature}
              </text>
              <text
                x={nx}
                y={ny}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={slot.minorLabel.length >= 6 ? 10.5 : slot.minorLabel.length >= 4 ? 11.5 : 13}
                fontWeight={isSelected ? 700 : 500}
                fill={isSelected ? '#173D31' : '#6F6256'}
                pointerEvents="none"
                style={{ fontFamily: 'inherit' }}
              >
                {slot.minorLabel}
              </text>
            </g>
          )
        })}

        {/* 中心圆 */}
        <circle cx={CENTER} cy={CENTER} r={CENTER_R + 5} fill="#FFFDF8" stroke="#E3D8C7" strokeWidth={1} />
        <circle cx={CENTER} cy={CENTER} r={CENTER_R} fill="#1F4D3F" />
        <text
          x={CENTER}
          y={CENTER - 14}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={center.root.length >= 3 ? 36 : 44}
          fontWeight={600}
          fill="#FFF9EF"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {center.root}
        </text>
        <text x={CENTER} y={CENTER + 19} textAnchor="middle" fontSize={13} fontWeight={600} fill="#D7E9DF" style={{ fontFamily: 'inherit' }}>
          {center.sub}
        </text>
        <text x={CENTER} y={CENTER + 40} textAnchor="middle" fontSize={11} fill="#A8C8B8" style={{ fontFamily: 'inherit' }}>
          {center.signature}
        </text>
      </svg>
    </div>
  )
}
