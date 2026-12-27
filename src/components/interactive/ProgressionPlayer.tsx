import { useCallback, useEffect, useRef, useState } from 'react'
import { audioEngine } from '../../audio/engine'
import {
  DEFAULT_PROGRESSION_ID,
  DEFAULT_PROGRESSION_KEY,
  PROGRESSIONS,
  PROGRESSION_KEYS,
  getProgression,
} from '../../content/progressions'
import { usePersistentState } from '../../lib/hooks'
import { prettyNote } from '../../music/pitch'
import { buildDiatonicChords } from '../../music/diatonic'
import type { DiatonicChord } from '../../music/model'
import { HarmonyBoard } from '../HarmonyBoard'
import { Icon } from '../Icon'
import { OpenInToolButton } from '../OpenInToolButton'
import { PressButton } from '../PressButton'

interface PlayerSettings {
  key: string
  progressionId: string
}

const CHORD_STEP_SECONDS = 1.4
const START_DELAY_SECONDS = 0.08

function sanitize(value: PlayerSettings): PlayerSettings {
  const key = (PROGRESSION_KEYS as readonly string[]).includes(value?.key) ? value.key : DEFAULT_PROGRESSION_KEY
  const progressionId = PROGRESSIONS.some((p) => p.id === value?.progressionId) ? value.progressionId : DEFAULT_PROGRESSION_ID
  return { key, progressionId }
}

/**
 * 第 6 课交互：选择调与和弦进行，点击和弦卡片查看同步的钢琴 / 指板，
 * 或按“播放进行”听完整循环，卡片随声音逐拍高亮。
 */
