import { frequencyOfMidi } from '../music/pitch'
import type { MetronomeTimbre } from '../music/metronome'

export type Timbre = 'piano' | 'guitar'
/** 节拍器点击音的强弱 */
export type ClickAccent = 'strong' | 'medium' | 'weak'

export interface MetronomeClickOptions {
  /** 绝对起播时刻（AudioContext 时钟，秒）；给定时优先于 when，用于节拍器统一时钟域排程 */
  at?: number
  /** 相对于当前时间的延迟（秒）；未提供 at 时使用 */
  when?: number
  /** 合成音色：清脆 / 木质 / 机械 / 电子 */
  timbre?: MetronomeTimbre
  /** 响度倍率，0–1.5；重拍 1、次强约 0.82、弱拍约 0.64、细分拍约 0.36 */
  gain?: number
  /** 音高倍率，细分拍约 1.35 */
  pitch?: number
}

/** 节拍器点击音统一的最长衰减时长（秒）：避免不同音色尾音长短不一影响节拍听感 */
export const METRONOME_CLICK_MAX_DECAY_SECONDS = 0.1

/** 各音色之间的响度平衡系数（实机试听前的静态归一化） */
const METRONOME_TIMBRE_TRIM: Record<MetronomeTimbre, number> = {
  accent: 1,
  wood: 0.95,
  mechanical: 0.9,
  electronic: 0.95,
  kick: 0.82,
  snare: 0.88,
  hihat: 0.9,
  ride: 0.95,
}

export interface NoteOptions {
  /** 相对于当前时间的延迟（秒） */
  when?: number
  /** 持续时间（秒） */
  duration?: number
  /** 0-1 力度 */
  velocity?: number
  timbre?: Timbre
}

export interface ChordOptions extends NoteOptions {
  /** 各音依次错开的秒数，0.012 左右听起来像同时弹下 */
  stagger?: number
}

export interface SequenceOptions {
  when?: number
  noteDuration?: number
  gap?: number
  velocity?: number
  timbre?: Timbre
}

interface VoiceHandle {
  gain: GainNode
  oscs: AudioScheduledSourceNode[]
}

interface Partial {
  type: OscillatorType
  mul: number
  gain: number
  detune: number
}

const PIANO_PARTIALS: Partial[] = [
  { type: 'triangle', mul: 1, gain: 0.55, detune: 0 },
  { type: 'sine', mul: 2, gain: 0.22, detune: 0 },
  { type: 'sine', mul: 3, gain: 0.06, detune: 0 },
  { type: 'sine', mul: 1, gain: 0.3, detune: 4 },
]

const GUITAR_PARTIALS: Partial[] = [
  { type: 'triangle', mul: 1, gain: 0.55, detune: 0 },
  { type: 'sawtooth', mul: 1, gain: 0.14, detune: 5 },
  { type: 'sine', mul: 2, gain: 0.18, detune: 0 },
]

type AudioContextCtor = new () => AudioContext

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

/**
 * 首版音频引擎：纯 Web Audio API 合成，不依赖采样文件。
 * 浏览器不支持或处于测试环境时，所有方法安全地什么也不做。
 */
