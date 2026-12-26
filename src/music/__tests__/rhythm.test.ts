import { describe, expect, it } from 'vitest'
import {
  RHYTHM_PATTERNS,
  TIME_SIGNATURES,
  TIME_SIGNATURE_IDS,
  barDurationMs,
  barStatus,
  beatMs,
  beatsToMs,
  canAppend,
  eventIndexAtBeat,
  formatBeats,
  getRhythmPattern,
  layoutEvents,
  noteValue,
  patternFillsBar,
  sumBeats,
  timeSignature,
} from '../rhythm'

describe('节奏时值与换算', () => {
  it('常用音符时值以四分音符 = 1 拍计', () => {
    expect(noteValue('whole').beats).toBe(4)
    expect(noteValue('half').beats).toBe(2)
    expect(noteValue('quarter').beats).toBe(1)
    expect(noteValue('eighth').beats).toBe(0.5)
    expect(noteValue('sixteenth').beats).toBe(0.25)
    expect(noteValue('dottedQuarter').beats).toBe(1.5)
    expect(noteValue('dottedHalf').beats).toBe(3)
    expect(noteValue('tripletEighth').beats).toBeCloseTo(1 / 3, 6)
    expect(noteValue('quarterRest').rest).toBe(true)
    expect(noteValue('quarterRest').beats).toBe(1)
    expect(noteValue('dottedQuarter').dotted).toBe(true)
    expect(noteValue('quarter').dotted).toBe(false)
  })

  it('formatBeats 用分数形式显示半拍、四分之一拍与附点时值', () => {
    expect(formatBeats(4)).toBe('4 拍')
    expect(formatBeats(1)).toBe('1 拍')
    expect(formatBeats(0.5)).toBe('½ 拍')
    expect(formatBeats(0.25)).toBe('¼ 拍')
    expect(formatBeats(0.75)).toBe('¾ 拍')
    expect(formatBeats(1.5)).toBe('1½ 拍')
    expect(formatBeats(1 / 3)).toBe('⅓ 拍')
  })

  it('BPM 换算：60 BPM 每拍 1 秒，120 BPM 每拍半秒', () => {
    expect(beatMs(60)).toBe(1000)
    expect(beatMs(120)).toBe(500)
    expect(beatsToMs(2, 120)).toBe(1000)
    expect(barDurationMs('4/4', 120)).toBe(2000)
    expect(barDurationMs('3/4', 60)).toBe(3000)
    // 6/8 每小节 6 个八分音符 = 3 个四分音符的时长
    expect(barDurationMs('6/8', 60)).toBe(3000)
  })
})

describe('拍号与强弱规律', () => {
  it('2/4、3/4、4/4 以四分音符为一拍，6/8 分成两大拍', () => {
    expect(TIME_SIGNATURE_IDS).toEqual(['2/4', '3/4', '4/4', '6/8'])
    expect(timeSignature('2/4').accents).toEqual(['strong', 'weak'])
    expect(timeSignature('3/4').accents).toEqual(['strong', 'weak', 'weak'])
    expect(timeSignature('4/4').accents).toEqual(['strong', 'weak', 'medium', 'weak'])
    expect(timeSignature('4/4').accentText).toBe('强 · 弱 · 次强 · 弱')
    expect(timeSignature('6/8').pulsesPerBar).toBe(6)
    expect(timeSignature('6/8').pulseBeats).toBe(0.5)
    expect(timeSignature('6/8').groups).toEqual([3, 3])
    expect(timeSignature('6/8').accents).toEqual(['strong', 'weak', 'weak', 'medium', 'weak', 'weak'])
    expect(timeSignature('6/8').beatsPerBar).toBe(3)
    expect(TIME_SIGNATURES['4/4'].beatsPerBar).toBe(4)
  })
})

