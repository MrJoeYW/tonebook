import { useCallback } from 'react'
import { audioEngine } from '../../audio/engine'
import { OpenInToolButton } from '../OpenInToolButton'
import { Piano, PIANO_RANGE_LESSON } from '../Piano'
import type { PianoKeyInfo } from '../Piano'
import { RoleLegend } from '../RoleLegend'
import { makeNoteRole } from '../../music/roles'
import type { NoteRole } from '../../music/roles'
import { usePersistentState } from '../../lib/hooks'

interface Target {
  name: string
  pc: number
  solfege: string
  hint: string
}

const TARGETS: Target[] = [
  { name: 'C', pc: 0, solfege: 'Do', hint: 'C 在两枚黑键的左边，是每组白键的起点。' },
  { name: 'D', pc: 2, solfege: 'Re', hint: 'D 在两枚黑键中间。' },
  { name: 'E', pc: 4, solfege: 'Mi', hint: 'E 在两枚黑键的右边，紧挨着 D。' },
  { name: 'F', pc: 5, solfege: 'Fa', hint: 'F 在三枚黑键那一组的左边。' },
  { name: 'G', pc: 7, solfege: 'Sol', hint: 'G 在三枚黑键那一组里，位于第一枚和第二枚黑键之间。' },
  { name: 'A', pc: 9, solfege: 'La', hint: 'A 在三枚黑键那一组里，位于第二枚和第三枚黑键之间。' },
  { name: 'B', pc: 11, solfege: 'Si', hint: 'B 在三枚黑键的右边，紧挨着下一组的 C。' },
]

interface FinderState {
  index: number
  solved: boolean
}

/**
 * 第 1 课交互：按提示在钢琴上依次找出七个白键。
 * 点错时给出“你点的是哪个音 + 目标音的定位提示”，点对时播放并高亮。
 */
export function NoteFinder({ lessonId }: { lessonId?: string }) {
  const [state, setState] = usePersistentState<FinderState>('lesson-1-note-finder', { index: 0, solved: false })
  const safeIndex = Math.max(0, Math.min(TARGETS.length - 1, state.index))
  const target = TARGETS[safeIndex]
  const finished = state.index >= TARGETS.length

  const [feedback, setFeedback] = usePersistentState<{
    kind: 'correct' | 'wrong' | null
    clickedLabel: string
    clickedPc: number | null
    clickedMidi: number | null
  }>('lesson-1-note-finder-feedback', { kind: null, clickedLabel: '', clickedPc: null, clickedMidi: null })

  const handleKey = useCallback(
    (info: PianoKeyInfo) => {
      if (finished) return
      audioEngine.playNote(info.midi, { duration: 0.9, timbre: 'piano' })
      if (info.pc === target.pc) {
        setState({ index: safeIndex, solved: true })
        setFeedback({ kind: 'correct', clickedLabel: `${info.pretty}${info.name.replace(/^[A-G]#?/, '')}`, clickedPc: info.pc, clickedMidi: info.midi })
      } else {
        setState({ index: safeIndex, solved: false })
        setFeedback({
          kind: 'wrong',
          clickedLabel: `${info.pretty}（${info.solfege}）`,
          clickedPc: info.pc,
          clickedMidi: info.midi,
        })
      }
    },
    [finished, safeIndex, setFeedback, setState, target.pc],
  )

  const goNext = () => {
    if (safeIndex >= TARGETS.length - 1) {
      setState({ index: TARGETS.length, solved: false })
    } else {
      setState({ index: safeIndex + 1, solved: false })
    }
    setFeedback({ kind: null, clickedLabel: '', clickedPc: null, clickedMidi: null })
  }

  const restart = () => {
    setState({ index: 0, solved: false })
    setFeedback({ kind: null, clickedLabel: '', clickedPc: null, clickedMidi: null })
  }

  if (finished) {
    return (
      <div className="interactive interactive-notefinder">
        <div className="completion-panel">
          <div className="completion-badge">
            <span className="completion-count">7 / 7</span>
          </div>
          <h3>七个音名全部找到了！</h3>
          <p>C、D、E、F、G、A、B 已经在键盘上各就各位。它们会不断循环，记住“两枚黑键左边是 C”，随时都能重新定位。</p>
          <div className="interactive-actions">
            <button type="button" className="btn btn-primary" onClick={restart}>
              再找一遍
            </button>
            <OpenInToolButton tool="piano" fromLessonId={lessonId} label="在虚拟钢琴中自由弹奏" />
          </div>
        </div>
      </div>
    )
  }

  const marks: NoteRole[] =
    state.solved && feedback.kind === 'correct'
      ? [makeNoteRole({ name: target.name, role: 'root', degree: 'R', intervalLabel: '根音' })]
      : []
  const wrongMidis = feedback.kind === 'wrong' && feedback.clickedMidi !== null ? [feedback.clickedMidi] : []

  return (
    <div className="interactive interactive-notefinder">
      <div className="notefinder-head">
        <div className="notefinder-prompt" aria-live="polite">
          <span className="step-kicker">
            第 {safeIndex + 1} / {TARGETS.length} 个音
          </span>
          <h3>
            请在钢琴上找到 <strong>{target.name}</strong>
            <span className="solfege-inline">（{target.solfege}）</span>
          </h3>
        </div>
        <ol className="round-dots" aria-label="进度">
          {TARGETS.map((t, i) => (
            <li
              key={t.name}
              className={`round-dot ${i < safeIndex || (i === safeIndex && state.solved) ? 'is-done' : ''} ${i === safeIndex ? 'is-current' : ''}`}
            >
              {t.name}
            </li>
          ))}
        </ol>
      </div>

      <div className="feedback-row" aria-live="polite">
        {feedback.kind === 'correct' && (
          <div className="feedback feedback-ok">
            <strong>答对了！</strong> 这就是 {target.name}（{target.solfege}）。{target.hint}
          </div>
        )}
        {feedback.kind === 'wrong' && (
          <div className="feedback feedback-err">
            <strong>还差一点。</strong> 你点的是 {feedback.clickedLabel}，不是 {target.name}（{target.solfege}）。{target.hint}
          </div>
        )}
        {feedback.kind === null && (
          <div className="feedback feedback-hint">点击键盘上的任意一个键。点对后键盘会高亮所有属于这个音名的键。</div>
        )}
      </div>

      <Piano
        range={PIANO_RANGE_LESSON}
        marks={marks}
        wrongMidis={wrongMidis}
        labels="both"
        size="md"
        onKeyClick={handleKey}
        ariaLabel="找音名用的钢琴键盘"
        testId="notefinder-piano"
      />

      <div className="interactive-footer">
        <RoleLegend
          items={[
            { label: '找到的目标音', color: '#C2410C' },
            { label: '刚才点错的键（红圈）', color: '#C92A2A' },
          ]}
        />
        <div className="interactive-actions">
          {state.solved && (
            <button type="button" className="btn btn-primary" onClick={goNext}>
              {safeIndex === TARGETS.length - 1 ? '完成挑战' : '下一个音'}
              <span aria-hidden="true"> →</span>
            </button>
          )}
          <OpenInToolButton tool="piano" fromLessonId={lessonId} label="在虚拟钢琴中打开" />
        </div>
      </div>
      <p className="interactive-tip">小提示：钢琴也支持键盘操作，Tab 聚焦后可用 ← → 移动、Enter 或空格点击。</p>
    </div>
  )
}