export class AudioEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private active = new Set<VoiceHandle>()
  private noiseBuffer: AudioBuffer | null = null

  get supported(): boolean {
    return getAudioContextCtor() !== null
  }

  private ensure(): AudioContext | null {
    const Ctor = getAudioContextCtor()
    if (!Ctor) return null
    if (!this.ctx) {
      try {
        this.ctx = new Ctor()
        const master = this.ctx.createGain()
        master.gain.value = 0.82
        const compressor = this.ctx.createDynamicsCompressor()
        compressor.threshold.value = -16
        compressor.knee.value = 14
        compressor.ratio.value = 5
        compressor.attack.value = 0.004
        compressor.release.value = 0.18
        master.connect(compressor)
        compressor.connect(this.ctx.destination)
        this.master = master
      } catch {
        this.ctx = null
        this.master = null
        return null
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined)
    }
    return this.ctx
  }

  /** 在用户手势里调用，解锁音频上下文 */
  resume(): void {
    this.ensure()
  }

  currentTime(): number {
    return this.ctx?.currentTime ?? 0
  }

  playNote(midi: number, opts: NoteOptions = {}): void {
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    const start = ctx.currentTime + Math.max(0, opts.when ?? 0) + 0.005
    this.scheduleVoice(
      ctx,
      this.master,
      midi,
      start,
      opts.duration ?? 1.15,
      opts.velocity ?? 0.8,
      opts.timbre ?? 'piano',
    )
  }

  playChord(midis: number[], opts: ChordOptions = {}): void {
    const stagger = opts.stagger ?? 0.014
    midis.forEach((midi, i) => {
      this.playNote(midi, { ...opts, when: (opts.when ?? 0) + i * stagger })
    })
  }

  /**
   * 节拍器 / 打拍子的短促点击音：强、次强、弱三种音高与响度。
   * 用 Web Audio 合成，不依赖采样文件。
   */
  playClick(opts: { when?: number; accent?: ClickAccent } = {}): void {
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    const start = ctx.currentTime + Math.max(0, opts.when ?? 0) + 0.005
    const accent = opts.accent ?? 'weak'
    const freq = accent === 'strong' ? 1760 : accent === 'medium' ? 1318.5 : 987.8
    const peak = accent === 'strong' ? 0.42 : accent === 'medium' ? 0.3 : 0.22
    const duration = 0.05

    const out = ctx.createGain()
    out.gain.setValueAtTime(0.0001, start)
    out.gain.exponentialRampToValueAtTime(peak, start + 0.003)
    out.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    out.connect(this.master)

    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, start)
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, start + duration)
    osc.connect(out)
    osc.start(start)
    osc.stop(start + duration + 0.02)

    const handle: VoiceHandle = { gain: out, oscs: [osc] }
    this.active.add(handle)
    osc.onended = () => {
      this.active.delete(handle)
      try {
        out.disconnect()
      } catch {
        /* 忽略 */
      }
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer
    const length = Math.max(1, Math.floor(ctx.sampleRate * (METRONOME_CLICK_MAX_DECAY_SECONDS + 0.02)))
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
    this.noiseBuffer = buffer
    return buffer
  }

  /**
   * 节拍器专用的合成点击音：清脆 / 木质 / 机械 / 电子四种音色，
   * 全部由 Web Audio 实时合成，不依赖采样文件。
   */
  playMetronomeClick(opts: MetronomeClickOptions = {}): void {
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    const timbre = opts.timbre ?? 'accent'
    const gain = Math.max(0, Math.min(1.5, opts.gain ?? 1)) * (METRONOME_TIMBRE_TRIM[timbre] ?? 1)
    const pitch = Math.max(0.25, Math.min(4, opts.pitch ?? 1))
    const hasAt = typeof opts.at === 'number' && Number.isFinite(opts.at)
    // 排程传入绝对时间时完全按音频时钟落点，不再每次重新读取 currentTime 追加偏移
    const start = hasAt ? Math.max(0, opts.at as number) : ctx.currentTime + Math.max(0, opts.when ?? 0) + 0.003
    const out = ctx.createGain()
    out.gain.value = 1
    out.connect(this.master)
    const sources: AudioScheduledSourceNode[] = []

    const capDecay = (decay: number) => Math.min(Math.max(decay, 0.01), METRONOME_CLICK_MAX_DECAY_SECONDS)

    const addOsc = (
      type: OscillatorType,
      freq: number,
      peak: number,
      decay: number,
      endFreq?: number,
      attack = 0.002,
    ) => {
      const decaySec = capDecay(decay)
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.setValueAtTime(Math.max(20, freq * pitch), start)
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq * pitch), start + decaySec)
      const g = ctx.createGain()
      const top = Math.max(0.0002, peak * gain)
      g.gain.setValueAtTime(0.0001, start)
      g.gain.exponentialRampToValueAtTime(top, start + Math.min(attack, decaySec * 0.5))
      g.gain.exponentialRampToValueAtTime(0.0001, start + decaySec)
      osc.connect(g)
      g.connect(out)
      osc.start(start)
      osc.stop(start + decaySec + 0.03)
      sources.push(osc)
    }

    const addNoise = (
      filterType: BiquadFilterType,
      freq: number,
      q: number,
      peak: number,
      decay: number,
    ) => {
      const decaySec = capDecay(decay)
      const src = ctx.createBufferSource()
      src.buffer = this.getNoiseBuffer(ctx)
      const filter = ctx.createBiquadFilter()
      filter.type = filterType
      filter.frequency.value = Math.min(ctx.sampleRate / 2 - 100, Math.max(40, freq * pitch))
      filter.Q.value = q
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, start)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * gain), start + Math.min(0.0015, decaySec * 0.5))
      g.gain.exponentialRampToValueAtTime(0.0001, start + decaySec)
      src.connect(filter)
      filter.connect(g)
      g.connect(out)
      src.start(start)
      src.stop(start + decaySec + 0.02)
      sources.push(src)
    }

    switch (timbre) {
      case 'wood':
        addOsc('triangle', 920, 0.55, 0.07, 620)
        addOsc('sine', 430, 0.3, 0.06, 320)
        addNoise('bandpass', 1500, 2.5, 0.22, 0.028)
        break
      case 'mechanical':
        addNoise('bandpass', 3200, 1.6, 0.46, 0.032)
        addOsc('square', 2400, 0.2, 0.026, 1800)
        break
      case 'electronic':
        addOsc('sine', 1320, 0.45, 0.075)
        addOsc('square', 2640, 0.08, 0.045)
        addOsc('sine', 660, 0.12, 0.05)
        break
      case 'kick':
        // 底鼓：低频正弦快速下滑 + 少量起音噪声
        addOsc('sine', 152, 0.85, 0.17, 46)
        addOsc('triangle', 88, 0.28, 0.12, 42)
        addNoise('lowpass', 900, 0.7, 0.1, 0.016)
        break
      case 'snare':
        // 军鼓：中高频噪声 + 短促鼓腔音
        addNoise('bandpass', 1900, 0.9, 0.5, 0.15)
        addNoise('highpass', 3600, 0.7, 0.22, 0.09)
        addOsc('triangle', 186, 0.34, 0.09, 150)
        break
      case 'hihat':
        // 踩镲：极短的高频噪声
        addNoise('highpass', 7500, 0.8, 0.42, 0.046)
        addNoise('bandpass', 9600, 1.2, 0.2, 0.034)
        addOsc('square', 5200, 0.035, 0.022, 5000)
        break
      case 'ride':
        // 叮叮镲：高频噪声 + 几组金属泛音
        addNoise('highpass', 6500, 0.8, 0.22, 0.22)
        addOsc('square', 3300, 0.06, 0.18, 3250)
        addOsc('sine', 5200, 0.07, 0.16)
        addOsc('sine', 4100, 0.055, 0.14)
        break
      case 'accent':
      default:
        addOsc('triangle', 1760, 0.5, 0.06, 1180)
        addOsc('sine', 3520, 0.16, 0.035)
        break
    }

    const handle: VoiceHandle = { gain: out, oscs: sources }
    this.active.add(handle)
    const last = sources[sources.length - 1]
    if (last) {
      last.onended = () => {
        this.active.delete(handle)
        try {
          out.disconnect()
        } catch {
          /* 忽略 */
        }
      }
    }
  }

  playSequence(midis: number[], opts: SequenceOptions = {}): void {
    const noteDuration = opts.noteDuration ?? 0.48
    const gap = opts.gap ?? 0.12
    midis.forEach((midi, i) => {
      this.playNote(midi, {
        when: (opts.when ?? 0) + i * (noteDuration + gap),
        duration: noteDuration * 1.12,
        velocity: opts.velocity,
        timbre: opts.timbre,
      })
    })
  }

  /** 立即淡出并停止所有正在发声或已排程的音 */
  stopAll(): void {
    const now = this.ctx?.currentTime ?? 0
    for (const voice of this.active) {
      try {
        voice.gain.gain.cancelScheduledValues(now)
        voice.gain.gain.setTargetAtTime(0.0001, now, 0.015)
        for (const osc of voice.oscs) {
          try {
            osc.stop(now + 0.1)
          } catch {
            /* 已停止的振荡器忽略 */
          }
        }
      } catch {
        /* 忽略单个声部的清理错误 */
      }
    }
    this.active.clear()
  }

  private scheduleVoice(
    ctx: AudioContext,
    destination: AudioNode,
    midi: number,
    start: number,
    duration: number,
    velocity: number,
    timbre: Timbre,
  ): void {
    const freq = frequencyOfMidi(midi)
    const isGuitar = timbre === 'guitar'
    const out = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 0.6

    const peak = Math.max(0.001, (isGuitar ? 0.3 : 0.3) * Math.max(0.05, Math.min(1, velocity)))
    out.gain.setValueAtTime(0.0001, start)
    out.gain.exponentialRampToValueAtTime(peak, start + (isGuitar ? 0.006 : 0.012))

    if (isGuitar) {
      out.gain.exponentialRampToValueAtTime(peak * 0.32, start + 0.2)
      out.gain.exponentialRampToValueAtTime(0.0001, start + duration * 1.05 + 0.4)
      filter.frequency.setValueAtTime(Math.min(5200, 2000 + freq * 3.2), start)
      filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), start + duration + 0.2)
    } else {
      out.gain.exponentialRampToValueAtTime(peak * 0.48, start + 0.15)
      out.gain.exponentialRampToValueAtTime(peak * 0.24, start + Math.max(0.18, duration * 0.72))
      out.gain.exponentialRampToValueAtTime(0.0001, start + duration * 1.12 + 0.15)
      filter.frequency.setValueAtTime(Math.min(9000, 2800 + freq * 5), start)
      filter.frequency.exponentialRampToValueAtTime(Math.max(850, freq * 2.1), start + duration)
    }

    filter.connect(out)
    out.connect(destination)

    const partials = isGuitar ? GUITAR_PARTIALS : PIANO_PARTIALS
    const oscs: OscillatorNode[] = []
    const stopAt = start + duration * 1.2 + 0.35

    for (const partial of partials) {
      const osc = ctx.createOscillator()
      osc.type = partial.type
      osc.frequency.value = freq * partial.mul
      osc.detune.value = partial.detune
      const g = ctx.createGain()
      g.gain.value = partial.gain
      osc.connect(g)
      g.connect(filter)
      osc.start(start)
      osc.stop(stopAt)
      oscs.push(osc)
    }

    const handle: VoiceHandle = { gain: out, oscs }
    this.active.add(handle)
    const last = oscs[oscs.length - 1]
    if (last) {
      last.onended = () => {
        this.active.delete(handle)
        try {
          filter.disconnect()
          out.disconnect()
        } catch {
          /* 忽略 */
        }
      }
    }
  }
}

export const audioEngine = new AudioEngine()
