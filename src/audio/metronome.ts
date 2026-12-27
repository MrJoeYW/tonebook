import { audioEngine } from './engine'
import type { MetronomeTimbre } from '../music/metronome'
import {
  clampBpm,
  metronomeBeatSeconds,
  resolveBeatPattern,
} from '../music/metronome'
import type { BeatRhythmId, BeatType, SubdivisionId } from '../music/metronome'

/** 节拍器连续播放所需的配置（来自设置数据） */
export interface MetronomePlaybackConfig {
  bpm: number
  beats: number
  beatTypes: BeatType[]
  beatRhythms: BeatRhythmId[]
  subdivision: SubdivisionId
  accentSound: MetronomeTimbre
  secondarySound: MetronomeTimbre
  regularSound: MetronomeTimbre
}

export interface MetronomeBeatInfo {
  /** 当前小节里的第几拍（0 开始） */
  beatIndex: number
  beatType: BeatType
  /** 从开始播放算起经过的小节数（0 开始） */
  cycle: number
  /** 休止拍：整拍静音，但界面仍会跟随到这一拍 */
  silent: boolean
}

export interface MetronomeStartOptions {
  onBeat?: (info: MetronomeBeatInfo) => void
  /**
   * 跟歌对齐：最近一次点按距今经过了多少毫秒（0–2000 内有效，通常由 performance.now() 计算）。
   * 调度器用音频时钟换算 anchor = now - age，相当于把点按时刻映射到 AudioContext 时间轴；
   * 播放开始后的第一拍会落在“以这次点按为网格、向未来推算出的下一拍”上。
   */
  anchorAgeMs?: number | null
}

export interface MetronomeClickSchedule {
  /** 这一下实际发声的绝对时刻（与 now 相同的音频时钟域，秒） */
  at: number
  timbre: MetronomeTimbre
  gain: number
  pitch?: number
}

export interface MetronomePlayerDeps {
  /** 当前时间（秒），默认用 audioEngine.currentTime()（AudioContext 时钟） */
  now: () => number
  scheduleClick: (click: MetronomeClickSchedule) => void
  /** 停止所有已排程的声音 */
  stopAll: () => void
  setInterval?: (handler: () => void, ms: number) => number
  clearInterval?: (id: number) => void
  setTimeout?: (handler: () => void, ms: number) => number
  clearTimeout?: (id: number) => void
}

type ResolvedPlayerDeps = MetronomePlayerDeps &
  Required<Pick<MetronomePlayerDeps, 'setInterval' | 'clearInterval' | 'setTimeout' | 'clearTimeout'>>

export const METRONOME_LEAD_SECONDS = 0.08
export const METRONOME_LOOKAHEAD_SECONDS = 0.2
export const METRONOME_TICK_MS = 25
/** 跟歌对齐的相位锚点有效期：最后一次点按超过 2 秒就回退为立即起拍 */
export const METRONOME_ALIGN_HOLD_MS = 2000

function defaultDeps(): MetronomePlayerDeps {
  return {
    // 拍点网格、调度与起播全部使用 AudioContext 时钟，避免系统单调时钟与音频硬件时钟漂移叠加；
    // 每次 tick 只读取一次 now，同一拍内所有细分槽都在同一个基准上算绝对起播时刻。
    now: () => audioEngine.currentTime(),
    scheduleClick: ({ at, timbre, gain, pitch }) => {
      audioEngine.playMetronomeClick({ at, timbre, gain, pitch })
    },
    stopAll: () => audioEngine.stopAll(),
  }
}

function cloneConfig(config: MetronomePlaybackConfig): MetronomePlaybackConfig {
  return {
    bpm: clampBpm(config.bpm),
    beats: Math.min(16, Math.max(1, Math.round(Number.isFinite(config.beats) ? config.beats : 4))),
    beatTypes: [...config.beatTypes],
    beatRhythms: [...config.beatRhythms],
    subdivision: config.subdivision,
    accentSound: config.accentSound,
    secondarySound: config.secondarySound,
    regularSound: config.regularSound,
  }
}

/**
 * 连续节拍器播放器：整个拍点网格统一在 AudioContext 时钟域里计算，lookahead（25ms 轮询、
 * 提前 0.2s 排程）下发绝对起播时刻；播放中可实时更新速度、拍号、强弱拍、每拍节奏型与音色，
 * 不需要停止重启。
 *
 * 生命周期与界面分离，便于之后在 Android 客户端替换成原生前台服务实现。
 */
export class MetronomePlayer {
  private readonly deps: ResolvedPlayerDeps
  private config: MetronomePlaybackConfig | null = null
  private running = false
  private nextBeatTime = 0
  private beatIndex = 0
  private cycle = 0
  private intervalId: number | null = null
  private visualTimers = new Set<number>()
  private onBeat?: (info: MetronomeBeatInfo) => void

