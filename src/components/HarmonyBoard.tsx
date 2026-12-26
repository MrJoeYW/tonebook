import type { NoteRole } from '../music/roles'
import type { HarmonySelection } from '../music/model'
import type { FretPosition } from '../music/fretboard'
import { Fretboard } from './Fretboard'
import { Piano } from './Piano'
import type { PianoKeyInfo, PianoLabels, PianoSize } from './Piano'
import { RoleLegend } from './RoleLegend'
import type { LegendItem } from './RoleLegend'

export interface HarmonyBoardProps {
  selection: HarmonySelection
  showPiano?: boolean
  showFretboard?: boolean
  pianoRange?: [string, string]
  pianoLabels?: PianoLabels
  pianoSize?: PianoSize
  fretLabelMode?: 'name' | 'degree'
  /** 覆盖图例（例如音程或自定义说明） */
  legendItems?: LegendItem[]
  /** 覆盖图例使用的音级列表 */
  legendNotes?: NoteRole[]
  onPianoClick?: (info: PianoKeyInfo) => void
  onFretClick?: (position: FretPosition, mark: NoteRole | null) => void
  selectedMidis?: number[]
  wrongMidis?: number[]
  fretSelected?: { string: number; fret: number } | null
  pianoTestId?: string
  fretTestId?: string
  className?: string
}

/**
 * 同一组音在钢琴与吉他指板上的同步渲染。
 * 两个乐器只消费同一个 HarmonySelection.notes，不各自维护乐理逻辑。
 */
export function HarmonyBoard({
  selection,
  showPiano = true,
  showFretboard = true,
  pianoRange,
  pianoLabels = 'name',
  pianoSize = 'md',
  fretLabelMode = 'name',
  legendItems,
  legendNotes,
  onPianoClick,
  onFretClick,
  selectedMidis,
  wrongMidis,
  fretSelected,
  pianoTestId,
  fretTestId,
  className,
}: HarmonyBoardProps) {
  return (
    <div className={`harmony-board ${className ?? ''}`} data-selection-id={selection.id}>
      <div className="harmony-board-head">
        <div className="harmony-board-title">
          <span className="harmony-symbol">{selection.symbol}</span>
          <span className="harmony-label">{selection.label}</span>
        </div>
        <RoleLegend items={legendItems} notes={legendNotes ?? selection.notes} />
      </div>
      {showPiano && (
        <div className="board-panel">
          <div className="board-caption">
            <span>钢琴</span>
            <span className="board-caption-hint">角色颜色与指板一致</span>
          </div>
          <Piano
            range={pianoRange}
            marks={selection.notes}
            labels={pianoLabels}
            size={pianoSize}
            onKeyClick={onPianoClick}
            selectedMidis={selectedMidis}
            wrongMidis={wrongMidis}
            ariaLabel={`${selection.label} 的钢琴高亮`}
            testId={pianoTestId}
          />
        </div>
      )}
      {showFretboard && (
        <div className="board-panel">
          <div className="board-caption">
            <span>吉他指板</span>
            <span className="board-caption-hint">标准调弦 · 0–12 品 · 同一组音的全部位置</span>
          </div>
          <Fretboard
            marks={selection.notes}
            labelMode={fretLabelMode}
            onPositionClick={onFretClick}
            selected={fretSelected}
            ariaLabel={`${selection.label} 的吉他指板高亮`}
            testId={fretTestId}
          />
        </div>
      )}
    </div>
  )
}