export function ProgressionPlayer({ lessonId }: { lessonId?: string }) {
  const [raw, setSettings] = usePersistentState<PlayerSettings>('lesson-6-progression-player', {
    key: DEFAULT_PROGRESSION_KEY,
    progressionId: DEFAULT_PROGRESSION_ID,
  })
  const { key, progressionId } = sanitize(raw)
  const progression = getProgression(progressionId)
  const diatonic = buildDiatonicChords(key)
  const chords: DiatonicChord[] = progression.degrees
    .map((degree) => diatonic[degree - 1])
    .filter((c): c is DiatonicChord => Boolean(c))

  const [currentIndex, setCurrentIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const timersRef = useRef<number[]>([])
  const safeIndex = Math.max(0, Math.min(chords.length - 1, currentIndex))
  const current = chords[safeIndex]

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
  }, [])

  const stopPlayback = useCallback(() => {
    clearTimers()
    audioEngine.stopAll()
    setPlaying(false)
  }, [clearTimers])

  useEffect(
    () => () => {
      timersRef.current.forEach((id) => window.clearTimeout(id))
      audioEngine.stopAll()
    },
    [],
  )

  const changeKey = (nextKey: string) => {
    if (nextKey === key) return
    stopPlayback()
    setCurrentIndex(0)
    setSettings({ key: nextKey, progressionId })
  }

  const changeProgression = (nextId: string) => {
    if (nextId === progressionId) return
    stopPlayback()
    setCurrentIndex(0)
    setSettings({ key, progressionId: nextId })
  }

  const selectChord = (index: number) => {
    stopPlayback()
    setCurrentIndex(index)
    const chord = chords[index]
    if (!chord) return
    const midis = (chord.selection.voicing ?? []).map((v) => v.midi)
    audioEngine.resume()
    audioEngine.playChord(midis, { duration: 1.25, timbre: 'piano' })
  }

  const togglePlay = () => {
    if (playing) {
      stopPlayback()
      return
    }
    clearTimers()
    audioEngine.resume()
    const start = START_DELAY_SECONDS
    chords.forEach((chord, i) => {
      const midis = (chord.selection.voicing ?? []).map((v) => v.midi)
      audioEngine.playChord(midis, {
        when: start + i * CHORD_STEP_SECONDS,
        duration: CHORD_STEP_SECONDS * 0.86,
        timbre: 'piano',
      })
      timersRef.current.push(
        window.setTimeout(() => setCurrentIndex(i), (start + i * CHORD_STEP_SECONDS) * 1000),
      )
    })
    timersRef.current.push(
      window.setTimeout(() => {
        setPlaying(false)
        setCurrentIndex(0)
      }, (start + chords.length * CHORD_STEP_SECONDS) * 1001),
    )
    setPlaying(true)
  }

  const currentNotes = current ? current.selection.notes.map((n) => n.pretty).join(' – ') : ''

  return (
    <div className="interactive interactive-progression">
      <div className="explorer-controls">
        <div className="control-group">
          <span className="control-label">调</span>
          <div className="chip-row" role="group" aria-label="选择调">
            {PROGRESSION_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                className={`note-choice ${k === key ? 'is-active' : ''}`}
                aria-pressed={k === key}
                onClick={() => changeKey(k)}
                data-testid={`prog-key-${k}`}
              >
                {prettyNote(k)} 大调
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="progression-picker" role="group" aria-label="选择和弦进行">
        {PROGRESSIONS.map((p) => {
          const active = p.id === progressionId
          return (
            <button
              key={p.id}
              type="button"
              className={`progression-option ${active ? 'is-active' : ''}`}
              aria-pressed={active}
              onClick={() => changeProgression(p.id)}
              data-testid={`prog-option-${p.id}`}
            >
              <span className="progression-formula">{p.formula}</span>
              <span className="progression-name">{p.name}</span>
            </button>
          )
        })}
      </div>

      <div className="progression-head">
        <div>
          <span className="eyebrow" data-testid="prog-title">
            {prettyNote(key)} 大调 · {progression.name} {progression.formula}
          </span>
          <p className="progression-desc">{progression.description}</p>
        </div>
        <button
          type="button"
          className={`btn btn-primary play-progression-btn ${playing ? 'is-playing' : ''}`}
          onClick={togglePlay}
          aria-pressed={playing}
          data-testid="prog-play"
        >
          <Icon name={playing ? 'stop' : 'play'} size={16} />
          <span>{playing ? '停止播放' : '播放进行'}</span>
        </button>
      </div>

      <div className="prog-cards" role="group" aria-label={`${prettyNote(key)} 大调的 ${progression.formula}`}>
        {chords.map((chord, i) => {
          const active = i === safeIndex
          return (
            <PressButton
              key={`${progressionId}-${i}-${chord.symbol}`}
              type="button"
              className={`prog-card ${active ? 'is-active' : ''}`}
              aria-pressed={active}
              onPress={() => selectChord(i)}
              data-testid={`prog-card-${i}`}
              data-symbol={chord.symbol}
            >
              <span className="prog-roman">{chord.roman}</span>
              <span className="prog-symbol">{chord.symbol}</span>
              <span className="prog-notes">{chord.selection.notes.map((n) => n.pretty).join(' – ')}</span>
            </PressButton>
          )
        })}
      </div>

      <p className="prog-current" aria-live="polite" data-testid="prog-current">
        <span className="current-tag">{current?.roman} 级</span>
        <strong>{current?.label}</strong>
        <span className="prog-current-notes">（{currentNotes}）</span>
        <span className="prog-current-hint">点击卡片或在下方查看它在钢琴与指板上的位置</span>
      </p>

      {current && (
        <HarmonyBoard
          selection={current.selection}
          pianoRange={['C4', 'C6']}
          pianoLabels="name"
          fretLabelMode="degree"
          pianoTestId="prog-piano"
          fretTestId="prog-fretboard"
        />
      )}

      <div className="interactive-footer">
        <p className="interactive-footnote">
          钢琴与指板显示的是当前选中的 <strong>{current?.roman} 级</strong> 和弦。播放进行时，上方卡片会按顺序自动高亮。
        </p>
        <div className="interactive-actions">
          {current && (
            <OpenInToolButton
              tool="chords"
              params={{ root: current.root, quality: current.qualityId }}
              fromLessonId={lessonId}
              label="在和弦探索器中打开当前和弦"
            />
          )}
        </div>
      </div>
    </div>
  )
}
