import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { audioEngine } from '../../audio/engine'
import { playRhythm } from '../../audio/rhythm'
import { usePersistentState } from '../../lib/hooks'
import {
  barStatus,
  canAppend,
  eventIndexAtBeat,
  formatBeats,
  isNoteValueId,
  layoutEvents,
  noteValue,
  timeSignature,
} from '../../music/rhythm'
import type { NoteValueId } from '../../music/rhythm'
import { Icon } from '../Icon'
import { NoteGlyph, noteTone } from '../NoteGlyph'

const METER = '4/4' as const
const BEATS = timeSignature(METER).beatsPerBar
const BPM_MIN = 50
const BPM_MAX = 180
const MAX_EVENTS = 16

const PALETTE: NoteValueId[] = [
  'whole',
  'half',
  'dottedQuarter',
  'quarter',
  'eighth',
  'sixteenth',
  'quarterRest',
  'eighthRest',
]

interface BuilderState {
  bpm: number
  events: NoteValueId[]
}

const DEFAULT_STATE: BuilderState = {
  bpm: 84,
  events: ['quarter', 'quarter', 'quarter', 'quarter'],
}

const PRESETS: Array<{ id: string; label: string; events: NoteValueId[] }> = [
  { id: 'quarters', label: '四个四分', events: ['quarter', 'quarter', 'quarter', 'quarter'] },
  {
    id: 'eighths',
    label: '八个八分',
    events: ['eighth', 'eighth', 'eighth', 'eighth', 'eighth', 'eighth', 'eighth', 'eighth'],
  },
  {
    id: 'dotted',
    label: '附点：长—短 长—短',
    events: ['dottedQuarter', 'eighth', 'dottedQuarter', 'eighth'],
  },
  { id: 'whole', label: '一个全音符', events: ['whole'] },
]

function sanitize(raw: unknown): BuilderState {
  const value = (raw ?? {}) as Partial<BuilderState>
  const bpm =
    typeof value.bpm === 'number' && Number.isFinite(value.bpm)
      ? Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value.bpm)))
      : DEFAULT_STATE.bpm
  const events: NoteValueId[] = []
  if (Array.isArray(value.events)) {
    let total = 0
    for (const item of value.events) {
      if (!isNoteValueId(item) || events.length >= MAX_EVENTS) continue
      const next = total + noteValue(item).beats
      if (next > BEATS + 1e-6) continue
      events.push(item)
      total = next
    }
  }
  return { bpm, events }
}

/**
 * 第 3 课（节奏篇第 1 课）交互：音符时值搭建台。
 * 调整 BPM，把不同时值的音符 / 休止符放进 4/4 拍的一小节，凑满 4 拍后播放听一听。
 */
