import { prettyMidiName } from '../music/pitch'

/* ------------------------------------------------------------------ */
/* YIN 音高检测（纯函数，便于测试）                                     */
/* ------------------------------------------------------------------ */

export interface YinOptions {
  /** 第一个低于该阈值的局部极小就采用 */
  threshold?: number
  /** 找不到时退而求其次的阈值（全局最小值需低于它） */
  fallbackThreshold?: number
  minFrequency?: number
  maxFrequency?: number
  minRms?: number
}

export interface PitchEstimate {
  frequency: number
  /** 1 - 归一化差值，越接近 1 越可靠 */
  clarity: number
  rms: number
}

/**
 * YIN 基频估算：去直流 → 差值函数 → 累积均值归一化 → 取第一个低于阈值的局部极小 → 抛物线插值。
 * 与 metronome_app 的 Kotlin 实现同一套参数（阈值 0.15 / 兜底 0.30），在浏览器里直接分析时域采样。
 */
export function detectPitchYin(samples: Float32Array, sampleRate: number, options: YinOptions = {}): PitchEstimate | null {
  const threshold = options.threshold ?? 0.15
  const fallbackThreshold = options.fallbackThreshold ?? 0.3
  const minFrequency = options.minFrequency ?? 60
  const maxFrequency = options.maxFrequency ?? 1600
  const minRms = options.minRms ?? 0.004
  const length = samples.length
  if (!Number.isFinite(sampleRate) || sampleRate <= 0 || length < 256) return null

  let sum = 0
  for (let i = 0; i < length; i += 1) sum += samples[i]
  const mean = sum / length
  const centered = new Float32Array(length)
  let energy = 0
  for (let i = 0; i < length; i += 1) {
    const value = samples[i] - mean
    centered[i] = value
    energy += value * value
  }
  const rms = Math.sqrt(energy / length)
  if (rms < minRms) return null

  const maxTau = Math.min(Math.floor(sampleRate / minFrequency), Math.floor(length / 2))
  const minTau = Math.max(2, Math.floor(sampleRate / maxFrequency))
  if (maxTau <= minTau + 2) return null
  const windowSize = Math.min(length - maxTau, Math.floor(length / 2))
  if (windowSize < 16) return null

  const difference = new Float64Array(maxTau + 1)
  for (let tau = 1; tau <= maxTau; tau += 1) {
    let total = 0
    for (let j = 0; j < windowSize; j += 1) {
      const delta = centered[j] - centered[j + tau]
      total += delta * delta
    }
    difference[tau] = total
  }

  const normalized = new Float64Array(maxTau + 1)
  normalized[0] = 1
  let runningSum = 0
  for (let tau = 1; tau <= maxTau; tau += 1) {
    runningSum += difference[tau]
    normalized[tau] = runningSum > 0 ? (difference[tau] * tau) / runningSum : 1
  }

  let tauEstimate = -1
  for (let tau = minTau; tau <= maxTau; tau += 1) {
    if (normalized[tau] < threshold) {
      let current = tau
      while (current + 1 <= maxTau && normalized[current + 1] < normalized[current]) current += 1
      tauEstimate = current
      break
    }
  }
  if (tauEstimate === -1) {
    let best = -1
    let bestValue = fallbackThreshold
    for (let tau = minTau; tau <= maxTau; tau += 1) {
      if (normalized[tau] < bestValue) {
        bestValue = normalized[tau]
        best = tau
      }
    }
    if (best === -1) return null
    tauEstimate = best
  }

  let refinedTau = tauEstimate
  if (tauEstimate > 1 && tauEstimate < maxTau) {
    const s0 = normalized[tauEstimate - 1]
    const s1 = normalized[tauEstimate]
    const s2 = normalized[tauEstimate + 1]
    const denominator = 2 * (2 * s1 - s2 - s0)
    if (Math.abs(denominator) > 1e-12) {
      const shift = Math.max(-0.5, Math.min(0.5, (s2 - s0) / denominator))
      refinedTau = tauEstimate + shift
    }
  }

  const frequency = sampleRate / refinedTau
  if (!Number.isFinite(frequency) || frequency < minFrequency * 0.9 || frequency > maxFrequency * 1.1) {
    return null
  }
  const clarity = Math.max(0, Math.min(1, 1 - normalized[tauEstimate]))
  return { frequency, clarity, rms }
}

/* ------------------------------------------------------------------ */
/* 频率 → 音名 / 音分                                                   */
/* ------------------------------------------------------------------ */

export interface TunerReading {
  frequency: number
  /** 最近的 MIDI 音高（整数） */
  midi: number
  /** 带八度的音名，如 A4、C♯4 */
  name: string
  /** 相对最近音高的音分偏差，负=偏低，正=偏高 */
  cents: number
}

