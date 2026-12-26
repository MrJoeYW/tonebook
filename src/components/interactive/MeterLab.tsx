import { useCallback, useEffect, useRef, useState } from 'react'
import { audioEngine } from '../../audio/engine'
import { playRhythm } from '../../audio/rhythm'
import { usePersistentState } from '../../lib/hooks'
import {
  TIME_SIGNATURE_IDS,
  accentLabel,
  isTimeSignatureId,
  timeSignature,
} from '../../music/rhythm'
import type { TimeSignatureId } from '../../music/rhythm'
import { Icon } from '../Icon'

const BPM_MIN = 50
const BPM_MAX = 160

interface MeterState {
  meter: TimeSignatureId
  bpm: number
}

const DEFAULT_STATE: MeterState = { meter: '4/4', bpm: 84 }

function sanitize(raw: unknown): MeterState {
  const value = (raw ?? {}) as Partial<MeterState>
  const meter = isTimeSignatureId(value.meter) ? value.meter : DEFAULT_STATE.meter
  const bpm =
    typeof value.bpm === 'number' && Number.isFinite(value.bpm)
      ? Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value.bpm)))
      : DEFAULT_STATE.bpm
  return { meter, bpm }
}

const ACCENT_CLASS: Record<'strong' | 'medium' | 'weak', string> = {
  strong: 'is-strong',
  medium: 'is-medium',
  weak: 'is-weak',
}

/**
 * 第 4 课（节奏篇第 2 课）交互：拍号实验室。
 * 切换 2/4、3/4、4/4、6/8，看每一拍的位置与强弱规律，再听两小节带重音的点击声。
 */
