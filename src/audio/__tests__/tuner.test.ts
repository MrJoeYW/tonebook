import { afterEach, describe, expect, it, vi } from 'vitest'
import { TunerError, detectPitchYin, readingFromFrequency, startTuner } from '../tuner'

function makeSine(frequency: number, sampleRate: number, length: number, amplitude = 0.5): Float32Array {
  const samples = new Float32Array(length)
  for (let i = 0; i < length; i += 1) {
    samples[i] = amplitude * Math.sin((2 * Math.PI * frequency * i) / sampleRate)
  }
  return samples
}

function addHarmonics(base: Float32Array, frequency: number, sampleRate: number, harmonics: Array<[number, number]>): Float32Array {
  const samples = base.slice()
  for (let i = 0; i < samples.length; i += 1) {
    for (const [multiple, amplitude] of harmonics) {
      samples[i] += amplitude * Math.sin((2 * Math.PI * frequency * multiple * i) / sampleRate)
    }
  }
  return samples
}

describe('YIN 基频检测', () => {
  it('识别标准音 A4 = 440Hz 与低音 E2、高音 E4', () => {
    const a4 = detectPitchYin(makeSine(440, 44100, 2048), 44100)!
    expect(a4).not.toBeNull()
    expect(a4.frequency).toBeCloseTo(440, 0)
    expect(Math.abs(a4.frequency - 440)).toBeLessThan(0.8)
    expect(a4.clarity).toBeGreaterThan(0.85)
    expect(a4.rms).toBeCloseTo(0.5 / Math.SQRT2, 3)

    const e2 = detectPitchYin(makeSine(82.41, 44100, 2048), 44100)!
    expect(e2).not.toBeNull()
    expect(Math.abs(e2.frequency - 82.41)).toBeLessThan(0.9)

    const e4 = detectPitchYin(makeSine(329.63, 48000, 4096), 48000)!
    expect(e4).not.toBeNull()
    expect(Math.abs(e4.frequency - 329.63)).toBeLessThan(0.6)
  })

  it('含泛音的复合音仍识别基频，不被倍频带偏', () => {
    const signal = addHarmonics(makeSine(196, 44100, 2048, 0.35), 196, 44100, [
      [2, 0.25],
      [3, 0.14],
      [4, 0.08],
    ])
    const estimate = detectPitchYin(signal, 44100, { minFrequency: 55, maxFrequency: 2000 })!
    expect(estimate).not.toBeNull()
    expect(Math.abs(estimate.frequency - 196)).toBeLessThan(0.8)
  })

  it('静音、极弱信号与白噪声返回 null', () => {
    expect(detectPitchYin(new Float32Array(2048), 44100)).toBeNull()
    expect(detectPitchYin(makeSine(440, 44100, 2048, 0.001), 44100)).toBeNull()

    // 确定性伪随机白噪声
    const noise = new Float32Array(2048)
    let seed = 123456789
    for (let i = 0; i < noise.length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      noise[i] = (seed / 0xffffffff - 0.5) * 0.8
    }
    expect(detectPitchYin(noise, 44100)).toBeNull()
  })

  it('采样不足或非法采样率返回 null', () => {
    expect(detectPitchYin(new Float32Array(128), 44100)).toBeNull()
    expect(detectPitchYin(makeSine(440, 44100, 2048), 0)).toBeNull()
    expect(detectPitchYin(makeSine(440, 44100, 2048), Number.NaN)).toBeNull()
  })
})

describe('频率转换为音名与音分', () => {
  it('A4 = 440Hz 无偏差，偏高 / 偏低给出正确音分', () => {
    const a4 = readingFromFrequency(440)!
    expect(a4).toMatchObject({ name: 'A4', cents: 0, midi: 69 })
    expect(a4.frequency).toBe(440)

    // 高 20 音分：440 × 2^(20/1200) ≈ 445.1Hz
    const sharp = readingFromFrequency(440 * 2 ** (20 / 1200))!
    expect(sharp.name).toBe('A4')
    expect(sharp.cents).toBe(20)

    // 低 15 音分
    const flat = readingFromFrequency(440 * 2 ** (-15 / 1200))!
    expect(flat.name).toBe('A4')
    expect(flat.cents).toBe(-15)
  })

  it('黑键用升号拼写，低音 E2 识别正确', () => {
    expect(readingFromFrequency(82.41)!.name).toBe('E2')
    expect(readingFromFrequency(233.08)!.name).toBe('A♯3')
    expect(readingFromFrequency(0)).toBeNull()
    expect(readingFromFrequency(-10)).toBeNull()
    expect(readingFromFrequency(Number.NaN)).toBeNull()
  })
})

describe('调音器会话的错误处理', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('没有麦克风 API 时抛出 unavailable', async () => {
    await expect(startTuner(() => undefined)).rejects.toMatchObject({ code: 'unavailable' })
    await expect(startTuner(() => undefined)).rejects.toBeInstanceOf(TunerError)
  })

  it('用户拒绝麦克风权限时抛出 denied', async () => {
    vi.stubGlobal('AudioContext', class {})
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'))
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
    try {
      await expect(startTuner(() => undefined)).rejects.toMatchObject({ code: 'denied' })
      expect(getUserMedia).toHaveBeenCalledTimes(1)
    } finally {
      Reflect.deleteProperty(navigator, 'mediaDevices')
    }
  })
})
