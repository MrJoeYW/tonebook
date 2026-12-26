import { audioEngine } from '../../audio/engine'
import { OpenInToolButton } from '../OpenInToolButton'
import { Piano, PIANO_RANGE_ONE_OCTAVE } from '../Piano'
import type { PianoExactMark, PianoKeyInfo } from '../Piano'
import { RoleLegend } from '../RoleLegend'
import { ROLE_META, makeNoteRole } from '../../music/roles'
import { nameFromMidi, prettyNote, solfegeOf } from '../../music/pitch'
import { FRET_COUNT, GUITAR_STRINGS } from '../../music/fretboard'
import type { GuitarString } from '../../music/fretboard'
import { usePersistentState } from '../../lib/hooks'

interface LabState {
  startMidi: number
  step: 0 | 1 | 2
}

const MIN_MIDI = 60
const MAX_MIDI = 72

function pitchOf(midi: number, flats = false): string {
  const name = nameFromMidi(midi, flats)
  return name.replace(/-?\d+$/, '')
}

/** 找到一根能同时放下起始音与目标音的弦（弦枕位置尽量靠近） */
function findStringStrip(startMidi: number, maxStep: number): { str: GuitarString; startFret: number } | null {
  let best: { str: GuitarString; startFret: number } | null = null
  for (const str of GUITAR_STRINGS) {
    const fret = startMidi - str.openMidi
    if (fret < 0 || fret + maxStep > FRET_COUNT) continue
    if (!best || fret < best.startFret) best = { str, startFret: fret }
  }
  return best
}

interface StringStripProps {
  str: GuitarString
  startFret: number
  step: number
  startPitch: string
  targetPitch: string | null
}

function StringStrip({ str, startFret, step, startPitch, targetPitch }: StringStripProps) {
  const left = 96
  const openW = 38
  const fretW = 44
  const nutX = left + openW
  const width = nutX + FRET_COUNT * fretW + 12
  const height = 88
  const lineY = 54
  const centerX = (fret: number) => (fret === 0 ? left + openW / 2 : nutX + (fret - 0.5) * fretW)
  const startX = centerX(startFret)
  const targetX = step > 0 ? centerX(startFret + step) : null
  const openLetter = str.open.replace(/\d+$/, '')

  return (
    <div className="string-strip">
      <div className="fretboard-scroll">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ aspectRatio: `${width} / ${height}`, maxWidth: width }}
          role="img"
          aria-label={`第 ${str.string} 弦第 ${startFret} 品（${startPitch}）${targetPitch ? `到第 ${startFret + step} 品（${targetPitch}）` : ''}`}
          className="string-strip-svg"
        >
          <rect x={left} y={lineY - 20} width={width - left - 6} height={40} rx={8} fill="#2A211B" />
          {Array.from({ length: FRET_COUNT }, (_, i) => i + 1).map((fret) => (
            <line key={fret} x1={nutX + fret * fretW} y1={lineY - 17} x2={nutX + fret * fretW} y2={lineY + 17} stroke="#CDBDA6" strokeWidth={1.3} opacity={0.7} />
          ))}
          <line x1={left + 2} y1={lineY} x2={width - 10} y2={lineY} stroke="#D9CCB8" strokeWidth={2.2} />
          <line x1={nutX} y1={lineY - 19} x2={nutX} y2={lineY + 19} stroke="#F3E7D2" strokeWidth={4} strokeLinecap="round" />
          <text x={left - 14} y={lineY - 4} textAnchor="middle" fontSize={15} fontWeight={700} fill="#2A211B" style={{ fontFamily: 'inherit' }}>
            {openLetter}
          </text>
          <text x={left - 14} y={lineY + 12} textAnchor="middle" fontSize={9.5} fill="#8B7E70" style={{ fontFamily: 'inherit' }}>
            第 {str.string} 弦
          </text>
          {startFret === 0 && (
            <text x={left + openW / 2} y={lineY - 24} textAnchor="middle" fontSize={9.5} fill="#8B7E70" style={{ fontFamily: 'inherit' }}>
              空弦
            </text>
          )}
          {Array.from({ length: FRET_COUNT }, (_, i) => i + 1).map((fret) => (
            <text key={fret} x={centerX(fret)} y={lineY - 25} textAnchor="middle" fontSize={10} fill="#8B7E70" style={{ fontFamily: 'inherit' }}>
              {fret}
            </text>
          ))}

          {targetX !== null && (
            <g>
              <line x1={startX + 12} y1={lineY - 27} x2={targetX - 12} y2={lineY - 27} stroke="#1D5FBF" strokeWidth={1.6} />
              <path d={`M ${targetX - 12} ${lineY - 27} l -5 -3.5 v 7 Z`} fill="#1D5FBF" />
              <text x={(startX + targetX) / 2} y={lineY - 32} textAnchor="middle" fontSize={10} fontWeight={700} fill="#1D5FBF" style={{ fontFamily: 'inherit' }}>
                ＋{step} 半音
              </text>
            </g>
          )}

          <circle cx={startX} cy={lineY} r={13} fill={ROLE_META.root.color} stroke="rgba(255,252,245,0.5)" strokeWidth={1.3} />
          <text x={startX} y={lineY + 0.5} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={700} fill={ROLE_META.root.onColor} style={{ fontFamily: 'inherit' }}>
            {startPitch}
          </text>
          {targetX !== null && targetPitch && (
            <g>
              <circle cx={targetX} cy={lineY} r={13} fill={ROLE_META.fifth.color} stroke="rgba(252,253,255,0.5)" strokeWidth={1.3} />
              <text x={targetX} y={lineY + 0.5} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={700} fill={ROLE_META.fifth.onColor} style={{ fontFamily: 'inherit' }}>
                {targetPitch}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  )
}