/** A4 = 440Hz 十二平均律：把频率换算成最近的音名与音分偏差 */
export function readingFromFrequency(frequency: number, a4 = 440): TunerReading | null {
  if (!Number.isFinite(frequency) || frequency <= 0 || !Number.isFinite(a4) || a4 <= 0) return null
  const midiFloat = 69 + 12 * Math.log2(frequency / a4)
  const midi = Math.round(midiFloat)
  const cents = Math.round((midiFloat - midi) * 100)
  return { frequency, midi, name: prettyMidiName(midi), cents }
}

/* ------------------------------------------------------------------ */
/* 麦克风采集会话                                                       */
/* ------------------------------------------------------------------ */

export type TunerErrorCode = 'denied' | 'unavailable' | 'error'

export class TunerError extends Error {
  readonly code: TunerErrorCode

  constructor(code: TunerErrorCode, message: string) {
    super(message)
    this.name = 'TunerError'
    this.code = code
  }
}

export type TunerSessionStatus = 'listening' | 'noSignal'

export interface TunerUpdate {
  status: TunerSessionStatus
  reading: TunerReading | null
  rms: number
}

export interface TunerSession {
  stop(): void
}

const SILENCE_HOLD_MS = 800

type AudioContextCtor = new () => AudioContext

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

/**
 * 开启麦克风调音会话：getUserMedia → AnalyserNode → YIN → 稳定的音名 / 音分输出。
 * 失败抛出带 code 的 TunerError；调用 stop()（或组件卸载）会释放麦克风与 AudioContext。
 */
export async function startTuner(onUpdate: (update: TunerUpdate) => void): Promise<TunerSession> {
  const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
  const ContextCtor = audioContextCtor()
  if (!mediaDevices?.getUserMedia || !ContextCtor) {
    throw new TunerError('unavailable', '当前页面无法使用麦克风（需要 https 或 localhost）')
  }

  let stream: MediaStream
  try {
    stream = await mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    })
  } catch (error) {
    const name =
      error && typeof error === 'object' && 'name' in error ? String((error as { name: unknown }).name) : ''
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
      throw new TunerError('denied', '没有获得麦克风权限')
    }
    const message =
      error && typeof error === 'object' && 'message' in error
        ? String((error as { message: unknown }).message)
        : ''
    throw new TunerError('error', message || '无法打开麦克风')
  }

  let ctx: AudioContext | null = null
  let source: MediaStreamAudioSourceNode | null = null
  let analyser: AnalyserNode | null = null
  let zeroGain: GainNode | null = null
  let timer = 0
  let stopped = false

  const release = () => {
    if (stopped) return
    stopped = true
    if (timer) window.clearInterval(timer)
    timer = 0
    try {
      source?.disconnect()
      analyser?.disconnect()
      zeroGain?.disconnect()
    } catch {
      /* 忽略断开错误 */
    }
    try {
      stream.getTracks().forEach((track) => track.stop())
    } catch {
      /* 忽略 */
    }
    if (ctx) {
      void ctx.close().catch(() => undefined)
    }
  }

  try {
    ctx = new ContextCtor()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
    source = ctx.createMediaStreamSource(stream)
    analyser = ctx.createAnalyser()
    analyser.fftSize = ctx.sampleRate > 48000 ? 4096 : 2048
    analyser.smoothingTimeConstant = 0
    zeroGain = ctx.createGain()
    zeroGain.gain.value = 0
    source.connect(analyser)
    analyser.connect(zeroGain)
    zeroGain.connect(ctx.destination)

    const buffer = new Float32Array(analyser.fftSize)
    const sampleRate = ctx.sampleRate
    let lastReading: TunerReading | null = null
    let lastReadingAt = 0
    let lastKey = ''

    const analyze = () => {
      if (stopped || !analyser) return
      analyser.getFloatTimeDomainData(buffer)
      const estimate = detectPitchYin(buffer, sampleRate, { minRms: 0.004, minFrequency: 55, maxFrequency: 2000 })
      const now = Date.now()
      let reading: TunerReading | null = null
      let rms = 0
      if (estimate) {
        const parsed = readingFromFrequency(estimate.frequency)
        if (parsed) {
          reading = parsed
          lastReading = parsed
          lastReadingAt = now
          rms = estimate.rms
        }
      }
      let status: TunerSessionStatus = 'listening'
      if (!reading) {
        rms = estimate?.rms ?? 0
        if (lastReading && now - lastReadingAt <= SILENCE_HOLD_MS) {
          reading = lastReading
        } else {
          lastReading = null
          status = 'noSignal'
        }
      }
      const key = `${status}|${reading ? `${reading.name}|${reading.cents}|${Math.round(reading.frequency * 10)}` : ''}`
      if (key === lastKey) return
      lastKey = key
      onUpdate({ status, reading, rms })
    }

    analyze()
    timer = window.setInterval(analyze, 50)
  } catch (error) {
    release()
    throw new TunerError('error', error instanceof Error ? error.message : '无法启动音频分析')
  }

  return {
    stop() {
      release()
    },
  }
}
