import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { isPrimaryPointer, usePointerClickGuard } from '../lib/press'
import { isBlackKey, midiOf, midiRange, nameFromMidi, octaveOfMidi, prettyNote, solfegeOf } from '../music/pitch'
import type { NoteRole } from '../music/roles'

export interface PianoKeyInfo {
  midi: number
  pc: number
  /** 标准拼写（带升号），如 C#4 */
  name: string
  /** 展示用音名（不带八度），如 C♯ */
  pretty: string
  solfege: string
  isBlack: boolean
}

export function pianoKeyInfo(midi: number): PianoKeyInfo {
  const name = nameFromMidi(midi)
  const pitch = name.replace(/-?\d+$/, '')
  return {
    midi,
    pc: ((midi % 12) + 12) % 12,
    name,
    pretty: prettyNote(pitch),
    solfege: solfegeOf(pitch),
    isBlack: isBlackKey(midi),
  }
}

export type PianoSize = 'mini' | 'sm' | 'md' | 'lg'
export type PianoLabels = 'name' | 'solfege' | 'both' | 'none'

/** 精确到某个八度的标记（优先于按音级类生效的 marks） */
export interface PianoExactMark extends NoteRole {
  midi: number
}

export interface PianoProps {
  /** 音域，包含首尾，如 ['C4', 'C6'] */
  range?: [string, string]
  /** 统一音乐模型的音级，按音级类高亮（同一音级在所有八度生效） */
  marks?: NoteRole[]
  /** 精确到具体 MIDI 的标记；命中时覆盖对应琴键的按音级类标记 */
  keyMarks?: PianoExactMark[]
  /** 额外标记为“选中 / 按下”的 MIDI 音 */
  selectedMidis?: number[]
  /** 额外标记为“答错”的 MIDI 音 */
  wrongMidis?: number[]
  labels?: PianoLabels
  size?: PianoSize
  /** 提供 onKeyClick 即开启点击与键盘操作 */
  onKeyClick?: (info: PianoKeyInfo) => void
  /** 进一步禁用点击（例如播放动画时） */
  disabled?: boolean
  ariaLabel?: string
  testId?: string
  className?: string
}

interface Dims {
  whiteW: number
  whiteH: number
  blackW: number
  blackH: number
  nameFont: number
  subFont: number
  blackFont: number
  bar: number
}

const DIMS: Record<PianoSize, Dims> = {
  mini: { whiteW: 44, whiteH: 140, blackW: 27, blackH: 88, nameFont: 14, subFont: 8.5, blackFont: 9.5, bar: 5 },
  sm: { whiteW: 44, whiteH: 162, blackW: 27, blackH: 100, nameFont: 14.5, subFont: 9.5, blackFont: 10, bar: 6 },
  md: { whiteW: 60, whiteH: 214, blackW: 37, blackH: 132, nameFont: 18, subFont: 11, blackFont: 11.5, bar: 8 },
  lg: { whiteW: 62, whiteH: 236, blackW: 38, blackH: 146, nameFont: 19, subFont: 12, blackFont: 12, bar: 9 },
}

export const PIANO_RANGE_LESSON: [string, string] = ['C4', 'C6']
export const PIANO_RANGE_TOOL: [string, string] = ['C3', 'C6']
export const PIANO_RANGE_QUIZ: [string, string] = ['C4', 'C6']
export const PIANO_RANGE_ONE_OCTAVE: [string, string] = ['C4', 'C5']

/**
 * SVG 钢琴键盘。
 * - 每个键是独立的可聚焦按钮，支持左右方向键移动、Enter/空格触发
 * - 白键用浅色底 + 角色色标签，黑键用角色实色 + 反白文字
 * - 同一套 NoteRole 数据可同时驱动吉他指板与图例
 */
