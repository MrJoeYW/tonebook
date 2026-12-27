import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { audioEngine } from '../../audio/engine'
import { playRhythm } from '../../audio/rhythm'
import { usePersistentState } from '../../lib/hooks'
import {
  RHYTHM_PATTERNS,
  eventIndexAtBeat,
  getRhythmPattern,
  layoutEvents,
  timeSignature,
} from '../../music/rhythm'
import { Icon } from '../Icon'
import { NoteGlyph, noteTone } from '../NoteGlyph'
import { PressButton } from '../PressButton'

const BEATS = timeSignature('4/4').beatsPerBar
const BPM_MIN = 50
const BPM_MAX = 160

interface PatternState {
  patternId: string
  bpm: number
}

const DEFAULT_STATE: PatternState = {
  patternId: RHYTHM_PATTERNS[0].id,
  bpm: 80,
}

function sanitize(raw: unknown): PatternState {
  const value = (raw ?? {}) as Partial<PatternState>
  const pattern = getRhythmPattern(typeof value.patternId === 'string' ? value.patternId : undefined)
  const bpm =
    typeof value.bpm === 'number' && Number.isFinite(value.bpm)
      ? Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value.bpm)))
      : DEFAULT_STATE.bpm
  return { patternId: pattern.id, bpm }
}

/**
 * 第 5 课（节奏篇第 3 课）交互：节奏型练习场。
 * 选择节奏型，听两遍（先有一小节预备拍），也可以用大按钮跟着拍。
 */
