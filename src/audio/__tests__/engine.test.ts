import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AudioEngine, METRONOME_CLICK_MAX_DECAY_SECONDS } from '../engine'
import type { MetronomeTimbre } from '../../music/metronome'

class FakeAudioParam {
  value = 0
  setValueAtTime(value: number, _time: number) {
    this.value = value
    return this
  }
  exponentialRampToValueAtTime(value: number, _time: number) {
    this.value = value
    return this
  }
  cancelScheduledValues(_time: number) {
    return this
  }
  setTargetAtTime(_value: number, _time: number, _constant: number) {
    return this
  }
}

class FakeNode {
  connect<T>(destination: T): T {
    return destination
  }
  disconnect(): void {}
}

class FakeGainNode extends FakeNode {
  gain = new FakeAudioParam()
}

class FakeOscillatorNode extends FakeNode {
  type: OscillatorType = 'sine'
  frequency = new FakeAudioParam()
  detune = new FakeAudioParam()
  onended: (() => void) | null = null
  startTimes: number[] = []
  stopTimes: number[] = []
  start(when = 0) {
    this.startTimes.push(when)
  }
  stop(when = 0) {
    this.stopTimes.push(when)
  }
}

class FakeBufferSourceNode extends FakeNode {
  buffer: AudioBuffer | null = null
  onended: (() => void) | null = null
  startTimes: number[] = []
  stopTimes: number[] = []
  start(when = 0) {
    this.startTimes.push(when)
  }
  stop(when = 0) {
    this.stopTimes.push(when)
  }
}

class FakeBiquadFilterNode extends FakeNode {
  type: BiquadFilterType = 'lowpass'
  frequency = new FakeAudioParam()
  Q = new FakeAudioParam()
}

class FakeCompressorNode extends FakeNode {
  threshold = new FakeAudioParam()
  knee = new FakeAudioParam()
  ratio = new FakeAudioParam()
  attack = new FakeAudioParam()
  release = new FakeAudioParam()
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = []
  currentTime = 5
  sampleRate = 48000
  state: AudioContextState = 'running'
  destination = new FakeNode()
  oscillators: FakeOscillatorNode[] = []
  bufferSources: FakeBufferSourceNode[] = []
  resume = vi.fn(() => Promise.resolve())

  constructor() {
    FakeAudioContext.instances.push(this)
  }

  createGain() {
    return new FakeGainNode()
  }
  createDynamicsCompressor() {
    return new FakeCompressorNode()
  }
  createOscillator() {
    const node = new FakeOscillatorNode()
    this.oscillators.push(node)
    return node
  }
  createBufferSource() {
    const node = new FakeBufferSourceNode()
    this.bufferSources.push(node)
    return node
  }
  createBiquadFilter() {
    return new FakeBiquadFilterNode()
  }
  createBuffer(_channels: number, length: number, sampleRate: number) {
    return {
      length,
      sampleRate,
      duration: length / sampleRate,
      numberOfChannels: 1,
      getChannelData: () => new Float32Array(length),
    } as unknown as AudioBuffer
  }
  close() {
    return Promise.resolve()
  }
}

const TIMBRES: MetronomeTimbre[] = ['accent', 'wood', 'mechanical', 'electronic', 'kick', 'snare', 'hihat', 'ride']

describe('AudioEngine · 节拍器点击音', () => {
  let originalAudioContext: PropertyDescriptor | undefined
  let engine: AudioEngine

  beforeEach(() => {
    FakeAudioContext.instances = []
    originalAudioContext = Object.getOwnPropertyDescriptor(window, 'AudioContext')
    Object.defineProperty(window, 'AudioContext', {
      value: FakeAudioContext,
      configurable: true,
      writable: true,
    })
    engine = new AudioEngine()
  })

  afterEach(() => {
    if (originalAudioContext) Object.defineProperty(window, 'AudioContext', originalAudioContext)
    else delete (window as unknown as { AudioContext?: unknown }).AudioContext
  })

  it('提供绝对 at 时所有声部都从该时刻起播，不再叠加调用时的 currentTime 偏移', () => {
    const at = 12.345
    engine.playMetronomeClick({ at, timbre: 'kick', gain: 1 })
    const ctx = FakeAudioContext.instances[0]
    const sources = [...ctx.oscillators, ...ctx.bufferSources]
    expect(sources.length).toBeGreaterThan(0)
    for (const source of sources) expect(source.startTimes).toEqual([at])
  })

  it('未提供 at 时保留按 when 相对当前时间延迟起播的兼容行为', () => {
    engine.playMetronomeClick({ when: 0.1, timbre: 'accent' })
    const ctx = FakeAudioContext.instances[0]
    const source = ctx.oscillators[0]
    expect(source.startTimes[0]).toBeCloseTo(5 + 0.1 + 0.003, 9)
  })

  it('8 种音色的所有声部都精确落在绝对 at 上，衰减尾音统一受上限约束', () => {
    engine.resume()
    const ctx = FakeAudioContext.instances[0]
    TIMBRES.forEach((timbre, index) => {
      const oscStart = ctx.oscillators.length
      const bufferStart = ctx.bufferSources.length
      const at = 20 + index * 0.5
      engine.playMetronomeClick({ at, timbre, gain: 1 })
      const sources = [
        ...ctx.oscillators.slice(oscStart),
        ...ctx.bufferSources.slice(bufferStart),
      ]
      expect(sources.length).toBeGreaterThan(0)
      for (const source of sources) {
        expect(source.startTimes).toEqual([at])
        expect(source.stopTimes[0] - at).toBeLessThanOrEqual(METRONOME_CLICK_MAX_DECAY_SECONDS + 0.05)
      }
    })
  })
})
