import { audioEngine } from './engine'
import type { Timbre } from './engine'
import { layoutEvents, timeSignature } from '../music/rhythm'
import type { Accent, NoteValueId, TimeSignatureId } from '../music/rhythm'

/** 一段节奏素材的完整描述：速度、拍号、各小节的事件与播放选项 */
export interface RhythmPatternSpec {
  /** 速度：每分钟多少个四分音符 */
  bpm: number
  meter: TimeSignatureId
  /** 要播放的各小节；每个元素是一小节内的事件序列，空数组表示这一小节只响节拍点击声 */
  bars: NoteValueId[][]
  /** 正片开始前先响几小节预备拍（只响节拍点击声），默认 0 */
  countInBars?: number
  /** 是否播放节拍器点击声，默认 true */
  clicks?: boolean
  /** 正片重复几遍（整组 bars 循环），默认 1 */
  loops?: number
  /** 正片音符的音高（MIDI），默认 72（C5） */
  noteMidi?: number
  /** 正片音符音色，默认 piano */
  timbre?: Timbre
}

export interface RhythmPulseInfo {
  /** countin = 预备拍；play = 正片 */
  phase: 'countin' | 'play'
  /** 从 0 开始的小节编号（预备拍与正片分别计数） */
  bar: number
  /** 这一小节里的第几下（0 开始） */
  pulse: number
  accent: Accent
}

export interface RhythmPlayCallbacks {
  onPulse?: (info: RhythmPulseInfo) => void
  onEnd?: () => void
}

export interface RhythmPlayOptions extends RhythmPatternSpec {
  callbacks?: RhythmPlayCallbacks
  /** 相对当前时间延迟多少秒开始，默认 0 */
  when?: number
}

const LEAD_SECONDS = 0.08
const LOOKAHEAD_SECONDS = 0.2
const SCHEDULER_INTERVAL_MS = 25

function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 80
  return Math.min(240, Math.max(30, bpm))
}

/** 计算一段节奏素材总共要播多久（秒），用于“听一听”的多组顺序排程 */
export function rhythmDuration(spec: RhythmPatternSpec): number {
  const meter = timeSignature(spec.meter)
  const bpm = clampBpm(spec.bpm)
  const barSec = (meter.beatsPerBar * 60) / bpm
  const countIn = Math.max(0, Math.floor(spec.countInBars ?? 0))
  const playBars = Math.max(1, spec.bars.length)
  const loops = Math.max(1, Math.floor(spec.loops ?? 1))
  return (countIn + playBars * loops) * barSec
}

/**
 * 播放一段节奏素材。声音用 Web Audio 时钟提前排程（lookahead），
 * 界面高亮用定时器跟随；返回取消函数，立即停止排程并淡出当前正在响的音。
 */
export function playRhythm(options: RhythmPlayOptions): () => void {
  const meter = timeSignature(options.meter)
  const bpm = clampBpm(options.bpm)
  const secPerBeat = 60 / bpm
  const barSec = meter.beatsPerBar * secPerBeat
  const pulseSec = meter.pulseBeats * secPerBeat
  const countInBars = Math.max(0, Math.floor(options.countInBars ?? 0))
  const loops = Math.max(1, Math.floor(options.loops ?? 1))
  const bars = options.bars.length > 0 ? options.bars : [[]]
  const clicks = options.clicks ?? true
  const noteMidi = options.noteMidi ?? 72
  const timbre = options.timbre ?? 'piano'
  const when = Math.max(0, options.when ?? 0)
  const callbacks = options.callbacks

  audioEngine.resume()
  const baseTime = audioEngine.currentTime() + when + LEAD_SECONDS

  interface AudioTask {
    at: number
    run: (offset: number) => void
  }

  const audioTasks: AudioTask[] = []
  const pulseTimers: Array<{ at: number; info: RhythmPulseInfo }> = []

  const pushBarPulses = (barStart: number, phase: 'countin' | 'play', barIndex: number) => {
    for (let pulse = 0; pulse < meter.pulsesPerBar; pulse += 1) {
      const at = barStart + pulse * pulseSec
      const accent = meter.accents[pulse]
      if (clicks) {
        audioTasks.push({ at, run: (offset) => audioEngine.playClick({ when: offset, accent }) })
      }
      pulseTimers.push({ at, info: { phase, bar: barIndex, pulse, accent } })
    }
  }

  // 预备拍：只响点击声
  for (let b = 0; b < countInBars; b += 1) {
    pushBarPulses(baseTime + b * barSec, 'countin', b)
  }

  // 正片：点击声 + 音符
  const playStart = baseTime + countInBars * barSec
  for (let loop = 0; loop < loops; loop += 1) {
    bars.forEach((events, barIndex) => {
      const absoluteBar = loop * bars.length + barIndex
      const barStart = playStart + absoluteBar * barSec
      pushBarPulses(barStart, 'play', absoluteBar)
      for (const item of layoutEvents(events)) {
        if (item.def.rest) continue
        const at = barStart + item.startBeat * secPerBeat
        const durationSec = item.def.beats * secPerBeat
        audioTasks.push({
          at,
          run: (offset) =>
            audioEngine.playNote(noteMidi, {
              when: offset,
              duration: Math.max(0.12, durationSec * 0.9),
              velocity: 0.74,
              timbre,
            }),
        })
      }
    })
  }

  const endAt = playStart + loops * bars.length * barSec
  audioTasks.sort((a, b) => a.at - b.at)
  pulseTimers.sort((a, b) => a.at - b.at)

  let stopped = false
  let taskCursor = 0
  let intervalId = 0
  const timers: number[] = []

  const flush = () => {
    if (stopped) return
    const now = audioEngine.currentTime()
    while (taskCursor < audioTasks.length && audioTasks[taskCursor].at <= now + LOOKAHEAD_SECONDS) {
      const task = audioTasks[taskCursor]
      task.run(Math.max(0, task.at - now))
      taskCursor += 1
    }
    if (taskCursor >= audioTasks.length && intervalId) {
      window.clearInterval(intervalId)
      intervalId = 0
    }
  }

  flush()
  if (taskCursor < audioTasks.length) {
    intervalId = window.setInterval(flush, SCHEDULER_INTERVAL_MS)
  }

  pulseTimers.forEach(({ at, info }) => {
    const delay = Math.max(0, (at - audioEngine.currentTime()) * 1000)
    timers.push(
      window.setTimeout(() => {
        if (!stopped) callbacks?.onPulse?.(info)
      }, delay),
    )
  })

  const endTimer = window.setTimeout(
    () => {
      if (stopped) return
      stopped = true
      if (intervalId) window.clearInterval(intervalId)
      intervalId = 0
      callbacks?.onEnd?.()
    },
    Math.max(0, (endAt - audioEngine.currentTime()) * 1000) + 20,
  )

  return () => {
    if (stopped) return
    stopped = true
    if (intervalId) window.clearInterval(intervalId)
    intervalId = 0
    timers.forEach((id) => window.clearTimeout(id))
    window.clearTimeout(endTimer)
    audioEngine.stopAll()
  }
}
