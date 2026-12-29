import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { isPrimaryPointer, usePointerClickGuard } from '../lib/press'
import {
  DOUBLE_FRET_MARKER,
  FRET_COUNT,
  FRET_MARKERS,
  GUITAR_STRINGS,
  describeFretPosition,
  fretPosition,
  fretPositionsForPcs,
} from '../music/fretboard'
import type { FretPosition } from '../music/fretboard'
import type { NoteRole } from '../music/roles'

export interface FretboardProps {
  /** 统一音乐模型的音级，按音级类高亮指板上所有对应位置 */
  marks?: NoteRole[]
  /** 圆点内显示音名或音级 */
  labelMode?: 'name' | 'degree'
  maxFret?: number
  /** 点击（或键盘触发）任意弦、品 */
  onPositionClick?: (position: FretPosition, mark: NoteRole | null) => void
  /** 额外圈出当前选中的位置 */
  selected?: { string: number; fret: number } | null
  disabled?: boolean
  ariaLabel?: string
  testId?: string
  className?: string
}

const LABEL_W = 66
const OPEN_W = 44
const FRET_W = 66
const STRING_GAP = 38
const TOP_PAD = 42
const BOTTOM_PAD = 24
const BOARD_TOP = TOP_PAD - 16
const BOARD_HEIGHT = 5 * STRING_GAP + 32

/**
 * SVG 吉他指板（标准调弦 E A D G B E，第 1 弦在上，0–12 品）。
 * 每个弦 / 品位置都是一个可聚焦按钮：方向键在指板上移动，Enter / 空格触发。
 */
