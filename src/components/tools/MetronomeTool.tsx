import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { audioEngine } from '../../audio/engine'
import { METRONOME_ALIGN_HOLD_MS, MetronomePlayer } from '../../audio/metronome'
import type { MetronomeBeatInfo, MetronomePlaybackConfig } from '../../audio/metronome'
import {
  BEAT_RHYTHMS,
  BEAT_TYPE_META,
  DEFAULT_METRONOME_SETTINGS,
  METRONOME_BPM_MAX,
  METRONOME_BPM_MIN,
  TapTempoTracker,
  clampBpm,
  formatTimerRemaining,
  getBeatRhythm,
  meterLabel,
  nextBeatType,
  normalizeMetronomeSettings,
  resolveBeatPattern,
  tempoMarking,
} from '../../music/metronome'
import type {
  BeatRhythmId,
  BeatType,
  MetronomeSettings,
  MetronomeTimbre,
} from '../../music/metronome'
import { useToolSetting } from '../../progress/useToolSetting'
import { Icon } from '../Icon'
import { MetronomeDial } from './MetronomeDial'
import { MetronomeGlyph } from './MetronomeGlyph'
import { MetronomeTuner } from './MetronomeTuner'
import { MeterPane, PresetsPane, TimbrePane, TimerPane } from './MetronomePanes'
import type { MetronomePatch, TimbreRole } from './MetronomePanes'

type PanelId = 'meter' | 'timbre' | 'tuner' | 'timer' | 'presets'

const PANELS: Array<{ id: PanelId; label: string }> = [
  { id: 'meter', label: '拍号' },
  { id: 'timbre', label: '音色' },
  { id: 'tuner', label: '调音器' },
  { id: 'timer', label: '定时' },
  { id: 'presets', label: '预设' },
]

interface WakeLockSentinelLike {
  release(): Promise<void> | void
}

function releaseWakeLock(sentinel: WakeLockSentinelLike | null): void {
  if (!sentinel) return
  try {
    void Promise.resolve(sentinel.release()).catch(() => undefined)
  } catch {
    /* 忽略 */
  }
}

/** 播放时尽量让屏幕保持常亮（浏览器支持 Screen Wake Lock 时生效） */
function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || typeof document === 'undefined') return
    const nav = navigator as Navigator & {
      wakeLock?: { request?: (type: 'screen') => Promise<WakeLockSentinelLike> }
    }
    if (typeof nav.wakeLock?.request !== 'function') return
    let cancelled = false
    let sentinel: WakeLockSentinelLike | null = null

    const request = () => {
      if (cancelled || document.visibilityState === 'hidden') return
      try {
        nav.wakeLock
          ?.request?.('screen')
          .then((next) => {
            if (cancelled) {
              releaseWakeLock(next)
              return
            }
            sentinel = next
          })
          .catch(() => undefined)
      } catch {
        /* 忽略不支持或权限受限 */
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (!sentinel) request()
      } else {
        releaseWakeLock(sentinel)
        sentinel = null
      }
    }

    request()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      releaseWakeLock(sentinel)
    }
  }, [active])
}

interface BeatCellProps {
  index: number
  beatType: BeatType
  rhythm: BeatRhythmId
  subdivision: MetronomeSettings['subdivision']
  active: boolean
  onCycle: () => void
  onOpenPicker: () => void
}