export function MeterLab() {
  const [raw, setRaw] = usePersistentState<MeterState>('lesson-10-meter-lab', DEFAULT_STATE)
  const { meter, bpm } = sanitize(raw)
  const def = timeSignature(meter)

  const [playing, setPlaying] = useState(false)
  const [activePulse, setActivePulse] = useState<number | null>(null)
  const cancelRef = useRef<(() => void) | null>(null)

  const stopPlayback = useCallback(() => {
    cancelRef.current?.()
    cancelRef.current = null
    setPlaying(false)
    setActivePulse(null)
  }, [])

  useEffect(
    () => () => {
      cancelRef.current?.()
      cancelRef.current = null
      audioEngine.stopAll()
    },
    [],
  )

  const chooseMeter = (next: TimeSignatureId) => {
    if (next === meter) return
    stopPlayback()
    setRaw({ ...sanitize(raw), meter: next })
  }

  const changeBpm = (next: number) => {
    stopPlayback()
    setRaw({ meter, bpm: next })
  }

  const togglePlay = () => {
    if (playing) {
      stopPlayback()
      return
    }
    setPlaying(true)
    setActivePulse(null)
    cancelRef.current = playRhythm({
      bpm,
      meter,
      bars: [[], []],
      clicks: true,
      loops: 1,
      callbacks: {
        onPulse: ({ phase, pulse }) => {
          if (phase === 'play') setActivePulse(pulse)
        },
        onEnd: () => {
          cancelRef.current = null
          setPlaying(false)
          setActivePulse(null)
        },
      },
    })
  }

  let pulseOffset = 0
  const groups = def.groups.map((size, groupIndex) => {
    const pulses = Array.from({ length: size }, (_, i) => {
      const index = pulseOffset + i
      return { index, accent: def.accents[index] }
    })
    pulseOffset += size
    return { groupIndex, pulses }
  })

  const multiGroup = def.groups.length > 1

  return (
    <div className="interactive interactive-meter" data-testid="meter-lab">
      <div className="meter-choices" role="group" aria-label="选择拍号">
        {TIME_SIGNATURE_IDS.map((id) => {
          const m = timeSignature(id)
          return (
            <button
              key={id}
              type="button"
              className={`meter-choice ${id === meter ? 'is-active' : ''}`}
              aria-pressed={id === meter}
              aria-label={`${id} 拍`}
              onClick={() => chooseMeter(id)}
              data-testid={`meter-choice-${id}`}
            >
              <span className="meter-choice-top">{m.numerator}</span>
              <span className="meter-choice-line" aria-hidden="true" />
              <span className="meter-choice-bottom">{m.denominator}</span>
            </button>
          )
        })}
      </div>

      <div className="meter-summary">
        <div className="meter-summary-main">
          <span className="eyebrow">当前拍号</span>
          <div className="meter-summary-title">
            <span className="meter-frac" aria-hidden="true">
              <strong>{def.numerator}</strong>
              <i />
              <strong>{def.denominator}</strong>
            </span>
            <h3 data-testid="meter-name">{def.name}</h3>
          </div>
          <p>{def.summary}</p>
        </div>
        <div className="meter-accent-readout" data-testid="meter-accent-text">
          <span className="control-label">强弱规律</span>
          <strong>{def.accentText}</strong>
          {multiGroup && (
            <small>
              {def.groups.length} 大拍 · 每大拍 {def.groups[0]} 个八分音符
            </small>
          )}
        </div>
      </div>

      <div className={`meter-groups ${multiGroup ? 'is-multi' : ''}`} data-testid="meter-pulses" aria-label={`${def.id} 拍的每一拍与强弱`}>
        {groups.map((group) => (
          <div key={group.groupIndex} className={`meter-group ${multiGroup ? 'is-multi' : ''}`}>
            <div className="meter-group-pulses">
              {group.pulses.map(({ index, accent }) => (
                <div
                  key={index}
                  className={`meter-pulse ${ACCENT_CLASS[accent]} ${activePulse === index ? 'is-active' : ''}`}
                  data-testid={`meter-pulse-${index}`}
                  data-accent={accent}
                >
                  <span className="meter-pulse-num">{index + 1}</span>
                  <span className="meter-pulse-accent">{accentLabel(accent)}</span>
                </div>
              ))}
            </div>
            {multiGroup && <span className="meter-group-label">第 {group.groupIndex + 1} 大拍</span>}
          </div>
        ))}
      </div>

      <div className="rhythm-toolbar">
        <div className="control-group rhythm-tempo">
          <label className="control-label" htmlFor="meter-bpm">
            速度：{bpm} BPM
          </label>
          <input
            id="meter-bpm"
            className="rhythm-range"
            type="range"
            min={BPM_MIN}
            max={BPM_MAX}
            step={1}
            value={bpm}
            onChange={(event) => changeBpm(Number(event.target.value))}
            data-testid="meter-bpm"
          />
        </div>
        <div className="rhythm-play-row">
          <button
            type="button"
            className={`btn ${playing ? 'btn-outline' : 'btn-primary'}`}
            onClick={togglePlay}
            aria-pressed={playing}
            data-testid="meter-play"
          >
            <Icon name={playing ? 'stop' : 'play'} size={16} />
            {playing ? '停止播放' : '听两小节'}
          </button>
        </div>
      </div>

      <div className="feedback-row" aria-live="polite">
        <div className="feedback feedback-hint">
          {multiGroup
            ? '6/8 拍每小节有 6 个八分音符。数“1 2 3 | 4 5 6”，第 1 下最强，第 4 下次强——感觉像两大拍。'
            : `${def.id} 拍每小节 ${def.pulsesPerBar} 拍，第一拍最强（强），其余是“${def.accentText
                .split(' · ')
                .slice(1)
                .join('、')}”。点“听两小节”，跟着上面的数字数拍子。`}
        </div>
      </div>

      <div className="interactive-footer">
        <p className="interactive-footnote">
          拍号上面的数字表示每小节有几拍，下面的数字表示以几分音符为一拍：4 表示四分音符，8 表示八分音符。2/4、3/4、4/4 以四分音符为一拍，6/8 通常分成两大拍，每大拍 3 个八分音符。
        </p>
      </div>
    </div>
  )
}
