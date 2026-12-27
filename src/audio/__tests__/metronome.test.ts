import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MetronomePlayer } from '../metronome'
import type {
  MetronomeBeatInfo,
  MetronomeClickSchedule,
  MetronomePlaybackConfig,
} from '../metronome'

function makeConfig(overrides: Partial<MetronomePlaybackConfig> = {}): MetronomePlaybackConfig {
  return {
    bpm: 120,
    beats: 4,
    beatTypes: ['accent', 'light', 'secondary', 'light'],
    beatRhythms: ['quarter', 'quarter', 'quarter', 'quarter'],
    subdivision: 'quarter',
    accentSound: 'accent',
    secondarySound: 'wood',
    regularSound: 'wood',
    ...overrides,
  }
}

function createHarness(startTime = 100) {
  let nowSec = startTime
  let nowCalls = 0
  const clicks: MetronomeClickSchedule[] = []
  const beats: MetronomeBeatInfo[] = []
  let stopAllCount = 0
  const player = new MetronomePlayer({
    now: () => {
      nowCalls += 1
      return nowSec
    },
    scheduleClick: (click) => clicks.push(click),
    stopAll: () => {
      stopAllCount += 1
    },
  })
  // 与真实时间同步推进：每 5ms 推一次时钟并触发到期的定时器
  const advance = (ms: number) => {
    let left = ms
    while (left > 0) {
      const step = Math.min(5, left)
      nowSec += step / 1000
      vi.advanceTimersByTime(step)
      left -= step
    }
  }
  return {
    player,
    clicks,
    beats,
    advance,
    get now() {
      return nowSec
    },
    get nowCalls() {
      return nowCalls
    },
    get stopAllCount() {
      return stopAllCount
    },
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('连续节拍器调度器', () => {
  it('按 BPM 以 lookahead 排程：120 BPM 下每 0.5 秒一拍，并区分重音、次强、弱拍', () => {
    const h = createHarness(100)
    h.player.start(makeConfig(), { onBeat: (info) => h.beats.push(info) })
    expect(h.player.isRunning).toBe(true)

    // 首拍提前量 0.08s 立即排程，节奏型为四分音符 → 只有主拍
    expect(h.clicks).toHaveLength(1)
    expect(h.clicks[0]).toMatchObject({ timbre: 'accent', gain: 1 })
    expect(h.clicks[0].at).toBeCloseTo(100.08, 6)

    h.advance(2100)
    expect(h.clicks.map((c) => Number(c.at.toFixed(4)))).toEqual([100.08, 100.58, 101.08, 101.58, 102.08])
    expect(h.clicks.map((c) => c.timbre)).toEqual(['accent', 'wood', 'wood', 'wood', 'accent'])
    expect(h.clicks.map((c) => c.gain)).toEqual([1, 0.64, 0.82, 0.64, 1])
    // 排程只传音频时钟域里的绝对起播时刻（不再在每次点击时换算相对 when）
    for (const click of h.clicks) expect(click.at).toBeGreaterThan(100)

    expect(h.beats).toHaveLength(5)
    expect(h.beats.map((b) => b.beatIndex)).toEqual([0, 1, 2, 3, 0])
    expect(h.beats.map((b) => b.beatType)).toEqual(['accent', 'light', 'secondary', 'light', 'accent'])
    expect(h.beats.map((b) => b.cycle)).toEqual([0, 0, 0, 0, 1])
    expect(h.beats.every((b) => !b.silent)).toBe(true)
  })

  it('停止后不再排程或回调，并调用 stopAll 清理已排程声音', () => {
    const h = createHarness(50)
    h.player.start(makeConfig())
    h.advance(600)
    const clickCount = h.clicks.length
    const beatCount = h.beats.length
    h.player.stop()
    expect(h.player.isRunning).toBe(false)
    expect(h.stopAllCount).toBe(1)
    h.advance(1500)
    expect(h.clicks).toHaveLength(clickCount)
    expect(h.beats).toHaveLength(beatCount)
    // 重复停止不会再次清理
    h.player.stop()
    expect(h.stopAllCount).toBe(1)
  })

  it('重拍、次强与常规拍分别使用各自选择的音色与力度', () => {
    const h = createHarness(100)
    h.player.start(
      makeConfig({
        beats: 3,
        beatTypes: ['accent', 'secondary', 'light'],
        accentSound: 'kick',
        secondarySound: 'snare',
        regularSound: 'hihat',
      }),
    )
    h.advance(1100)
    expect(h.clicks.map((c) => c.timbre)).toEqual(['kick', 'snare', 'hihat'])
    expect(h.clicks.map((c) => c.gain)).toEqual([1, 0.82, 0.64])
    expect(h.clicks.map((c) => Number(c.at.toFixed(2)))).toEqual([100.08, 100.58, 101.08])
  })

  it('休止拍整拍静音；每拍节奏型拆出对应细分，细分拍用较轻的电子音色', () => {
    const h = createHarness(10)
    h.player.start(
      makeConfig({
        bpm: 60,
        beatTypes: ['accent', 'rest', 'light', 'light'],
        beatRhythms: ['eighthPair', 'quarter', 'eighthTriplet', 'sixteenthFour'],
      }),
      { onBeat: (info) => h.beats.push(info) },
    )
    h.advance(3100)

    // 第 1 拍：重音 + 第二个八分音符（电子细分音）
    // 共 2 + 0 + 3 + 4 = 9 下
    expect(h.clicks).toHaveLength(9)
    expect(h.clicks[0]).toMatchObject({ timbre: 'accent', gain: 1 })
    expect(h.clicks[0].at).toBeCloseTo(10.08, 6)
    expect(h.clicks[1]).toMatchObject({ timbre: 'electronic', gain: 0.36, pitch: 1.35 })
    expect(h.clicks[1].at).toBeCloseTo(10.58, 6)

    // 第 2 拍（rest）：11.08 附近完全没有声音
    expect(h.clicks.some((c) => c.at > 10.9 && c.at < 11.3)).toBe(false)

    // 第 3 拍：弱拍 + 八分三连音的两个细分音，间隔 1/3 秒
    const thirdBeat = h.clicks.filter((c) => c.at > 12 && c.at < 12.9)
    expect(thirdBeat).toHaveLength(3)
    expect(thirdBeat[0]).toMatchObject({ timbre: 'wood', gain: 0.64 })
    expect(thirdBeat[0].at).toBeCloseTo(12.08, 6)
    expect(thirdBeat[1].at).toBeCloseTo(12.4133, 3)
    expect(thirdBeat[2].at).toBeCloseTo(12.7467, 3)
    expect(thirdBeat.slice(1).every((c) => c.timbre === 'electronic')).toBe(true)

    // 第 4 拍：四个十六分 → 主拍 + 3 个等距细分拍
    const fourthBeat = h.clicks.filter((c) => c.at > 12.9)
    expect(fourthBeat).toHaveLength(4)
    expect(fourthBeat[0].at).toBeCloseTo(13.08, 6)
    expect(fourthBeat[1].at).toBeCloseTo(13.33, 6)
    expect(fourthBeat[2].at).toBeCloseTo(13.58, 6)
    expect(fourthBeat[3].at).toBeCloseTo(13.83, 6)

    // 休止拍仍然回调界面（方便高亮当前拍），并标记 silent
    expect(h.beats.map((b) => b.beatType)).toEqual(['accent', 'rest', 'light', 'light'])
    expect(h.beats.map((b) => b.silent)).toEqual([false, true, false, false])
  })

  it('四分音符拍跟随全局细分：三连音时每拍响 3 下', () => {
    const h = createHarness(0)
    h.player.start(
      makeConfig({
        bpm: 120,
        beats: 2,
        beatTypes: ['accent', 'light'],
        beatRhythms: ['quarter', 'eighthTriplet'],
        subdivision: 'triplet',
      }),
    )
    h.advance(1300)
    // 3 拍 × 3 个槽 = 9 下
    expect(h.clicks).toHaveLength(9)
    const firstBeat = h.clicks.slice(0, 3)
    expect(firstBeat.map((c) => Number(c.at.toFixed(4)))).toEqual([0.08, 0.2467, 0.4133])
    expect(firstBeat[0]).toMatchObject({ timbre: 'accent', gain: 1 })
    expect(firstBeat[1]).toMatchObject({ timbre: 'electronic', gain: 0.36, pitch: 1.35 })
    const secondBeat = h.clicks.slice(3, 6)
    expect(secondBeat[0]).toMatchObject({ timbre: 'wood', gain: 0.64 })
    expect(secondBeat[0].at).toBeCloseTo(0.58, 6)
    expect(secondBeat[1].at).toBeCloseTo(0.7467, 3)
    expect(secondBeat[2].at).toBeCloseTo(0.9133, 3)
  })

  it('播放中实时更新速度与强弱拍：下一拍起生效，不需要停止重启', () => {
    const h = createHarness(100)
    h.player.start(makeConfig(), { onBeat: (info) => h.beats.push(info) })
    h.advance(450)
    h.player.update(
      makeConfig({ bpm: 60, beatTypes: ['accent', 'secondary', 'secondary', 'light'] }),
    )
    h.advance(2150) // now ≈ 102.6
    // 已经在窗口里的第 2 拍仍在 100.58；之后间隔改为 1 秒
    expect(h.clicks.map((c) => Number(c.at.toFixed(3)))).toEqual([100.08, 100.58, 101.08, 102.08])
    expect(h.clicks.map((c) => c.gain)).toEqual([1, 0.64, 0.82, 0.64])
    expect(h.beats.map((b) => b.beatType)).toEqual(['accent', 'light', 'secondary', 'light'])
  })

  it('跟歌对齐：首拍落在以最后一次点按为网格推算出的下一拍上', () => {
    // 120 BPM，每拍 0.5s；now=50，提前量 0.08s。推进 0.36s 让首拍进入 lookahead 窗口。
    const firstClickAt = (anchorAgeMs: number) => {
      const h = createHarness(50)
      h.player.start(makeConfig(), { anchorAgeMs })
      h.advance(360)
      const first = h.clicks[0]
      h.player.stop()
      return first
    }

    // 锚点 = 49.8；下一格 ≥ 50.08 是 50.3
    const a = firstClickAt(200)
    expect(a.at).toBeCloseTo(50.3, 6)
    // 锚点 = 49.52；网格 50.02（太近）、50.52 → 50.52
    const b = firstClickAt(480)
    expect(b.at).toBeCloseTo(50.52, 6)
    // 锚点恰好是现在，下一拍在 50.5
    const c = firstClickAt(0)
    expect(c.at).toBeCloseTo(50.5, 6)
  })

  it('跟歌对齐：锚点超过 2 秒有效期时回退为立即起拍', () => {
    const h = createHarness(50)
    h.player.start(makeConfig(), { anchorAgeMs: 2100 })
    expect(h.clicks[0].at).toBeCloseTo(50.08, 6)
  })

  it('跟歌对齐后网格持续保持：后续各拍仍按锚点等距排程', () => {
    const h = createHarness(50)
    h.player.start(makeConfig({ bpm: 90 }), { anchorAgeMs: 300 })
    // 每拍 2/3 秒；锚点 = 49.7；首格 ≥ 50.08 → 50.3667
    h.advance(1800)
    expect(h.clicks).toHaveLength(3)
    expect(h.clicks[0].at).toBeCloseTo(50.3667, 3)
    expect(h.clicks[1].at).toBeCloseTo(51.0333, 3)
    expect(h.clicks[2].at).toBeCloseTo(51.7, 3)
  })

  it('开始播放时如果已经在运行会先停掉旧的调度', () => {
    const h = createHarness(10)
    h.player.start(makeConfig())
    h.player.start(makeConfig({ bpm: 60 }))
    expect(h.stopAllCount).toBe(1)
    expect(h.clicks[h.clicks.length - 1].at).toBeCloseTo(10.08, 6)
  })

  it('每次调度 tick 只读取一次音频时钟，同拍各细分槽共享同一基准', () => {
    const h = createHarness(100)
    h.player.start(
      makeConfig({
        bpm: 120,
        beatTypes: ['accent', 'light', 'secondary', 'light'],
        beatRhythms: ['eighthPair', 'sixteenthFour', 'quarter', 'quarter'],
      }),
    )
    expect(h.nowCalls).toBe(1)
    h.advance(30)
    expect(h.nowCalls).toBe(2)
    h.advance(370)
    expect(h.nowCalls).toBe(17)
    // 第 1 拍：主拍 + 八分细分（间隔 0.25s）
    expect(h.clicks[0].at).toBeCloseTo(100.08, 9)
    expect(h.clicks[1].at).toBeCloseTo(100.33, 9)
    // 第 2 拍：四分拆四个十六分（间隔 0.125s）
    const secondBeat = h.clicks.filter((c) => c.at > 100.5 && c.at < 101)
    expect(secondBeat).toHaveLength(4)
    secondBeat.forEach((click, i) => expect(click.at).toBeCloseTo(100.58 + i * 0.125, 9))
  })

  it('120 BPM 连续 64 拍绝对时间严格等距，不产生累计漂移', () => {
    const h = createHarness(100)
    h.player.start(makeConfig())
    h.advance(31_500)
    expect(h.clicks).toHaveLength(64)
    h.clicks.forEach((click, i) => {
      expect(click.at).toBeCloseTo(100.08 + i * 0.5, 9)
    })
    for (let i = 1; i < h.clicks.length; i += 1) {
      expect(h.clicks[i].at - h.clicks[i - 1].at).toBeCloseTo(0.5, 9)
    }
  })
})
