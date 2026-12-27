import type { CSSProperties } from 'react'
import { Key } from 'tonal'
import type { AudioExample } from '../../audio/playExample'
import { audioEngine } from '../../audio/engine'
import { usePersistentState } from '../../lib/hooks'
import { pcOf, prettyNote } from '../../music/pitch'
import { buildScale, scalePlayback } from '../../music/scales'
import { ListenButton } from '../ListenButton'
import { HarmonyBoard } from '../HarmonyBoard'
import { OpenInToolButton } from '../OpenInToolButton'
import { PressButton } from '../PressButton'

type ScaleMode = 'major' | 'minor'

interface ExplorerState {
  root: string
  mode: ScaleMode
}

const MAJOR_ROOTS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F']
const MINOR_ROOTS = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'Bb', 'F', 'C', 'G', 'D']

function rootsFor(mode: ScaleMode): string[] {
  return mode === 'major' ? MAJOR_ROOTS : MINOR_ROOTS
}

function sanitize(value: ExplorerState): ExplorerState {
  const mode: ScaleMode = value?.mode === 'minor' ? 'minor' : 'major'
  const roots = rootsFor(mode)
  const root = roots.includes(value?.root) ? value.root : mode === 'major' ? 'C' : 'A'
  return { root, mode }
}

function relativeMajorOf(minorRoot: string): string {
  return Key.minorKey(minorRoot).relativeMajor
}

function relativeMinorOf(majorRoot: string): string {
  return Key.majorKey(majorRoot).minorRelative
}

/**
 * 第 4 课交互：选择主音与大调 / 自然小调，同步展示钢琴、指板、公式与七级音。
 */
export function ScaleExplorer({ lessonId }: { lessonId?: string }) {
  const [raw, setRaw] = usePersistentState<ExplorerState>('lesson-4-scale-explorer', { root: 'C', mode: 'major' })
  const { root, mode } = sanitize(raw)
  const selection = buildScale(root, mode)
  const rootPc = pcOf(root)
  const baseMidi = 60 + rootPc
  const playback = scalePlayback(selection)

  const changeMode = (next: ScaleMode) => {
    if (next === mode) return
    let nextRoot = root
    if (next === 'minor' && !MINOR_ROOTS.includes(root)) nextRoot = relativeMinorOf(root)
    if (next === 'major' && !MAJOR_ROOTS.includes(root)) nextRoot = relativeMajorOf(root)
    setRaw({ root: nextRoot, mode: next })
  }

  const notes = selection.notes
  const example: AudioExample = {
    description: `${selection.label}：上行一个八度，再下行回来`,
    groups: [
      { label: `${selection.symbol} · 上行`, notes: playback.up.map((v) => v.withOctave), style: 'sequence', noteMs: 320 },
      { label: `${selection.symbol} · 下行`, notes: playback.down.map((v) => v.withOctave), style: 'sequence', noteMs: 320 },
    ],
  }

  return (
    <div className="interactive interactive-scale">
      <div className="explorer-controls">
        <div className="control-group">
          <span className="control-label">调式</span>
          <div className="segmented" role="group" aria-label="选择大调或自然小调">
            <button
              type="button"
              className={`segment ${mode === 'major' ? 'is-active' : ''}`}
              aria-pressed={mode === 'major'}
              onClick={() => changeMode('major')}
            >
              大调
            </button>
            <button
              type="button"
              className={`segment ${mode === 'minor' ? 'is-active' : ''}`}
              aria-pressed={mode === 'minor'}
              onClick={() => changeMode('minor')}
            >
              自然小调
            </button>
          </div>
        </div>
        <div className="control-group control-group-grow">
          <span className="control-label">{mode === 'major' ? '大调主音' : '小调主音'}</span>
          <div className="chip-row" role="group" aria-label="选择主音">
            {rootsFor(mode).map((r) => (
              <button
                key={r}
                type="button"
                className={`note-choice ${r === root ? 'is-active' : ''}`}
                aria-pressed={r === root}
                onClick={() => setRaw({ root: r, mode })}
                data-testid={`scale-root-${r}`}
              >
                {prettyNote(r)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="scale-summary">
        <div className="scale-summary-main">
          <span className="eyebrow">当前音阶</span>
          <h3>{selection.label}</h3>
        </div>
        <div className="scale-formula" data-testid="scale-formula">
          <span className="control-label">相邻两音的距离</span>
          <strong>{selection.formula}</strong>
        </div>
        <ListenButton example={example} label="听这条音阶" size="sm" showDescription={false} />
      </div>

      <div className="degree-list" data-testid="degree-list" aria-label={`${selection.label}的七个音级`}>
        {notes.map((note, i) => {
          const semitone = (note.pc - rootPc + 12) % 12
          const midi = baseMidi + semitone
          return (
            <PressButton
              key={note.name}
              type="button"
              className="degree-card"
              style={{ '--chip-color': note.color, '--chip-soft': note.soft } as CSSProperties}
              onPress={() => {
                audioEngine.resume()
                audioEngine.playNote(midi, { duration: 0.85, timbre: 'piano' })
              }}
              aria-label={`第 ${i + 1} 级，${note.pretty}，${note.solfege}，${note.intervalLabel}，点击播放`}
              data-testid={`degree-${i + 1}`}
            >
              <span className="degree-top">
                <span className="degree-num" style={{ background: note.color, color: note.onColor }}>
                  {i + 1}
                </span>
                <span className="degree-role">{note.roleLabel}</span>
              </span>
              <strong className="degree-note">{note.pretty}</strong>
              <span className="degree-solfege">{note.solfege}</span>
              <span className="degree-interval">{note.intervalLabel}</span>
              {selection.degreeNames?.[i] && <span className="degree-name">{selection.degreeNames[i]}</span>}
            </PressButton>
          )
        })}
      </div>

      <HarmonyBoard
        selection={selection}
        pianoRange={['C4', 'C6']}
        pianoLabels="name"
        fretLabelMode="name"
        pianoTestId="scale-piano"
        fretTestId="scale-fretboard"
      />

      <div className="interactive-footer">
        <p className="interactive-footnote">
          彩色音（1、3、5、7 级）是主七和弦的组成音，灰色音（2、4、6 级）是非和弦音。点击上方任意一级可以单独听它。
        </p>
        <div className="interactive-actions">
          <OpenInToolButton
            tool="fretboard"
            params={{ kind: 'scale', root, scale: mode }}
            fromLessonId={lessonId}
            label="在吉他指板工具中查看音阶"
          />
        </div>
      </div>
    </div>
  )
}