function BeatCell({ index, beatType, rhythm, subdivision, active, onCycle, onOpenPicker }: BeatCellProps) {
  const meta = BEAT_TYPE_META[beatType]
  const nextMeta = BEAT_TYPE_META[nextBeatType(beatType)]
  const rhythmDef = getBeatRhythm(rhythm)
  const pattern = resolveBeatPattern(rhythm, subdivision)
  const holdTimer = useRef<number | null>(null)
  const suppressClick = useRef(false)

  const clearHold = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }

  useEffect(() => clearHold, [])

  const beginHold = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button != null && event.button !== 0) return
    suppressClick.current = false
    clearHold()
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null
      suppressClick.current = true
      onOpenPicker()
    }, 520)
  }

  return (
    <div
      className={`metro-beat ${active ? 'is-active' : ''} ${beatType === 'rest' ? 'is-rest' : ''}`}
      style={{ '--beat-color': meta.color, '--beat-soft': meta.soft } as CSSProperties}
      data-type={beatType}
      data-active={active ? 'true' : 'false'}
      data-testid={`metro-beat-${index}`}
    >
      <button
        type="button"
        className="metro-beat-main"
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false
            return
          }
          onCycle()
        }}
        onPointerDown={beginHold}
        onPointerUp={clearHold}
        onPointerLeave={clearHold}
        onPointerCancel={clearHold}
        onContextMenu={(event) => event.preventDefault()}
        aria-label={`第 ${index + 1} 拍：${meta.label}。点击改为${nextMeta.label}，长按选择节奏型`}
        data-testid={`metro-beat-main-${index}`}
      >
        <span className="metro-beat-num">{index + 1}</span>
        <span className="metro-beat-tag">{meta.label}</span>
      </button>
      <button
        type="button"
        className="metro-beat-rhythm"
        onClick={onOpenPicker}
        aria-label={`第 ${index + 1} 拍节奏型：${rhythmDef.label}，点击修改`}
        data-testid={`metro-beat-rhythm-${index}`}
      >
        <MetronomeGlyph pattern={pattern} width={34} />
      </button>
    </div>
  )
}

/**
 * 工具 06：节拍器（移植自 metronome_app，界面按拾音风格重做，音频改用 Web Audio 合成）。
 * - BPM 圆盘（拖动 / ± / 长按连续调整 / 方向键）、Tap Tempo 与跟歌对齐；
 * - 拍号、每拍强弱（点击循环）、每拍节奏型（长按或点音符格子选择）、全局细分；
 * - 8 种合成音色（四种点击 + 底鼓 / 军鼓 / 踩镲 / 叮叮镲），重拍 / 次强 / 常规三档分别选择；重拍振动降级、定时停止、保存 / 载入方案；
 * - 调音器（麦克风 + YIN 基频检测）。
 * 设置与预设保存在 progress.toolSettings.metronome，随进度备份一起导出。
 */