export function Fretboard({
  marks,
  labelMode = 'name',
  maxFret = FRET_COUNT,
  onPositionClick,
  selected,
  disabled = false,
  ariaLabel,
  testId,
  className,
}: FretboardProps) {
  const gradientId = useId().replace(/:/g, '')
  const interactive = Boolean(onPositionClick) && !disabled

  const nutX = LABEL_W + OPEN_W
  const boardRight = nutX + maxFret * FRET_W
  const width = boardRight + 16
  const height = BOARD_TOP + BOARD_HEIGHT + BOTTOM_PAD
  const boardWidth = boardRight - LABEL_W

  const markByPc = new Map<number, NoteRole>()
  for (const mark of marks ?? []) markByPc.set(mark.pc, mark)

  const dotPositions = fretPositionsForPcs(markByPc.keys(), maxFret)
  const dotByCell = new Map<string, { pos: FretPosition; mark: NoteRole }>()
  for (const pos of dotPositions) {
    const mark = markByPc.get(pos.pc)
    if (mark) dotByCell.set(`${pos.string}-${pos.fret}`, { pos, mark })
  }

  const firstMark = dotPositions.find((p) => p.fret > 0) ?? dotPositions[0]
  const [focusCell, setFocusCell] = useState<{ string: number; fret: number }>(() =>
    firstMark ? { string: firstMark.string, fret: firstMark.fret } : { string: 1, fret: 0 },
  )
  const activeFocus = {
    string: Math.max(1, Math.min(6, focusCell.string)),
    fret: Math.max(0, Math.min(maxFret, focusCell.fret)),
  }
  const cellRefs = useRef(new Map<string, SVGGElement>())
  const clickGuard = usePointerClickGuard()
  const marksKey = (marks ?? []).map((m) => m.pc).join(',')

  // 高亮内容变化（例如从课程带着和弦跳转过来）时，把键盘焦点目标移到第一个高亮位置附近
  useEffect(() => {
    setFocusCell((prev) => {
      if (dotByCell.has(`${prev.string}-${prev.fret}`)) return prev
      if (firstMark) return { string: firstMark.string, fret: firstMark.fret }
      return prev
    })
    // 仅在参与高亮的音级集合变化时触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marksKey])

  const cellKey = (stringNo: number, fret: number) => `${stringNo}-${fret}`
  const cellGuardKey = (stringNo: number, fret: number) => stringNo * 100 + fret

  // 按下即发声（不等待 pointerup 后的 click）；紧随的 click 被吞掉，键盘 / 读屏仍走 click
  const handlePointerDown = (
    event: ReactPointerEvent<SVGGElement>,
    pos: FretPosition,
    mark: NoteRole | null,
  ) => {
    if (!interactive || !isPrimaryPointer(event)) return
    clickGuard.markPointerDown(cellGuardKey(pos.string, pos.fret), event.pointerId ?? 0)
    onPositionClick?.(pos, mark)
  }

  const handleClick = (pos: FretPosition, mark: NoteRole | null) => {
    if (!interactive) return
    if (clickGuard.shouldSuppressClick(cellGuardKey(pos.string, pos.fret))) return
    onPositionClick?.(pos, mark)
  }

  const moveFocus = (stringNo: number, fret: number) => {
    const next = {
      string: Math.max(1, Math.min(6, stringNo)),
      fret: Math.max(0, Math.min(maxFret, fret)),
    }
    setFocusCell(next)
    cellRefs.current.get(cellKey(next.string, next.fret))?.focus?.()
  }

  const handleKeyDown = (event: KeyboardEvent<SVGGElement>, pos: FretPosition) => {
    if (!interactive) return
    switch (event.key) {
      case 'Enter':
      case ' ':
        event.preventDefault()
        onPositionClick?.(pos, markByPc.get(pos.pc) ?? null)
        break
      case 'ArrowRight':
        event.preventDefault()
        moveFocus(pos.string, pos.fret + 1)
        break
      case 'ArrowLeft':
        event.preventDefault()
        moveFocus(pos.string, pos.fret - 1)
        break
      case 'ArrowUp':
        event.preventDefault()
        moveFocus(pos.string - 1, pos.fret)
        break
      case 'ArrowDown':
        event.preventDefault()
        moveFocus(pos.string + 1, pos.fret)
        break
      case 'Home':
        event.preventDefault()
        moveFocus(pos.string, 0)
        break
      case 'End':
        event.preventDefault()
        moveFocus(pos.string, maxFret)
        break
      default:
        break
    }
  }

  const stringY = (stringNo: number) => TOP_PAD + (stringNo - 1) * STRING_GAP
  const fretCenterX = (fret: number) =>
    fret === 0 ? LABEL_W + OPEN_W / 2 : nutX + (fret - 0.5) * FRET_W

  const cells: Array<{ string: number; fret: number }> = []
  for (const str of GUITAR_STRINGS) {
    for (let fret = 0; fret <= maxFret; fret += 1) cells.push({ string: str.string, fret })
  }

  return (
    <div className={`fretboard-wrap ${interactive ? 'is-interactive' : 'is-static'} ${className ?? ''}`}>
      <div className="fretboard-scroll">
        <svg
          data-testid={testId ?? 'fretboard'}
          className="fretboard-svg"
          viewBox={`0 0 ${width} ${height}`}
          style={{ aspectRatio: `${width} / ${height}` }}
          role={interactive ? 'group' : 'img'}
          aria-label={ariaLabel ?? '吉他指板，标准调弦，0 到 12 品'}
        >
          <defs>
            <linearGradient id={`wood-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#362B22" />
              <stop offset="0.55" stopColor="#2A211B" />
              <stop offset="1" stopColor="#221A15" />
            </linearGradient>
          </defs>

          {/* 指板木板 */}
          <rect x={LABEL_W} y={BOARD_TOP} width={boardWidth} height={BOARD_HEIGHT} rx={9} fill={`url(#wood-${gradientId})`} />
          <rect x={LABEL_W} y={BOARD_TOP} width={boardWidth} height={BOARD_HEIGHT} rx={9} fill="none" stroke="#1A1410" strokeWidth={1.5} />

          {/* 品位标记 */}
          {FRET_MARKERS.filter((f) => f <= maxFret).map((f) => (
            <circle key={f} cx={fretCenterX(f)} cy={TOP_PAD + 2.5 * STRING_GAP} r={5.5} fill="rgba(255, 244, 226, 0.22)" />
          ))}
          {maxFret >= DOUBLE_FRET_MARKER && (
            <>
              <circle cx={fretCenterX(DOUBLE_FRET_MARKER)} cy={TOP_PAD + 1.5 * STRING_GAP} r={5.5} fill="rgba(255, 244, 226, 0.22)" />
              <circle cx={fretCenterX(DOUBLE_FRET_MARKER)} cy={TOP_PAD + 3.5 * STRING_GAP} r={5.5} fill="rgba(255, 244, 226, 0.22)" />
            </>
          )}

          {/* 品丝 */}
          {Array.from({ length: maxFret }, (_, i) => i + 1).map((fret) => (
            <line
              key={fret}
              x1={nutX + fret * FRET_W}
              y1={BOARD_TOP + 2}
              x2={nutX + fret * FRET_W}
              y2={BOARD_TOP + BOARD_HEIGHT - 2}
              stroke="#CDBDA6"
              strokeWidth={1.6}
              opacity={0.72}
            />
          ))}

          {/* 琴弦：第 1 弦最细，第 6 弦最粗 */}
          {GUITAR_STRINGS.map((str) => {
            const y = stringY(str.string)
            const thickness = 1.1 + (str.string - 1) * 0.34
            return (
              <g key={str.string} className="fret-string" data-string={str.string}>
                <line x1={LABEL_W + 2} y1={y} x2={boardRight - 3} y2={y} stroke="#0F0C0A" strokeWidth={thickness + 1.4} opacity={0.35} />
                <line className="fret-string-line" x1={LABEL_W + 2} y1={y} x2={boardRight - 3} y2={y} stroke="#D9CCB8" strokeWidth={thickness} opacity={0.88} />
              </g>
            )
          })}

          {/* 琴枕（0 品与 1 品之间的粗线） */}
          <line x1={nutX} y1={BOARD_TOP + 1} x2={nutX} y2={BOARD_TOP + BOARD_HEIGHT - 1} stroke="#F3E7D2" strokeWidth={4.5} strokeLinecap="round" />

          {/* 左侧弦号与空弦音名 */}
          {GUITAR_STRINGS.map((str) => {
            const y = stringY(str.string)
            return (
              <g key={str.string} className="fretboard-string-label">
                <text x={8} y={y + 3.5} fontSize={9.5} fill="#8B7E70" style={{ fontFamily: 'inherit' }}>
                  第 {str.string} 弦
                </text>
                <text x={LABEL_W - 8} y={y + 5.5} fontSize={16} fontWeight={700} textAnchor="end" fill="#2A211B" style={{ fontFamily: 'inherit' }}>
                  {str.open.replace(/\d+$/, '')}
                </text>
              </g>
            )
          })}

          {/* 品位数字 */}
          {Array.from({ length: maxFret }, (_, i) => i + 1).map((fret) => (
            <text
              key={fret}
              x={fretCenterX(fret)}
              y={BOARD_TOP - 11}
              textAnchor="middle"
              fontSize={11.5}
              fontWeight={fret === 3 || fret === 5 || fret === 7 || fret === 9 || fret === 12 ? 700 : 500}
              fill="#7A6D5F"
              style={{ fontFamily: 'inherit' }}
            >
              {fret}
            </text>
          ))}
          <text x={LABEL_W + OPEN_W / 2} y={BOARD_TOP - 11} textAnchor="middle" fontSize={10} fill="#8B7E70" style={{ fontFamily: 'inherit' }}>
            空弦
          </text>

          {/* 高亮圆点 */}
          {[...dotByCell.values()].map(({ pos, mark }) => {
            const cx = fretCenterX(pos.fret)
            const cy = stringY(pos.string)
            const label = labelMode === 'degree' ? mark.degree : mark.pretty
            const isSelected = selected && selected.string === pos.string && selected.fret === pos.fret
            return (
              <g key={`dot-${pos.string}-${pos.fret}`} className="fret-dot" data-role={mark.role} data-note={pos.name} pointerEvents="none">
                {isSelected && <circle cx={cx} cy={cy} r={18.5} fill="none" stroke="#FFF3D6" strokeWidth={2.4} />}
                <circle cx={cx} cy={cy} r={14} fill={mark.color} stroke="rgba(255, 252, 245, 0.45)" strokeWidth={1.4} />
                <text
                  x={cx}
                  y={cy + 0.5}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={label.length > 2 ? 9.5 : label.length === 2 ? 10.5 : 12.5}
                  fontWeight={700}
                  fill={mark.onColor}
                  style={{ fontFamily: 'inherit' }}
                >
                  {label}
                </text>
              </g>
            )
          })}

          {/* 弦 / 品交互层：每个位置都是独立按钮 */}
          {cells.map(({ string: stringNo, fret }) => {
            const pos = fretPosition(stringNo, fret)
            const mark = markByPc.get(pos.pc) ?? null
            const x = fret === 0 ? LABEL_W : nutX + (fret - 1) * FRET_W
            const cellW = fret === 0 ? OPEN_W : FRET_W
            // 命中区域只覆盖本弦所在的一行，避免相邻弦的透明矩形互相遮挡
            const rowTop = stringY(stringNo) - STRING_GAP / 2
            const isFocused = stringNo === activeFocus.string && fret === activeFocus.fret
            const isSelected = selected && selected.string === stringNo && selected.fret === fret
            const aria = `第 ${stringNo} 弦，${fret === 0 ? '空弦' : `第 ${fret} 品`}，${pos.pretty}${mark ? `，${mark.roleLabel}` : ''}`
            return (
              <g
                key={`cell-${stringNo}-${fret}`}
                ref={(node) => {
                  if (node) cellRefs.current.set(cellKey(stringNo, fret), node)
                  else cellRefs.current.delete(cellKey(stringNo, fret))
                }}
                className="fret-cell"
                data-testid={`fret-${stringNo}-${fret}`}
                data-string={stringNo}
                data-fret={fret}
                data-midi={pos.midi}
                data-note={pos.name}
                data-role={mark?.role}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? (isFocused ? 0 : -1) : undefined}
                aria-label={interactive ? aria : undefined}
                onPointerDown={interactive ? (event) => handlePointerDown(event, pos, mark) : undefined}
                onClick={interactive ? () => handleClick(pos, mark) : undefined}
                onContextMenu={interactive ? (event) => event.preventDefault() : undefined}
                onKeyDown={interactive ? (event) => handleKeyDown(event, pos) : undefined}
                onFocus={interactive ? () => setFocusCell({ string: stringNo, fret }) : undefined}
              >
                {!interactive && <title>{describeFretPosition(pos)}</title>}
                <rect className="fret-hit" x={x} y={rowTop} width={cellW} height={STRING_GAP} fill="transparent" />
                <rect className="fret-hover" x={x + 2} y={rowTop + 2} width={cellW - 4} height={STRING_GAP - 4} rx={7} fill="rgba(255, 248, 235, 0.12)" pointerEvents="none" />
                <rect className="fret-focus" x={x + 3} y={rowTop + 3} width={cellW - 6} height={STRING_GAP - 6} rx={6} fill="none" stroke="#FFE08A" strokeWidth={2.6} strokeDasharray="5 4" pointerEvents="none" />
                {isSelected && !dotByCell.has(cellKey(stringNo, fret)) && (
                  <circle cx={fretCenterX(fret)} cy={stringY(stringNo)} r={15} fill="none" stroke="#FFF3D6" strokeWidth={2.4} pointerEvents="none" />
                )}
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
