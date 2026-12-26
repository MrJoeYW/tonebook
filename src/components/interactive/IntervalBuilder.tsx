import { audioEngine } from '../../audio/engine'
import type { AudioExample } from '../../audio/playExample'
import { usePersistentState } from '../../lib/hooks'
import { intervalFromSemitones, intervalBetween } from '../../music/intervals'
import { nameFromMidi, prettyNote } from '../../music/pitch'
import { ROLE_META, makeNoteRole } from '../../music/roles'
import type { NoteRole } from '../../music/roles'
import { ListenButton } from '../ListenButton'
import { OpenInToolButton } from '../OpenInToolButton'
import { Piano, PIANO_RANGE_ONE_OCTAVE } from '../Piano'
import type { PianoKeyInfo } from '../Piano'
import { RoleLegend } from '../RoleLegend'

interface BuilderState {
  rootMidi: number | null
  secondMidi: number | null
}

const MIN_MIDI = 60
const MAX_MIDI = 72

const REFERENCES = [
  { from: 'C4', to: 'D4', semitones: 2 },
  { from: 'C4', to: 'Eb4', semitones: 3 },
  { from: 'C4', to: 'E4', semitones: 4 },
  { from: 'C4', to: 'F4', semitones: 5 },
  { from: 'C4', to: 'G4', semitones: 7 },
  { from: 'C4', to: 'C5', semitones: 12 },
] as const

const REF_MIDI: Record<string, number> = { C4: 60, D4: 62, Eb4: 63, E4: 64, F4: 65, G4: 67, C5: 72 }

function sanitizeMidi(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_MIDI && value <= MAX_MIDI ? value : null
}

function pitchOf(midi: number): string {
  return nameFromMidi(midi).replace(/-?\d+$/, '')
}

function withOctave(midi: number): string {
  return nameFromMidi(midi)
}

/**
 * 第 3 课交互：在钢琴上点两个音，实时显示音程名称、度数、半音数，
 * 并用音程家族颜色标出下方音与上方音。
 */
