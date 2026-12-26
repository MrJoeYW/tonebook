import { frequencyOfMidi } from '../music/pitch'

export type Timbre = 'piano' | 'guitar'
/** 节拍器点击音的强弱 */
export type ClickAccent = 'strong' | 'medium' | 'weak'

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
  oscs: OscillatorNode[]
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
class AudioEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private active = new Set<VoiceHandle>()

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