export function RhythmBarBuilder() {
  const [raw, setRaw] = usePersistentState<BuilderState>('lesson-9-rhythm-bar-builder', DEFAULT_STATE)
  const { bpm, events } = sanitize(raw)
  const status = barStatus(events, METER)
  const laidOut = layoutEvents(events)

  const [notice, setNotice] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [activeBeat, setActiveBeat] = useState<number | null>(null)
  const cancelRef = useRef<(() => void) | null>(null)

  const stopPlayback = useCallback(() => {
    cancelRef.current?.()
    cancelRef.current = null
    setPlaying(false)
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

  const update = (next: BuilderState) => {
    stopPlayback()
    setRaw(next)
  }

  const addValue = (id: NoteValueId) => {
    const def = noteValue(id)
    if (events.length >= MAX_EVENTS) {
      setNotice('这一小节已经放得很满了，先撤销几个再继续吧。')
      return
    }
    if (!canAppend(events, id, METER)) {
      if (status.remaining <= 1e-6) {
        setNotice(`这一小节已经满了（${BEATS} 拍），放不下${def.zh}了。先撤销一个音符，或者点“清空”重新开始。`)
      } else {
        setNotice(
          `这一小节只剩 ${formatBeats(status.remaining)}，放不下${def.zh}（${formatBeats(def.beats)}）了。先撤销一个，或者换一个更短的时值。`,
        )
      }
      return
    }
    setNotice(null)
    update({ bpm, events: [...events, id] })
  }

  const removeLast = () => {
    if (events.length === 0) return
    setNotice(null)
    update({ bpm, events: events.slice(0, -1) })
  }

  const clearAll = () => {
    setNotice(null)
    update({ bpm, events: [] })
  }

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    setNotice(null)
    update({ bpm, events: [...preset.events] })
  }

  const changeBpm = (nextBpm: number) => {
    stopPlayback()
    setRaw({ bpm: nextBpm, events })
  }

  const togglePlay = () => {
    if (playing) {
      stopPlayback()
      return
    }
    if (events.length === 0) {
      setNotice('先往小节里放至少一个音符或休止符，再播放。')
      return
    }
    setNotice(null)
    setPlaying(true)
    setActiveBeat(null)
    cancelRef.current = playRhythm({
      bpm,
      meter: METER,
      bars: [events],
      clicks: true,
      loops: 1,
      callbacks: {
        onPulse: ({ pulse }) => setActiveBeat(pulse),
        onEnd: () => {
          cancelRef.current = null
          setPlaying(false)
          setActiveBeat(null)
        },
      },
    })
  }

  const activeEvent = activeBeat === null ? -1 : eventIndexAtBeat(events, activeBeat)

  return (
    <div className="interactive interactive-rhythm" data-testid="rhythm-bar-builder">
      <div className="rhythm-toolbar">
        <div className="control-group rhythm-tempo">
          <label className="control-label" htmlFor="rhythm-builder-bpm">
            速度：{bpm} BPM（每分钟 {bpm} 拍）
          </label>
          <input
            id="rhythm-builder-bpm"
            className="rhythm-range"
            type="range"
            min={BPM_MIN}
            max={BPM_MAX}
            step={1}
            value={bpm}
            onChange={(event) => changeBpm(Number(event.target.value))}
            aria-valuetext={`每分钟 ${bpm} 拍`}
            data-testid="rhythm-bpm"
          />
          <span className="rhythm-tempo-hint">每拍约 {(60000 / bpm / 1000).toFixed(2)} 秒</span>
        </div>
        <div className="rhythm-play-row">
          <button
            type="button"
            className={`btn ${playing ? 'btn-outline' : 'btn-primary'}`}
            onClick={togglePlay}
            aria-pressed={playing}
            disabled={events.length === 0 && !playing}
            data-testid="rhythm-play"
          >
            <Icon name={playing ? 'stop' : 'play'} size={16} />
            {playing ? '停止播放' : '播放这一小节'}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={removeLast}
            disabled={events.length === 0}
            data-testid="rhythm-undo"
          >
            撤销
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={clearAll}
            disabled={events.length === 0}
            data-testid="rhythm-clear"
          >
            清空
          </button>
        </div>
      </div>

      <div className="rhythm-bar-panel">
        <div className="rhythm-bar-head">
          <span className="control-label">4/4 拍 · 一小节</span>
          <span className="rhythm-bar-total" data-testid="rhythm-bar-total">
            已放 <strong>{formatBeats(status.total)}</strong> / {status.capacity} 拍
            {status.ok ? (
              <em className="rhythm-bar-ok">刚好填满</em>
            ) : (
              <em>还差 {formatBeats(Math.max(0, status.remaining))}</em>
            )}
          </span>
        </div>
        <div className="rhythm-beat-ruler" aria-hidden="true">
          {Array.from({ length: BEATS }, (_, i) => (
            <span
              key={i}
              className={`rhythm-beat-mark ${activeBeat === i ? 'is-active' : ''} ${i === 0 ? 'is-strong' : ''}`}
            >
              {i + 1}
            </span>
          ))}
        </div>
        <div className="rhythm-bar-blocks" data-testid="rhythm-bar-blocks" aria-label="当前小节里的音符">
          {laidOut.length === 0 ? (
            <p className="rhythm-bar-empty">这一小节还是空的。点击下面的时值积木，把它们放进来，正好凑满 4 拍。</p>
          ) : (
            laidOut.map((item) => {
              const tone = noteTone(item.id)
              const isActive = playing && item.index === activeEvent
              const style = {
                flexGrow: item.def.beats,
                '--block-color': tone.color,
                '--block-soft': tone.soft,
                '--block-on': tone.onColor,
              } as CSSProperties
              return (
                <div
                  key={item.index}
                  className={`rhythm-block ${item.def.rest ? 'is-rest' : ''} ${isActive ? 'is-playing' : ''}`}
                  style={style}
                  data-testid={`rhythm-block-${item.index}`}
                  data-value={item.id}
                >
                  <NoteGlyph value={item.id} size={26} />
                  <span className="rhythm-block-name">{item.def.short}</span>
                  <span className="rhythm-block-beats">{formatBeats(item.def.beats)}</span>
                </div>
              )
            })
          )}
        </div>
      </div>

      <div className="feedback-row" aria-live="polite">
        <div className={`feedback ${notice ? 'feedback-err' : 'feedback-hint'}`} data-testid="rhythm-notice">
          {notice ??
            '在 4/4 拍里，四分音符算 1 拍，一小节正好 4 拍。试试用不同长短的积木把它填满，再点“播放这一小节”听一听。'}
        </div>
      </div>

      <div className="rhythm-palette" role="group" aria-label="选择要加入小节的音符时值">
        {PALETTE.map((id) => {
          const def = noteValue(id)
          const tone = noteTone(id)
          const fits = canAppend(events, id, METER)
          return (
            <button
              key={id}
              type="button"
              className={`rhythm-tile ${fits ? '' : 'is-tight'}`}
              onClick={() => addValue(id)}
              aria-label={`加入${def.zh}（${formatBeats(def.beats)}）`}
              data-testid={`rhythm-add-${id}`}
              style={{ '--tile-color': tone.color, '--tile-soft': tone.soft } as CSSProperties}
            >
              <NoteGlyph value={id} size={24} />
              <span className="rhythm-tile-name">{def.short}</span>
              <span className="rhythm-tile-beats">{formatBeats(def.beats)}</span>
            </button>
          )
        })}
      </div>

      <div className="rhythm-presets">
        <span className="control-label">快速填入</span>
        <div className="chip-row">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="note-choice note-choice-wide"
              onClick={() => applyPreset(preset)}
              data-testid={`rhythm-preset-${preset.id}`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="interactive-footer">
        <p className="interactive-footnote">
          4/4 拍以四分音符为一拍，每小节 4 拍。BPM 表示每分钟有多少拍：数值越大，一拍越短，音乐越快。休止符也要占时间，只是不发声。
        </p>
      </div>
    </div>
  )
}