export function IntervalBuilder({ lessonId, showToolLink = true }: { lessonId?: string; showToolLink?: boolean }) {
  const [raw, setState] = usePersistentState<BuilderState>('lesson-3-interval-builder', {
    rootMidi: null,
    secondMidi: null,
  })
  const rootMidi = sanitizeMidi(raw.rootMidi)
  const secondMidi = sanitizeMidi(raw.secondMidi)

  const [notice, setNotice] = usePersistentState<string>('lesson-3-interval-notice', '')

  const handleKey = (info: PianoKeyInfo) => {
    audioEngine.playNote(info.midi, { duration: 0.85, timbre: 'piano' })
    if (rootMidi === null || secondMidi !== null) {
      setState({ rootMidi: info.midi, secondMidi: null })
      setNotice('')
      return
    }
    if (info.midi === rootMidi) {
      setNotice('这是同一个音。请再点一个不同的琴键，听听它们之间的距离。')
      return
    }
    setState({ rootMidi, secondMidi: info.midi })
    setNotice('')
  }

  const reset = () => {
    setState({ rootMidi: null, secondMidi: null })
    setNotice('')
  }

  const complete = rootMidi !== null && secondMidi !== null
  const result = complete ? intervalBetween(rootMidi, secondMidi) : null
  const info = result?.info ?? null

  const pickReference = (ref: (typeof REFERENCES)[number]) => {
    const a = REF_MIDI[ref.from]
    const b = REF_MIDI[ref.to]
    setState({ rootMidi: a, secondMidi: b })
    setNotice('')
    audioEngine.playNote(a, { duration: 0.6, timbre: 'piano' })
    audioEngine.playNote(b, { when: 0.4, duration: 0.9, timbre: 'piano' })
  }

  const marks: NoteRole[] = []
  if (complete && result && info) {
    marks.push(makeNoteRole({ name: pitchOf(result.low), role: 'root', degree: '1', intervalLabel: '下方音', roleLabel: '下方音' }))
    marks.push(
      makeNoteRole({
        name: pitchOf(result.high),
        role: 'fifth',
        degree: String(info.number),
        intervalLabel: info.nameZh,
        roleLabel: `${info.nameZh}`,
        color: info.color,
        soft: info.soft,
        onColor: info.onColor,
      }),
    )
  } else if (rootMidi !== null) {
    marks.push(makeNoteRole({ name: pitchOf(rootMidi), role: 'root', degree: '1', intervalLabel: '下方音', roleLabel: '下方音' }))
  }

  const example: AudioExample | null =
    complete && result
      ? {
          description: `${result.lowName} 与 ${result.highName}：先同时按下，再先后弹奏`,
          groups: [
            { label: `同时：${result.lowName} + ${result.highName}`, notes: [withOctave(result.low), withOctave(result.high)], style: 'chord', holdSeconds: 1.2 },
            { label: `先后：${result.lowName} → ${result.highName}`, notes: [withOctave(result.low), withOctave(result.high)], style: 'sequence', noteMs: 560 },
          ],
        }
      : null

  return (
    <div className="interactive interactive-interval">
      <div className="interval-layout">
        <div className="interval-controls">
          <div className="interval-pick-hint">
            {rootMidi === null ? (
              <p>
                <span className="pick-step">第 1 步</span> 点一个音，作为下方音（起点）。
              </p>
            ) : !complete ? (
              <p>
                <span className="pick-step">第 2 步</span> 已选择下方音 <strong>{withOctave(rootMidi)}</strong>，再点一个不同的音。
              </p>
            ) : (
              <p>
                <span className="pick-step">完成</span> 再点任意一个音，会把它当作新的下方音重新开始。
              </p>
            )}
          </div>
          {notice && (
            <div className="feedback feedback-hint" role="status">
              {notice}
            </div>
          )}
        </div>

        <Piano
          range={PIANO_RANGE_ONE_OCTAVE}
          marks={marks}
          labels="both"
          size="md"
          onKeyClick={handleKey}
          ariaLabel="音程探索器钢琴"
          testId="interval-piano"
        />
      </div>

      <div className="interval-result" aria-live="polite">
        {complete && result && info ? (
          <>
            <div className="interval-badge" style={{ background: info.soft, borderColor: info.color }}>
              <span className="interval-badge-value" style={{ color: info.color }}>
                {info.nameZh}
              </span>
              <span className="interval-badge-meta" style={{ color: info.color }}>
                {result.lowName} → {result.highName} · {result.semitones} 个半音
              </span>
            </div>
            <div className="interval-actions">
              {example && <ListenButton example={example} label="听这个音程" size="sm" showDescription={false} />}
              <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>
                重新选择
              </button>
            </div>
          </>
        ) : (
          <div className="interval-empty">
            <span className="interval-empty-mark">?</span>
            <p>选好两个音后，这里会显示音程的名称、度数和半音数量。</p>
          </div>
        )}
      </div>

      <div className="reference-block">
        <div className="control-label">试试这些参考音程</div>
        <div className="reference-chips">
          {REFERENCES.map((ref) => {
            const refInfo = intervalFromSemitones(ref.semitones)
            const active = Boolean(
              complete && result && result.low === REF_MIDI[ref.from] && result.high === REF_MIDI[ref.to],
            )
            return (
              <button
                key={ref.semitones}
                type="button"
                className={`reference-chip ${active ? 'is-active' : ''}`}
                onClick={() => pickReference(ref)}
                aria-pressed={active}
              >
                <span className="reference-chip-dot" style={{ background: refInfo?.color ?? '#7A6F63' }} />
                <span>{refInfo?.nameZh}</span>
                <span className="reference-chip-notes">
                  {prettyNote(ref.from.replace(/\d/g, ''))}→{prettyNote(ref.to.replace(/\d/g, ''))}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="interactive-footer">
        <RoleLegend
          items={[
            { label: '下方音', color: ROLE_META.root.color },
            ...(info ? [{ label: `上方音 · ${info.familyZh}`, color: info.color }] : [{ label: '上方音（按音程家族上色）', color: '#9A8F82' }]),
          ]}
        />
        <div className="interactive-actions">
          {showToolLink && (
            <OpenInToolButton
              tool="ear-training"
              params={{ tab: 'reference' }}
              fromLessonId={lessonId}
              label="在听音练习中打开"
            />
          )}
        </div>
      </div>
    </div>
  )
}