export function Piano({
  range = PIANO_RANGE_LESSON,
  marks,
  keyMarks,
  selectedMidis,
  wrongMidis,
  labels = 'name',
  size = 'md',
  onKeyClick,
  disabled = false,
  ariaLabel,
  testId,
  className,
}: PianoProps) {
  const dims = DIMS[size]
  const lowMidi = midiOf(range[0])
  const highMidi = midiOf(range[1])
  const minMidi = Math.min(lowMidi, highMidi)
  const maxMidi = Math.max(lowMidi, highMidi)
  const midis = midiRange(minMidi, maxMidi)
  const whiteMidis = midis.filter((m) => !isBlackKey(m))
  const blackMidis = midis.filter((m) => isBlackKey(m))
  const whiteIndexByMidi = new Map<number, number>()
  whiteMidis.forEach((m, i) => whiteIndexByMidi.set(m, i))

  const width = whiteMidis.length * dims.whiteW
  const height = dims.whiteH

  const markByPc = new Map<number, NoteRole>()
  for (const mark of marks ?? []) markByPc.set(mark.pc, mark)
  const markByMidi = new Map<number, NoteRole>()
  for (const mark of keyMarks ?? []) markByMidi.set(mark.midi, mark)

  const interactive = Boolean(onKeyClick) && !disabled
  const preferredFocus = midis.includes(60) ? 60 : (whiteMidis[Math.floor(whiteMidis.length / 2)] ?? minMidi)
  const [focusMidi, setFocusMidi] = useState<number>(preferredFocus)
  const activeFocus = midis.includes(focusMidi) ? focusMidi : preferredFocus
  const keyRefs = useRef(new Map<number, SVGGElement>())
  const clickGuard = usePointerClickGuard()

  // 按下即发声（不等待 pointerup 后的 click）；紧随的 click 被吞掉，键盘 / 读屏仍走 click
  const handlePointerDown = (event: ReactPointerEvent<SVGGElement>, midi: number, info: PianoKeyInfo) => {
    if (!interactive || !isPrimaryPointer(event)) return
    clickGuard.markPointerDown(midi, event.pointerId ?? 0)
    onKeyClick?.(info)
  }

  const handleClick = (midi: number, info: PianoKeyInfo) => {
    if (!interactive) return
    if (clickGuard.shouldSuppressClick(midi)) return
    onKeyClick?.(info)
  }

  const moveFocus = (next: number) => {
    const clamped = Math.max(minMidi, Math.min(maxMidi, next))
    setFocusMidi(clamped)
    const node = keyRefs.current.get(clamped)
    node?.focus?.()
  }

  const handleKeyDown = (event: KeyboardEvent<SVGGElement>, midi: number) => {
    if (!interactive) return
    switch (event.key) {
      case 'Enter':
      case ' ':
        event.preventDefault()
        onKeyClick?.(pianoKeyInfo(midi))
        break
      case 'ArrowRight':
        event.preventDefault()
        moveFocus(midi + 1)
        break
      case 'ArrowLeft':
        event.preventDefault()
        moveFocus(midi - 1)
        break
      case 'ArrowUp':
        event.preventDefault()
        moveFocus(midi + 12)
        break
      case 'ArrowDown':
        event.preventDefault()
        moveFocus(midi - 12)
        break
      case 'Home':
        event.preventDefault()
        moveFocus(minMidi)
        break
      case 'End':
        event.preventDefault()
        moveFocus(maxMidi)
        break
      default:
        break
    }
  }

  const bindRef = (midi: number) => (node: SVGGElement | null) => {
    if (node) keyRefs.current.set(midi, node)
    else keyRefs.current.delete(midi)
  }

  const commonProps = (midi: number) => {
    const info = pianoKeyInfo(midi)
    const mark = markByMidi.get(midi) ?? markByPc.get(info.pc)
    const isSelected = selectedMidis?.includes(midi) ?? false
    const isWrong = wrongMidis?.includes(midi) ?? false
    const octave = octaveOfMidi(midi)
    const naturalName = nameFromMidi(midi)
    const naturalPitch = naturalName.replace(/-?\d+$/, '')
    const aria = `${mark ? mark.pretty : info.pretty}${octave}，${mark ? mark.solfege : info.solfege}，${info.isBlack ? '黑键' : '白键'}${mark ? `，${mark.roleLabel}` : ''}`
    const classes = [
      'piano-key',
      info.isBlack ? 'is-black' : 'is-white',
      mark ? 'is-marked' : '',
      isSelected ? 'is-selected' : '',
      isWrong ? 'is-wrong' : '',
    ]
      .filter(Boolean)
      .join(' ')
    return { info, mark, isSelected, isWrong, octave, naturalPitch, aria, classes }
  }

  const renderWhiteKey = (midi: number) => {
    const { info, mark, isSelected, isWrong, octave, naturalPitch, aria, classes } = commonProps(midi)
    const index = whiteIndexByMidi.get(midi) ?? 0
    const x = index * dims.whiteW
    const cx = x + dims.whiteW / 2
    const fill = mark ? mark.soft : '#FFFCF6'
    const textColor = mark ? mark.color : '#4C4137'
    const subColor = mark ? mark.color : '#8B7E70'
    const mainLabel = labels === 'solfege' ? (mark ? mark.solfege : solfegeOf(naturalPitch)) : mark ? mark.pretty : info.pretty
    let subLabel = ''
    if (labels === 'name') subLabel = naturalPitch === 'C' ? `C${octave}` : ''
    else if (labels === 'solfege') subLabel = naturalPitch === 'C' ? `C${octave}` : ''
    else if (labels === 'both') subLabel = naturalPitch === 'C' ? `${mark ? mark.solfege : 'Do'} · C${octave}` : mark ? mark.solfege : solfegeOf(naturalPitch)
    const hasSub = subLabel.length > 0
    const mainY = labels === 'none' ? dims.whiteH - 20 : hasSub ? dims.whiteH - 34 : dims.whiteH - 22
    const subY = dims.whiteH - 14

    return (
      <g
        key={midi}
        ref={bindRef(midi)}
        className={classes}
        data-testid={`piano-key-${midi}`}
        data-midi={midi}
        data-pc={info.pc}
        data-note={mark ? mark.pretty : info.pretty}
        data-role={mark?.role}
        data-black="false"
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? (midi === activeFocus ? 0 : -1) : undefined}
        aria-label={interactive ? aria : undefined}
        aria-pressed={isSelected ? true : undefined}
        onPointerDown={interactive ? (event) => handlePointerDown(event, midi, info) : undefined}
        onClick={interactive ? () => handleClick(midi, info) : undefined}
        onContextMenu={interactive ? (event) => event.preventDefault() : undefined}
        onKeyDown={interactive ? (event) => handleKeyDown(event, midi) : undefined}
        onFocus={interactive ? () => setFocusMidi(midi) : undefined}
      >
        {!interactive && <title>{aria}</title>}
        <rect
          className="piano-key-body"
          x={x + 0.75}
          y={0.75}
          width={dims.whiteW - 1.5}
          height={dims.whiteH - 1.5}
          rx={6}
          fill={fill}
          stroke="#D8CCBA"
          strokeWidth={1.2}
        />
        {mark && (
          <rect
            x={x + 7}
            y={dims.whiteH - dims.bar - 6}
            width={dims.whiteW - 14}
            height={dims.bar}
            rx={dims.bar / 2}
            fill={mark.color}
            pointerEvents="none"
          />
        )}
        {labels !== 'none' && (
          <text
            x={cx}
            y={mainY}
            textAnchor="middle"
            fontSize={dims.nameFont}
            fontWeight={700}
            fill={mark ? textColor : labels === 'solfege' ? textColor : textColor}
            pointerEvents="none"
            style={{ fontFamily: 'inherit' }}
          >
            {mainLabel}
          </text>
        )}
        {labels !== 'none' && hasSub && (
          <text
            x={cx}
            y={subY}
            textAnchor="middle"
            fontSize={dims.subFont}
            fill={subColor}
            opacity={mark ? 0.95 : 0.8}
            pointerEvents="none"
            style={{ fontFamily: 'inherit' }}
          >
            {subLabel}
          </text>
        )}
        {(isSelected || isWrong) && (
          <rect
            className="piano-key-ring"
            x={x + 3}
            y={3}
            width={dims.whiteW - 6}
            height={dims.whiteH - 6}
            rx={5}
            fill="none"
            stroke={isWrong ? '#C92A2A' : '#211C16'}
            strokeWidth={3}
            pointerEvents="none"
          />
        )}
      </g>
    )
  }

  const renderBlackKey = (midi: number) => {
    const { info, mark, isSelected, isWrong, aria, classes } = commonProps(midi)
    let leftWhites = 0
    for (const wm of whiteMidis) {
      if (wm < midi) leftWhites += 1
      else break
    }
    const centerX = leftWhites * dims.whiteW
    const x = centerX - dims.blackW / 2
    const fill = mark ? mark.color : '#26201A'
    let label = ''
    if (labels !== 'none') {
      if (labels === 'solfege') label = mark ? mark.solfege : ''
      else label = mark ? mark.pretty : info.pretty
    }
    const labelFill = mark ? mark.onColor : 'rgba(255, 250, 240, 0.52)'

    return (
      <g
        key={midi}
        ref={bindRef(midi)}
        className={classes}
        data-testid={`piano-key-${midi}`}
        data-midi={midi}
        data-pc={info.pc}
        data-note={mark ? mark.pretty : info.pretty}
        data-role={mark?.role}
        data-black="true"
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? (midi === activeFocus ? 0 : -1) : undefined}
        aria-label={interactive ? aria : undefined}
        aria-pressed={isSelected ? true : undefined}
        onPointerDown={interactive ? (event) => handlePointerDown(event, midi, info) : undefined}
        onClick={interactive ? () => handleClick(midi, info) : undefined}
        onContextMenu={interactive ? (event) => event.preventDefault() : undefined}
        onKeyDown={interactive ? (event) => handleKeyDown(event, midi) : undefined}
        onFocus={interactive ? () => setFocusMidi(midi) : undefined}
      >
        {!interactive && <title>{aria}</title>}
        <rect
          className="piano-key-body"
          x={x}
          y={0.75}
          width={dims.blackW}
          height={dims.blackH}
          rx={4.5}
          fill={fill}
          stroke={mark ? mark.color : '#120F0C'}
          strokeWidth={1.4}
        />
        {mark && (
          <rect
            x={x + 3.5}
            y={9}
            width={dims.blackW - 7}
            height={3}
            rx={1.5}
            fill={mark.onColor}
            opacity={0.55}
            pointerEvents="none"
          />
        )}
        {label && (
          <text
            x={centerX}
            y={dims.blackH - (size === 'mini' || size === 'sm' ? 11 : 15)}
            textAnchor="middle"
            fontSize={mark ? dims.blackFont + 0.5 : dims.blackFont}
            fontWeight={mark ? 700 : 500}
            fill={labelFill}
            pointerEvents="none"
            style={{ fontFamily: 'inherit' }}
          >
            {label}
          </text>
        )}
        {(isSelected || isWrong) && (
          <rect
            className="piano-key-ring"
            x={x - 2}
            y={-1}
            width={dims.blackW + 4}
            height={dims.blackH + 4}
            rx={6}
            fill="none"
            stroke={isWrong ? '#FF6B6B' : '#211C16'}
            strokeWidth={3}
            pointerEvents="none"
          />
        )}
      </g>
    )
  }

  return (
    <div className={`piano-wrap piano-size-${size} ${interactive ? 'is-interactive' : 'is-static'} ${className ?? ''}`}>
      <div className="piano-scroll">
        <svg
          data-testid={testId ?? 'piano'}
          className="piano-svg"
          viewBox={`0 0 ${width} ${height}`}
          style={{
            aspectRatio: `${width} / ${height}`,
            maxWidth: width,
            minWidth: width >= 1200 ? 900 : width >= 800 ? 640 : undefined,
          }}
          role={interactive ? 'group' : 'img'}
          aria-label={ariaLabel ?? '钢琴键盘'}
        >
          {whiteMidis.map(renderWhiteKey)}
          {blackMidis.map(renderBlackKey)}
        </svg>
      </div>
    </div>
  )
}