export function MetronomeTool() {
  const [storedSettings, updateStored] = useToolSetting<MetronomeSettings>(
    'metronome',
    DEFAULT_METRONOME_SETTINGS,
  )
  const settings = useMemo(() => normalizeMetronomeSettings(storedSettings), [storedSettings])
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const updateSettings: MetronomePatch = updateStored

  const playbackConfig = useMemo<MetronomePlaybackConfig>(
    () => ({
      bpm: settings.bpm,
      beats: settings.beats,
      beatTypes: settings.beatTypes,
      beatRhythms: settings.beatRhythms,
      subdivision: settings.subdivision,
      accentSound: settings.accentSound,
      secondarySound: settings.secondarySound,
      regularSound: settings.regularSound,
    }),
    [settings],
  )
  const playbackConfigRef = useRef(playbackConfig)
  playbackConfigRef.current = playbackConfig

  const [panel, setPanel] = useState<PanelId>('meter')
  const [pickerBeat, setPickerBeat] = useState<number | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentBeat, setCurrentBeat] = useState(-1)
  const [pulseKey, setPulseKey] = useState(0)
  const [remainingSec, setRemainingSec] = useState<number | null>(null)
  const [notice, setNotice] = useState('')

  const playerRef = useRef<MetronomePlayer | null>(null)
  if (!playerRef.current) playerRef.current = new MetronomePlayer()
  const timerEndRef = useRef<number | null>(null)

  const tapTrackerRef = useRef<TapTempoTracker | null>(null)
  if (!tapTrackerRef.current) tapTrackerRef.current = new TapTempoTracker()
  const alignTrackerRef = useRef<TapTempoTracker | null>(null)
  if (!alignTrackerRef.current) alignTrackerRef.current = new TapTempoTracker()

  const [tapPulseKey, setTapPulseKey] = useState(0)
  const [alignMode, setAlignMode] = useState(false)
  const alignModeRef = useRef(alignMode)
  alignModeRef.current = alignMode
  const [lastAlignTapPerf, setLastAlignTapPerf] = useState<number | null>(null)
  const lastAlignTapPerfRef = useRef<number | null>(null)
  const [alignReady, setAlignReady] = useState(false)

  const tempo = tempoMarking(settings.bpm)
  const tempoLabel = `${tempo.italian} · ${tempo.zh}`

  const handleBeat = useCallback((info: MetronomeBeatInfo) => {
    setCurrentBeat(info.beatIndex)
    setPulseKey((key) => key + 1)
    const cfg = settingsRef.current
    if (!info.silent && info.beatType === 'accent' && cfg.accentVibrate) {
      const nav = typeof navigator !== 'undefined'
        ? (navigator as Navigator & { vibrate?: (pattern: number | number[]) => boolean })
        : null
      try {
        nav?.vibrate?.(24)
      } catch {
        /* 不支持振动的环境忽略 */
      }
    }
  }, [])

  const stopPlayback = useCallback(() => {
    playerRef.current?.stop()
    timerEndRef.current = null
    setIsPlaying(false)
    setCurrentBeat(-1)
    setRemainingSec(null)
  }, [])

  // 组件卸载时停止播放，离开工具页不会留下“幽灵节拍”
  useEffect(() => {
    return () => {
      playerRef.current?.stop()
    }
  }, [])

  // 播放中实时把设置同步给调度器（速度、拍号、强弱、节奏型、音色）
  useEffect(() => {
    if (isPlaying) playerRef.current?.update(playbackConfig)
  }, [isPlaying, playbackConfig])

  // Web 端切到后台时定时器会被节流，直接暂停更稳妥；后续客户端可换原生前台服务
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && playerRef.current?.isRunning) {
        stopPlayback()
        setNotice('页面切到了后台，节拍器已暂停。')
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [stopPlayback])

  useWakeLock(isPlaying)

  // 定时：开始播放或修改定时设置时，按当前分钟数重新计时
  useEffect(() => {
    if (!isPlaying) return
    if (!settings.timerEnabled) {
      timerEndRef.current = null
      setRemainingSec(null)
      return
    }
    const total = settings.timerMinutes * 60
    timerEndRef.current = performance.now() + total * 1000
    setRemainingSec(total)
  }, [isPlaying, settings.timerEnabled, settings.timerMinutes])

  const timerRunning = isPlaying && remainingSec !== null
  useEffect(() => {
    if (!timerRunning) return
    const id = window.setInterval(() => {
      const endAt = timerEndRef.current
      if (endAt === null) return
      const left = (endAt - performance.now()) / 1000
      if (left <= 0) {
        timerEndRef.current = null
        playerRef.current?.stop()
        setIsPlaying(false)
        setCurrentBeat(-1)
        setRemainingSec(null)
        setNotice('定时结束，已自动停止。')
        return
      }
      setRemainingSec(Math.ceil(left))
    }, 200)
    return () => window.clearInterval(id)
  }, [timerRunning])

  // 跟歌对齐的“已对齐”状态 2 秒内有效
  useEffect(() => {
    if (!alignReady) return
    const id = window.setTimeout(() => setAlignReady(false), METRONOME_ALIGN_HOLD_MS)
    return () => window.clearTimeout(id)
  }, [alignReady, lastAlignTapPerf])

  // 拍数变少时，把高亮从已经不存在的拍子上移开
  useEffect(() => {
    if (currentBeat >= settings.beats) setCurrentBeat(-1)
  }, [settings.beats, currentBeat])

  // 节奏型选择抽屉支持 Esc 关闭
  useEffect(() => {
    if (pickerBeat === null) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPickerBeat(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pickerBeat])

  const applyBpm = (value: number, resetTap = true) => {
    const next = clampBpm(value)
    if (resetTap) {
      tapTrackerRef.current?.reset()
      alignTrackerRef.current?.reset()
    }
    if (next !== settingsRef.current.bpm) updateStored({ bpm: next })
  }

  const handleTapTempo = () => {
    audioEngine.resume()
    setTapPulseKey((key) => key + 1)
    const update = tapTrackerRef.current?.registerTap(performance.now())
    if (update?.bpm != null) applyBpm(update.bpm, false)
  }

  const handleAlignTap = () => {
    audioEngine.resume()
    const now = performance.now()
    lastAlignTapPerfRef.current = now
    setLastAlignTapPerf(now)
    setAlignReady(true)
    setTapPulseKey((key) => key + 1)
    const update = alignTrackerRef.current?.registerTap(now)
    if (update?.bpm != null) applyBpm(update.bpm, false)
  }

  const toggleAlignMode = () => {
    const next = !alignModeRef.current
    alignModeRef.current = next
    setAlignMode(next)
    lastAlignTapPerfRef.current = null
    setLastAlignTapPerf(null)
    setAlignReady(false)
    alignTrackerRef.current?.reset()
    tapTrackerRef.current?.reset()
  }

  const startPlayback = () => {
    const cfg = settingsRef.current
    const nowPerf = performance.now()
    let anchorAgeMs: number | null = null
    if (alignModeRef.current && lastAlignTapPerfRef.current !== null) {
      // 点拍时间戳在 performance.now() 域；把真实经过时间交给调度器，用音频时钟 now - age 映射到同一拍点
      const age = nowPerf - lastAlignTapPerfRef.current
      if (age >= 0 && age <= METRONOME_ALIGN_HOLD_MS) anchorAgeMs = age
    }
    audioEngine.resume()
    setNotice('')
    timerEndRef.current = cfg.timerEnabled ? nowPerf + cfg.timerMinutes * 60000 : null
    setRemainingSec(cfg.timerEnabled ? cfg.timerMinutes * 60 : null)
    playerRef.current?.start(playbackConfigRef.current, { onBeat: handleBeat, anchorAgeMs })
    setIsPlaying(true)
    setCurrentBeat(-1)
  }

  const togglePlayback = () => {
    if (isPlaying) stopPlayback()
    else startPlayback()
  }

  const cycleBeatType = (index: number) => {
    const current = settings.beatTypes[index] ?? 'light'
    const nextTypes = settings.beatTypes.slice()
    nextTypes[index] = nextBeatType(current)
    updateStored({ beatTypes: nextTypes })
  }

  const chooseRhythm = (id: BeatRhythmId) => {
    if (pickerBeat === null) return
    const index = pickerBeat
    if (index < settings.beatRhythms.length) {
      const nextRhythms = settings.beatRhythms.slice()
      nextRhythms[index] = id
      updateStored({ beatRhythms: nextRhythms })
    }
    setPickerBeat(null)
  }

  const handlePreview = (timbre: MetronomeTimbre, role: TimbreRole) => {
    audioEngine.resume()
    const gain = role === 'accent' ? 1 : role === 'secondary' ? 0.82 : 0.64
    audioEngine.playMetronomeClick({ timbre, gain })
  }

  const pickerBeatType = pickerBeat !== null ? (settings.beatTypes[pickerBeat] ?? 'light') : 'light'

  return (
    <div className="metro-shell" data-testid="metronome-tool">
      <div className="metro-grid">
        <section className="metro-stage" aria-label="节拍器播放区">
          <div className="metro-stage-bar">
            <span className="metro-meter-badge" data-testid="metro-stage-meter">
              {meterLabel(settings.beats, settings.noteValue)}
            </span>
            <span className="metro-stage-state" role="status" aria-live="polite" data-testid="metro-stage-status">
              {isPlaying ? '正在播放' : '已停止'} · {settings.bpm} BPM
            </span>
            {isPlaying && remainingSec !== null && (
              <span className="metro-timer-remaining" data-testid="metro-timer-remaining">
                定时剩余 <strong>{formatTimerRemaining(remainingSec)}</strong>
              </span>
            )}
          </div>

          <div className="metro-beats-wrap">
            <div
              className="metro-beats"
              style={{ '--metro-beats': settings.beats } as CSSProperties}
              role="group"
              aria-label="每拍强弱与节奏型"
            >
              {settings.beatTypes.map((beatType, index) => (
                <BeatCell
                  key={index}
                  index={index}
                  beatType={beatType}
                  rhythm={settings.beatRhythms[index] ?? 'quarter'}
                  subdivision={settings.subdivision}
                  active={isPlaying && currentBeat === index}
                  onCycle={() => cycleBeatType(index)}
                  onOpenPicker={() => setPickerBeat(index)}
                />
              ))}
            </div>
          </div>

          <MetronomeDial
            bpm={settings.bpm}
            min={METRONOME_BPM_MIN}
            max={METRONOME_BPM_MAX}
            tempoLabel={tempoLabel}
            playing={isPlaying}
            pulseKey={pulseKey}
            alignMode={alignMode}
            alignReady={alignReady}
            tapPulseKey={tapPulseKey}
            onBpmChange={(value) => applyBpm(value, true)}
            onTap={alignMode ? handleAlignTap : handleTapTempo}
            onToggleAlign={toggleAlignMode}
          />

          <div className="metro-align-bar">
            <button
              type="button"
              role="switch"
              aria-checked={alignMode}
              className={`metro-align-toggle ${alignMode ? 'is-on' : ''}`}
              onClick={toggleAlignMode}
              data-testid="metro-align-toggle"
            >
              <span className="metro-align-dot" aria-hidden="true" />
              跟歌对齐
            </button>
            {alignMode && (
              <p className="metro-align-status" role="status" data-testid="metro-align-status">
                {alignReady ? `已对齐 · ${settings.bpm} BPM` : '跟着歌曲点拍，再按开始'}
              </p>
            )}
          </div>

          <div className="metro-transport">
            <button
              type="button"
              className={`metro-play-btn ${isPlaying ? 'is-playing' : ''}`}
              onClick={togglePlayback}
              aria-pressed={isPlaying}
              data-testid="metro-play"
            >
              <Icon name={isPlaying ? 'stop' : 'play'} size={22} />
              <span>{isPlaying ? '停止' : '开始'}</span>
            </button>
          </div>

          {notice && (
            <p className="metro-notice" role="status" aria-live="polite" data-testid="metro-notice">
              {notice}
            </p>
          )}
        </section>

        <aside className="metro-deck" aria-label="节拍器控制面板">
          <div className="metro-tabs" role="tablist" aria-label="节拍器设置">
            {PANELS.map((item) => {
              const selected = panel === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  id={`metro-tab-${item.id}`}
                  aria-selected={selected}
                  aria-controls={`metro-pane-${item.id}`}
                  tabIndex={selected ? 0 : -1}
                  className={`metro-tab ${selected ? 'is-active' : ''}`}
                  onClick={() => setPanel(item.id)}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
                    event.preventDefault()
                    const currentIndex = PANELS.findIndex((p) => p.id === panel)
                    const delta = event.key === 'ArrowRight' ? 1 : -1
                    const nextIndex = (currentIndex + delta + PANELS.length) % PANELS.length
                    const nextId = PANELS[nextIndex].id
                    setPanel(nextId)
                    const nextButton = document.getElementById(`metro-tab-${nextId}`)
                    nextButton?.focus()
                  }}
                  data-testid={`metro-tab-${item.id}`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          <div
            className="metro-pane"
            role="tabpanel"
            id={`metro-pane-${panel}`}
            aria-labelledby={`metro-tab-${panel}`}
            data-testid={`metro-pane-${panel}`}
          >
            {panel === 'meter' && <MeterPane settings={settings} onChange={updateSettings} />}
            {panel === 'timbre' && <TimbrePane settings={settings} onChange={updateSettings} onPreview={handlePreview} />}
            {panel === 'tuner' && <MetronomeTuner />}
            {panel === 'timer' && <TimerPane settings={settings} onChange={updateSettings} />}
            {panel === 'presets' && <PresetsPane settings={settings} onChange={updateSettings} />}
          </div>
        </aside>
      </div>

      {pickerBeat !== null && (
        <div
          className="metro-sheet-backdrop"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setPickerBeat(null)
          }}
        >
          <div
            className="metro-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="metro-sheet-title"
            data-testid="metro-rhythm-sheet"
          >
            <div className="metro-sheet-head">
              <div>
                <span className="eyebrow">
                  第 {pickerBeat + 1} 拍 · {BEAT_TYPE_META[pickerBeatType].label}
                </span>
                <h3 id="metro-sheet-title">选择这一拍的节奏型</h3>
              </div>
              <button
                type="button"
                className="metro-sheet-close"
                onClick={() => setPickerBeat(null)}
                aria-label="关闭节奏型选择"
                data-testid="metro-rhythm-close"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="metro-rhythm-grid" role="group" aria-label="单拍节奏型">
              {BEAT_RHYTHMS.map((item) => {
                const selected = (settings.beatRhythms[pickerBeat] ?? 'quarter') === item.id
                const pattern = resolveBeatPattern(item.id, settings.subdivision)
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`metro-rhythm-option ${selected ? 'is-active' : ''}`}
                    aria-pressed={selected}
                    title={item.description}
                    onClick={() => chooseRhythm(item.id)}
                    data-testid={`metro-rhythm-option-${item.id}`}
                  >
                    <MetronomeGlyph pattern={pattern} width={50} />
                    <strong>{item.label}</strong>
                    {item.id === 'quarter' && <span className="metro-rhythm-tag">按全局细分</span>}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