/**
 * 第 2 课交互：选一个起始音，按 +1 半音 / +2 全音，
 * 同时在钢琴与吉他同一根弦上看到位置变化。
 */
export function SemitoneLab({ lessonId }: { lessonId?: string }) {
  const [raw, setState] = usePersistentState<LabState>('lesson-2-semitone-lab', { startMidi: 60, step: 0 })
  const startMidi = Number.isInteger(raw.startMidi) && raw.startMidi >= MIN_MIDI && raw.startMidi <= MAX_MIDI ? raw.startMidi : 60
  const step: 0 | 1 | 2 = raw.step === 1 || raw.step === 2 ? raw.step : 0

  const targetMidi = startMidi + step
  const overflow = step > 0 && targetMidi > MAX_MIDI
  const canSemitone = startMidi + 1 <= MAX_MIDI
  const canWholeTone = startMidi + 2 <= MAX_MIDI

  const startName = nameFromMidi(startMidi)
  const startPitch = pitchOf(startMidi)
  const startPretty = prettyNote(startPitch)
  const targetName = !overflow && step > 0 ? nameFromMidi(targetMidi) : null
  const targetPitch = targetName ? pitchOf(targetMidi) : null

  const strip = findStringStrip(startMidi, 2)

  // 只高亮具体的起始键与终点键（例如 C4 不会连带高亮 C5）
  const keyMarks: PianoExactMark[] = [
    { ...makeNoteRole({ name: startPitch, role: 'root', degree: '起', intervalLabel: '起始音', roleLabel: '起始音' }), midi: startMidi },
  ]
  if (step > 0 && !overflow && targetPitch) {
    keyMarks.push({
      ...makeNoteRole({ name: targetPitch, role: 'fifth', degree: '终', intervalLabel: '目标音', roleLabel: '目标音' }),
      midi: targetMidi,
    })
  }

  const playPair = (n: 1 | 2) => {
    audioEngine.playNote(startMidi, { duration: 0.55, timbre: 'piano' })
    audioEngine.playNote(startMidi + n, { when: 0.38, duration: 0.95, timbre: 'piano' })
  }

  const chooseStep = (n: 1 | 2) => {
    if ((n === 1 && !canSemitone) || (n === 2 && !canWholeTone)) return
    setState({ startMidi, step: n })
    playPair(n)
  }

  const handlePiano = (info: PianoKeyInfo) => {
    setState({ startMidi: info.midi, step: 0 })
    audioEngine.playNote(info.midi, { duration: 0.8, timbre: 'piano' })
  }

  const startWithOctave = `${startPretty}${startName.replace(/^[A-G]#?/, '')}`
  const targetWithOctave = targetName ? `${prettyNote(targetPitch ?? '')}${targetName.replace(/^[A-G]#?/, '')}` : null

  return (
    <div className="interactive interactive-semitone">
      <div className="semitone-controls">
        <div className="control-group">
          <span className="control-label">起点</span>
          <div className="selected-note-pill" data-testid="semitone-start">
            <span className="note-pill-dot" style={{ background: ROLE_META.root.color }} />
            <strong>{startWithOctave}</strong>
            <span>{solfegeOf(startPitch)}</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setState({ startMidi, step: 0 })
            }}
            disabled={step === 0}
          >
            清除终点
          </button>
        </div>
        <div className="control-group">
          <span className="control-label">向上走多远？</span>
          <div className="segmented" role="group" aria-label="选择音高距离">
            <button
              type="button"
              className={`segment ${step === 1 ? 'is-active' : ''}`}
              aria-pressed={step === 1}
              onClick={() => chooseStep(1)}
              disabled={!canSemitone}
            >
              ＋1 半音
            </button>
            <button
              type="button"
              className={`segment ${step === 2 ? 'is-active' : ''}`}
              aria-pressed={step === 2}
              onClick={() => chooseStep(2)}
              disabled={!canWholeTone}
            >
              ＋2 全音
            </button>
          </div>
        </div>
      </div>

      <div className="feedback-row" aria-live="polite">
        {overflow && (
          <div className="feedback feedback-hint">
            {startWithOctave} 已经到了这个键盘的顶端，再往上就超出范围了。换一个低一点的起始音试试。
          </div>
        )}
        {!overflow && step === 0 && (
          <div className="feedback feedback-hint">
            当前起始音是 <strong>{startWithOctave}</strong>。点击上方键盘可以换一个音，再按“＋1 半音”或“＋2 全音”。
          </div>
        )}
        {!overflow && step === 1 && targetWithOctave && (
          <div className="feedback feedback-ok">
            <strong>{startWithOctave} → {targetWithOctave}</strong>：升高 1 个半音。在钢琴上它们是紧挨着的两个键；在吉他同一根弦上，它们是相邻的两品。
          </div>
        )}
        {!overflow && step === 2 && targetWithOctave && (
          <div className="feedback feedback-ok">
            <strong>{startWithOctave} → {targetWithOctave}</strong>：升高 2 个半音，也就是一个全音。在钢琴上跨过中间的一个键；在吉他同一根弦上，相隔 2 品。
          </div>
        )}
      </div>

      <div className="board-panel">
        <div className="board-caption">
          <span>钢琴</span>
          <span className="board-caption-hint">点击任意琴键更换起始音</span>
        </div>
        <Piano
          range={PIANO_RANGE_ONE_OCTAVE}
          keyMarks={keyMarks}
          labels="both"
          size="md"
          onKeyClick={handlePiano}
          ariaLabel="半音与全音试验台钢琴"
          testId="semitone-piano"
        />
      </div>

      {strip && (
        <div className="board-panel">
          <div className="board-caption">
            <span>吉他同一根弦</span>
            <span className="board-caption-hint">
              第 {strip.str.string} 弦（{strip.str.open.replace(/\d+$/, '')} 弦）：第 {strip.startFret} 品
              {step > 0 && !overflow ? ` → 第 ${strip.startFret + step} 品` : ''}
            </span>
          </div>
          <StringStrip
            str={strip.str}
            startFret={strip.startFret}
            step={step}
            startPitch={startPitch}
            targetPitch={!overflow ? targetPitch : null}
          />
        </div>
      )}

      <div className="interactive-footer">
        <RoleLegend
          items={[
            { label: '起始音', color: ROLE_META.root.color },
            ...(step > 0 && !overflow ? [{ label: '终点', color: ROLE_META.fifth.color }] : []),
          ]}
        />
        <div className="interactive-actions">
          <OpenInToolButton
            tool="fretboard"
            params={{ kind: 'note', note: startName }}
            fromLessonId={lessonId}
            label="在吉他指板工具中打开"
          />
        </div>
      </div>
    </div>
  )
}