export function RhythmPatternLab() {
  const [raw, setRaw] = usePersistentState<PatternState>('lesson-11-rhythm-pattern-lab', DEFAULT_STATE)
  const { patternId, bpm } = sanitize(raw)
  const pattern = getRhythmPattern(patternId)
  const laidOut = layoutEvents(pattern.events)

  const [playing, setPlaying] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'countin' | 'play'>('idle')
  const [activeBeat, setActiveBeat] = useState<number | null>(null)
  const [taps, setTaps] = useState(0)
  const cancelRef = useRef<(() => void) | null>(null)

  const stopPlayback = useCallback(() => {
    cancelRef.current?.()
    cancelRef.current = null
    setPlaying(false)
    setPhase('idle')
    setActiveBeat(null)
  }, [])

  useEffect(
    () => () => {
      cancelRef.current?.()
      cancelRef.current = null
      audioEngine.stopAll()
    },
    [],
  )

  const choosePattern = (nextId: string) => {
    if (nextId === patternId) return
    stopPlayback()
    setTaps(0)
    setRaw({ patternId: nextId, bpm })
  }

  const changeBpm = (next: number) => {
    stopPlayback()
    setRaw({ patternId, bpm: next })
  }

  const togglePlay = () => {
    if (playing) {
      stopPlayback()
      return
    }
    setPlaying(true)
    setPhase('countin')
    setActiveBeat(null)
    cancelRef.current = playRhythm({
      bpm,
      meter: '4/4',
      bars: [pattern.events],
      countInBars: 1,
      clicks: true,
      loops: 2,
      callbacks: {
        onPulse: ({ phase: nextPhase, pulse }) => {
          setPhase(nextPhase)
          setActiveBeat(pulse)
        },
        onEnd: () => {
          cancelRef.current = null
          setPlaying(false)
          setPhase('idle')
          setActiveBeat(null)
        },
      },
    })
  }

  const tap = () => {
    audioEngine.resume()
    audioEngine.playClick({ accent: 'weak' })
    setTaps((n) => n + 1)
  }

  const activeEvent = phase === 'play' && activeBeat !== null ? eventIndexAtBeat(pattern.events, activeBeat) : -1
  const accentSet = new Set(pattern.accentIndexes ?? [])

  const statusText =
    phase === 'countin'
      ? '预备拍：先跟着数 1 2 3 4'
      : phase === 'play'
        ? `正在播放${activeBeat !== null ? ` · 第 ${activeBeat + 1} 拍` : ''}`
        : `一小节 ${pattern.events.length} 个音符 · 共 4 拍`

  return (
    <div className="interactive interactive-rhythm" data-testid="rhythm-pattern-lab">
      <div className="pattern-cards" role="group" aria-label="选择节奏型">
        {RHYTHM_PATTERNS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`pattern-card ${item.id === pattern.id ? 'is-active' : ''}`}
            aria-pressed={item.id === pattern.id}
            onClick={() => choosePattern(item.id)}
            data-testid={`pattern-${item.id}`}
          >
            <strong>{item.name}</strong>
            <span>{item.description}</span>
          </button>
        ))}
      </div>

      <div className="rhythm-bar-panel">
        <div className="rhythm-bar-head">
          <span className="control-label">4/4 拍 · {pattern.name}</span>
          <span className="rhythm-bar-total" data-testid="pattern-status">
            {statusText}
          </span>
        </div>
        <div className="rhythm-beat-ruler" aria-hidden="true">
          {Array.from({ length: BEATS }, (_, i) => (
            <span
              key={i}
              className={`rhythm-beat-mark ${phase === 'play' && activeBeat === i ? 'is-active' : ''} ${i === 0 ? 'is-strong' : ''}`}
            >
              {i + 1}
            </span>
          ))}
        </div>
        <div className="rhythm-bar-blocks" aria-label={`${pattern.name} 的音符排列`}>
          {laidOut.map((item) => {
            const tone = noteTone(item.id)
            const isActive = phase === 'play' && item.index === activeEvent
            const accent = accentSet.has(item.index)
            return (
              <div
                key={item.index}
                className={`rhythm-block ${isActive ? 'is-playing' : ''} ${accent ? 'is-accent' : ''}`}
                style={
                  {
                    flexGrow: item.def.beats,
                    '--block-color': tone.color,
                    '--block-soft': tone.soft,
                    '--block-on': tone.onColor,
                  } as CSSProperties
                }
                data-testid={`pattern-block-${item.index}`}
                data-value={item.id}
              >
                <NoteGlyph value={item.id} size={24} />
                <span className="rhythm-block-name">{item.def.short}</span>
                {accent && <span className="rhythm-block-accent">重音</span>}
              </div>
            )
          })}
        </div>
      </div>

      <div className="rhythm-toolbar">
        <div className="control-group rhythm-tempo">
          <label className="control-label" htmlFor="pattern-bpm">
            速度：{bpm} BPM
          </label>
          <input
            id="pattern-bpm"
            className="rhythm-range"
            type="range"
            min={BPM_MIN}
            max={BPM_MAX}
            step={1}
            value={bpm}
            onChange={(event) => changeBpm(Number(event.target.value))}
            data-testid="pattern-bpm"
          />
        </div>
        <div className="rhythm-play-row">
          <button
            type="button"
            className={`btn ${playing ? 'btn-outline' : 'btn-primary'}`}
            onClick={togglePlay}
            aria-pressed={playing}
            data-testid="pattern-play"
          >
            <Icon name={playing ? 'stop' : 'play'} size={16} />
            {playing ? '停止播放' : '播放节奏型（含预备拍）'}
          </button>
        </div>
      </div>

      <div className="feedback-row" aria-live="polite">
        <div className="feedback feedback-hint" data-testid="pattern-tip">
          <strong>{pattern.name}</strong>：{pattern.tip}
        </div>
      </div>

      <div className="tap-pad-row">
        <PressButton
          type="button"
          className="tap-pad"
          onPress={tap}
          data-testid="pattern-tap"
          aria-label={`跟着节奏拍一下，已拍 ${taps} 下`}
        >
          <strong>跟着拍一下</strong>
          <span>听到拍点就点这里 · 已拍 {taps} 下</span>
        </PressButton>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setTaps(0)}
          disabled={taps === 0}
          data-testid="pattern-tap-reset"
        >
          清零
        </button>
      </div>

      <div className="interactive-footer">
        <p className="interactive-footnote">
          练习时先听一小节预备拍，把“1 2 3 4”数稳，再把节奏型叠上去。切分音和附点节奏最容易抢拍或拖拍，先把速度调慢再逐渐加速。
        </p>
      </div>
    </div>
  )
}