  constructor(deps: Partial<MetronomePlayerDeps> = {}) {
    const base = defaultDeps()
    this.deps = {
      ...base,
      ...deps,
      setInterval: deps.setInterval ?? ((handler, ms) => window.setInterval(handler, ms)),
      clearInterval: deps.clearInterval ?? ((id) => window.clearInterval(id)),
      setTimeout: deps.setTimeout ?? ((handler, ms) => window.setTimeout(handler, ms)),
      clearTimeout: deps.clearTimeout ?? ((id) => window.clearTimeout(id)),
    }
  }

  get isRunning(): boolean {
    return this.running
  }

  start(config: MetronomePlaybackConfig, options: MetronomeStartOptions = {}): void {
    if (this.running) this.stop()
    this.config = cloneConfig(config)
    this.onBeat = options.onBeat
    this.running = true
    this.beatIndex = 0
    this.cycle = 0

    const now = this.deps.now()
    const beatSec = metronomeBeatSeconds(this.config.bpm)
    let first = now + METRONOME_LEAD_SECONDS

    const age = options.anchorAgeMs
    if (typeof age === 'number' && Number.isFinite(age) && age >= 0 && age <= METRONOME_ALIGN_HOLD_MS) {
      const anchor = now - age / 1000
      const minAt = now + METRONOME_LEAD_SECONDS
      const steps = Math.max(0, Math.ceil((minAt - anchor) / beatSec - 1e-9))
      first = anchor + steps * beatSec
      if (first < minAt - 1e-6) first += beatSec
    }

    this.nextBeatTime = first
    this.scheduleDue(now)
    this.intervalId = this.deps.setInterval(() => {
      this.scheduleDue(this.deps.now())
    }, METRONOME_TICK_MS)
  }

  /** 播放中实时更新配置：下一拍起生效（已排程在 0.2s 窗口内的声音不变） */
  update(config: MetronomePlaybackConfig): void {
    const next = cloneConfig(config)
    this.config = next
    if (this.running) {
      const beats = Math.max(1, next.beats)
      if (this.beatIndex >= beats) this.beatIndex = 0
    }
  }

  stop(): void {
    if (!this.running) return
    this.running = false
    if (this.intervalId !== null) {
      this.deps.clearInterval(this.intervalId)
      this.intervalId = null
    }
    this.visualTimers.forEach((id) => this.deps.clearTimeout(id))
    this.visualTimers.clear()
    this.onBeat = undefined
    this.deps.stopAll()
  }

  private scheduleDue(now: number): void {
    if (!this.running || !this.config) return
    let guard = 0
    while (
      this.running &&
      this.config &&
      this.nextBeatTime <= now + METRONOME_LOOKAHEAD_SECONDS &&
      guard < 32
    ) {
      guard += 1
      const at = this.nextBeatTime
      this.scheduleBeat(at, now)
      const beatSec = metronomeBeatSeconds(this.config.bpm)
      this.nextBeatTime = at + beatSec
      const beats = Math.max(1, this.config.beats)
      this.beatIndex = (this.beatIndex + 1) % beats
      if (this.beatIndex === 0) this.cycle += 1
    }
  }

  private scheduleBeat(at: number, now: number): void {
    const config = this.config
    if (!config) return
    const beats = Math.max(1, config.beats)
    const beatIndex = this.beatIndex % beats
    const beatType: BeatType = config.beatTypes[beatIndex] ?? (beatIndex === 0 ? 'accent' : 'light')
    const rhythm: BeatRhythmId = config.beatRhythms[beatIndex] ?? 'quarter'
    const pattern = resolveBeatPattern(rhythm, config.subdivision)
    const beatSec = metronomeBeatSeconds(config.bpm)
    const slotSec = beatSec / pattern.slots
    const silent = beatType === 'rest'

    if (!silent) {
      for (let slot = 0; slot < pattern.slots; slot += 1) {
        if (!pattern.sounding[slot]) continue
        // 同拍所有细分槽一次算好绝对时刻表，交给音频引擎按采样级绝对时间起播
        const slotAt = at + slot * slotSec
        if (slot === 0) {
          const timbre =
            beatType === 'accent'
              ? config.accentSound
              : beatType === 'secondary'
                ? config.secondarySound
                : config.regularSound
          const gain = beatType === 'accent' ? 1 : beatType === 'secondary' ? 0.82 : 0.64
          this.deps.scheduleClick({ at: slotAt, timbre, gain })
        } else {
          // 细分拍：固定使用较轻、较高的电子音色（与原版一致）
          this.deps.scheduleClick({ at: slotAt, timbre: 'electronic', gain: 0.36, pitch: 1.35 })
        }
      }
    }

    if (!this.onBeat) return
    const info: MetronomeBeatInfo = { beatIndex, beatType, cycle: this.cycle, silent }
    const delay = Math.max(0, (at - now) * 1000)
    const id = this.deps.setTimeout(() => {
      this.visualTimers.delete(id)
      if (this.running) this.onBeat?.(info)
    }, delay)
    this.visualTimers.add(id)
  }
}
