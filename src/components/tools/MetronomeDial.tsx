import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { METRONOME_BPM_MAX, METRONOME_BPM_MIN } from '../../music/metronome'

const VIEW = 360
const CX = 180
const CY = 180
const START_ANGLE = 135
const SWEEP = 270
const ARC_RADIUS = 146

function polar(radius: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) }
}

function arcPath(radius: number, startAngle: number, endAngle: number): string {
  if (endAngle - startAngle <= 0.01) return ''
  const start = polar(radius, startAngle)
  const end = polar(radius, endAngle)
  const largeArc = endAngle - startAngle > 180 ? 1 : 0
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`
}

const TICKS = (() => {
  const list: Array<{ value: number; major: boolean }> = []
  for (let value = METRONOME_BPM_MIN; value <= METRONOME_BPM_MAX; value += 10) {
    list.push({ value, major: value % 60 === 0 })
  }
  return list
})()

interface StepButtonProps {
  direction: -1 | 1
  disabled: boolean
  onStep: (delta: number) => void
}

/** 长按连续调整的 ± 按钮（约 420ms 后每 80ms 走 1 BPM） */
function StepButton({ direction, disabled, onStep }: StepButtonProps) {
  const delayRef = useRef<number | null>(null)
  const intervalRef = useRef<number | null>(null)
  const repeatedRef = useRef(false)

  const clear = () => {
    if (delayRef.current !== null) {
      window.clearTimeout(delayRef.current)
      delayRef.current = null
    }
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }

  useEffect(() => clear, [])

  const begin = () => {
    if (disabled) return
    clear()
    repeatedRef.current = false
    delayRef.current = window.setTimeout(() => {
      delayRef.current = null
      repeatedRef.current = true
      onStep(direction)
      intervalRef.current = window.setInterval(() => onStep(direction), 80)
    }, 420)
  }

  return (
    <button
      type="button"
      className="metro-step"
      aria-label={direction < 0 ? 'BPM 减 1' : 'BPM 加 1'}
      data-testid={direction < 0 ? 'metro-bpm-down' : 'metro-bpm-up'}
      disabled={disabled}
      onPointerDown={begin}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onClick={() => {
        if (repeatedRef.current) {
          repeatedRef.current = false
          return
        }
        if (!disabled) onStep(direction)
      }}
    >
      {direction < 0 ? '−' : '+'}
    </button>
  )
}

interface TapButtonProps {
  alignMode: boolean
  alignReady: boolean
  tapPulseKey: number
  onTap: () => void
  onToggleAlign: () => void
}

/** 中央按钮：点按 = Tap Tempo / 跟歌点拍；长按约 520ms = 切换跟歌对齐模式 */
function TapButton({ alignMode, alignReady, tapPulseKey, onTap, onToggleAlign }: TapButtonProps) {
  const holdTimer = useRef<number | null>(null)
  const longFired = useRef(false)

  const clear = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }

  useEffect(() => clear, [])

  const begin = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button != null && event.button !== 0) return
    longFired.current = false
    clear()
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null
      longFired.current = true
      onToggleAlign()
    }, 520)
  }

  return (
    <button
      type="button"
      className={`metro-tap ${alignMode ? 'is-align' : ''} ${alignReady ? 'is-ready' : ''}`}
      data-testid="metro-tap"
      data-align-mode={alignMode ? 'true' : 'false'}
      onPointerDown={begin}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onClick={() => {
        if (longFired.current) {
          longFired.current = false
          return
        }
        onTap()
      }}
      onContextMenu={(event) => event.preventDefault()}
      aria-label={
        alignMode
          ? '跟歌点拍：点按跟随歌曲拍点，长按退出跟歌对齐'
          : 'Tap Tempo：点按测速，长按进入跟歌对齐'
      }
    >
      <span className="metro-tap-text">
        {tapPulseKey > 0 && <span key={tapPulseKey} className="metro-tap-flash" aria-hidden="true" />}
        <strong>{alignMode ? '跟歌点拍' : 'Tap Tempo'}</strong>
        <small>{alignMode ? (alignReady ? '已对齐 · 可继续点按' : '跟着歌曲的拍子点按') : '点按测速 · 长按跟歌对齐'}</small>
      </span>
    </button>
  )
}

export interface MetronomeDialProps {
  bpm: number
  min?: number
  max?: number
  /** 速度术语，如“Allegro · 快板” */
  tempoLabel: string
  playing: boolean
  /** 每拍递增，用于触发圆盘脉冲动画 */
  pulseKey: number
  alignMode: boolean
  alignReady: boolean
  /** 每次点按递增，用于点按闪光反馈 */
  tapPulseKey: number
  onBpmChange: (bpm: number) => void
  onTap: () => void
  onToggleAlign: () => void
}

/**
 * 速度圆盘：一圈刻度 + 进度弧；拖动圆环或方向键调速，中央是 Tap Tempo / 跟歌点拍按钮与 ± 微调。
 */
export function MetronomeDial({
  bpm,
  min = METRONOME_BPM_MIN,
  max = METRONOME_BPM_MAX,
  tempoLabel,
  playing,
  pulseKey,
  alignMode,
  alignReady,
  tapPulseKey,
  onBpmChange,
  onTap,
  onToggleAlign,
}: MetronomeDialProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const draggingRef = useRef(false)
  const [dragging, setDragging] = useState(false)

  const progress = Math.max(0, Math.min(1, (bpm - min) / (max - min)))
  const angle = START_ANGLE + SWEEP * progress
  const thumb = polar(ARC_RADIUS, angle)
  const trackPath = arcPath(ARC_RADIUS, START_ANGLE, START_ANGLE + SWEEP)
  const progressPath = arcPath(ARC_RADIUS, START_ANGLE, angle)

  const bpmFromPointer = (clientX: number, clientY: number): number | null => {
    const el = svgRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2
    const dx = clientX - centerX
    const dy = clientY - centerY
    // 中间圆盘区域留给 ± / Tap 按钮，点在空白处不触发拖动跳变
    if (Math.hypot(dx, dy) < rect.width * 0.27) return null
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI
    deg = ((deg % 360) + 360) % 360
    let delta = deg - START_ANGLE
    if (delta < 0) delta += 360
    let ratio: number
    if (delta <= SWEEP) ratio = delta / SWEEP
    else ratio = delta - SWEEP < 360 - delta ? 1 : 0
    return Math.min(max, Math.max(min, Math.round(min + ratio * (max - min))))
  }

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button != null && event.button !== 0) return
    const next = bpmFromPointer(event.clientX, event.clientY)
    if (next === null) return
    draggingRef.current = true
    setDragging(true)
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      /* 某些环境不支持指针捕获 */
    }
    if (next !== bpm) onBpmChange(next)
  }

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return
    const next = bpmFromPointer(event.clientX, event.clientY)
    if (next !== null && next !== bpm) onBpmChange(next)
  }

  const endDrag = (event?: PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    setDragging(false)
    try {
      if (event && event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
    } catch {
      /* 忽略 */
    }
  }

  const handleKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const big = event.shiftKey ? 10 : 1
    let next: number | null = null
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = bpm + big
        break
      case 'ArrowLeft':
      case 'ArrowDown':
        next = bpm - big
        break
      case 'PageUp':
        next = bpm + 10
        break
      case 'PageDown':
        next = bpm - 10
        break
      case 'Home':
        next = min
        break
      case 'End':
        next = max
        break
      default:
        return
    }
    event.preventDefault()
    const clamped = Math.min(max, Math.max(min, next))
    if (clamped !== bpm) onBpmChange(clamped)
  }

  const stepBpm = (delta: number) => {
    const next = Math.min(max, Math.max(min, bpm + delta))
    if (next !== bpm) onBpmChange(next)
  }

  return (
    <div
      className={`metro-dial ${dragging ? 'is-dragging' : ''} ${alignMode ? 'is-align' : ''} ${alignReady ? 'is-ready' : ''}`}
      data-testid="metro-dial"
    >
      {playing && pulseKey > 0 && <span key={pulseKey} className="metro-dial-pulse" aria-hidden="true" />}
      <svg
        ref={svgRef}
        className="metro-dial-svg"
        viewBox={`0 0 ${VIEW} ${VIEW}`}
        role="slider"
        tabIndex={0}
        aria-label="速度 BPM"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={bpm}
        aria-valuetext={`${bpm} BPM，${tempoLabel}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={() => endDrag()}
        onKeyDown={handleKeyDown}
      >
        <circle cx={CX} cy={CY} r="178" fill="var(--surface-2)" opacity="0.66" />
        <circle cx={CX} cy={CY} r="174" fill="none" stroke="var(--line)" strokeWidth="1.2" />
        {TICKS.map((tick) => {
          const tickAngle = START_ANGLE + ((tick.value - min) / (max - min)) * SWEEP
          const inner = polar(tick.major ? 154 : 158, tickAngle)
          const outer = polar(tick.major ? 169 : 164, tickAngle)
          return (
            <line
              key={tick.value}
              x1={inner.x.toFixed(2)}
              y1={inner.y.toFixed(2)}
              x2={outer.x.toFixed(2)}
              y2={outer.y.toFixed(2)}
              stroke="currentColor"
              strokeWidth={tick.major ? 2 : 1.2}
              strokeLinecap="round"
              opacity={tick.major ? 0.48 : 0.26}
            />
          )
        })}
        <path d={trackPath} fill="none" stroke="var(--surface-3)" strokeWidth="12" strokeLinecap="round" />
        {progress > 0.003 && (
          <path className="metro-dial-progress" d={progressPath} fill="none" strokeWidth="12" strokeLinecap="round" />
        )}
        <circle className="metro-dial-thumb" cx={thumb.x.toFixed(2)} cy={thumb.y.toFixed(2)} r="11" />
        <circle className="metro-dial-thumb-dot" cx={thumb.x.toFixed(2)} cy={thumb.y.toFixed(2)} r="3.2" />
      </svg>

      <div className="metro-dial-center">
        <div className="metro-bpm-row">
          <strong data-testid="metro-bpm">{bpm}</strong>
          <span>BPM</span>
        </div>
        <span className="metro-tempo-tag" data-testid="metro-tempo">
          {tempoLabel}
        </span>
        <div className="metro-step-row">
          <StepButton direction={-1} disabled={bpm <= min} onStep={stepBpm} />
          <StepButton direction={1} disabled={bpm >= max} onStep={stepBpm} />
        </div>
        <TapButton
          alignMode={alignMode}
          alignReady={alignReady}
          tapPulseKey={tapPulseKey}
          onTap={onTap}
          onToggleAlign={onToggleAlign}
        />
      </div>
    </div>
  )
}