describe('小节布局与校验', () => {
  it('layoutEvents 给出每个事件的起止拍，休止符同样占时间', () => {
    const laidOut = layoutEvents(['dottedQuarter', 'eighth', 'quarterRest', 'eighth', 'eighth', 'quarter'])
    expect(laidOut.map((e) => e.startBeat)).toEqual([0, 1.5, 2, 3, 3.5, 4])
    expect(laidOut.map((e) => e.endBeat)).toEqual([1.5, 2, 3, 3.5, 4, 5])
    expect(laidOut.map((e) => e.index)).toEqual([0, 1, 2, 3, 4, 5])
    expect(sumBeats(['dottedQuarter', 'eighth', 'dottedQuarter', 'eighth'])).toBe(4)
  })

  it('barStatus 判断小节是否正好填满 4 拍', () => {
    expect(barStatus(['quarter', 'quarter', 'quarter', 'quarter'], '4/4')).toMatchObject({
      total: 4,
      capacity: 4,
      remaining: 0,
      ok: true,
      overflow: false,
    })
    expect(barStatus(['dottedQuarter', 'eighth', 'dottedQuarter', 'eighth'], '4/4').ok).toBe(true)
    const shortBar = barStatus(['quarter', 'quarter', 'quarter'], '4/4')
    expect(shortBar.ok).toBe(false)
    expect(shortBar.remaining).toBe(1)
    const overflow = barStatus(['quarter', 'quarter', 'quarter', 'quarter', 'quarter'], '4/4')
    expect(overflow.ok).toBe(false)
    expect(overflow.overflow).toBe(true)
    expect(overflow.remaining).toBe(-1)
    expect(barStatus(['whole'], '4/4').ok).toBe(true)
    // 3/4 放 4 个四分音符会超出
    expect(barStatus(['quarter', 'quarter', 'quarter', 'quarter'], '3/4').overflow).toBe(true)
    // 6/8 每小节等于 3 个四分音符的时长，6 个八分音符正好
    expect(barStatus(['eighth', 'eighth', 'eighth', 'eighth', 'eighth', 'eighth'], '6/8').ok).toBe(true)
  })

  it('canAppend 判断剩余空间是否放得下下一个时值', () => {
    expect(canAppend([], 'whole', '4/4')).toBe(true)
    expect(canAppend(['quarter', 'quarter', 'quarter'], 'quarter', '4/4')).toBe(true)
    expect(canAppend(['quarter', 'quarter', 'quarter'], 'eighth', '4/4')).toBe(true)
    expect(canAppend(['dottedQuarter', 'dottedQuarter', 'eighth'], 'quarter', '4/4')).toBe(false)
    expect(canAppend(['dottedQuarter', 'dottedQuarter', 'eighth'], 'eighth', '4/4')).toBe(true)
    expect(canAppend(['whole'], 'eighth', '4/4')).toBe(false)
  })

  it('eventIndexAtBeat 找出某个拍点落在哪个事件里', () => {
    const events = ['dottedQuarter', 'eighth', 'dottedQuarter', 'eighth'] as const
    expect(eventIndexAtBeat(events, 0)).toBe(0)
    expect(eventIndexAtBeat(events, 1.4)).toBe(0)
    expect(eventIndexAtBeat(events, 1.5)).toBe(1)
    expect(eventIndexAtBeat(events, 1.9)).toBe(1)
    expect(eventIndexAtBeat(events, 2)).toBe(2)
    expect(eventIndexAtBeat(events, 3.5)).toBe(3)
    expect(eventIndexAtBeat(events, 4)).toBe(-1)
    // 休止符也占位
    expect(eventIndexAtBeat(['quarterRest', 'quarter', 'half'], 0.5)).toBe(0)
    expect(eventIndexAtBeat(['quarterRest', 'quarter', 'half'], 1.2)).toBe(1)
  })
})

describe('常见节奏型', () => {
  it('每个节奏型都正好填满 4/4 拍的一小节，且 id 唯一', () => {
    const ids = RHYTHM_PATTERNS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(RHYTHM_PATTERNS.map((p) => p.id)).toEqual(['quarters', 'eighths', 'dotted', 'syncopation', 'triplet'])
    for (const pattern of RHYTHM_PATTERNS) {
      expect(patternFillsBar(pattern, '4/4'), pattern.id).toBe(true)
    }
    expect(RHYTHM_PATTERNS.length).toBeGreaterThanOrEqual(4)
  })

  it('切分音与三连音的重音下标与事件数量对应', () => {
    const syncopation = getRhythmPattern('syncopation')
    expect(syncopation.events).toEqual(['eighth', 'quarter', 'quarter', 'quarter', 'eighth'])
    expect(syncopation.accentIndexes).toEqual([1, 3])
    const triplet = getRhythmPattern('triplet')
    expect(triplet.events.filter((e) => e === 'tripletEighth')).toHaveLength(3)
    expect(sumBeats(triplet.events)).toBeCloseTo(4, 6)
  })

  it('getRhythmPattern 遇到未知 id 回退到第一个节奏型', () => {
    expect(getRhythmPattern('not-a-pattern').id).toBe('quarters')
    expect(getRhythmPattern(undefined).id).toBe('quarters')
    expect(getRhythmPattern('dotted').id).toBe('dotted')
  })
})
