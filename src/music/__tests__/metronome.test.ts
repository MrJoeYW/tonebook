import { describe, expect, it } from 'vitest'
import {
  BEAT_RHYTHMS,
  BEAT_RHYTHM_BY_ID,
  BEAT_TYPE_CYCLE,
  BEAT_TYPE_META,
  DEFAULT_METRONOME_CONFIG,
  DEFAULT_METRONOME_SETTINGS,
  METRONOME_BPM_MAX,
  METRONOME_BPM_MIN,
  METRONOME_PRESET_LIMIT,
  METRONOME_TIMBRES,
  QUICK_METERS,
  SUBDIVISIONS,
  TapTempoTracker,
  clampBeats,
  clampBpm,
  configFromSettings,
  defaultBeatPattern,
  deletePreset,
  describeMeter,
  formatTimerRemaining,
  getSubdivision,
  isBeatRhythmId,
  isBeatType,
  isMetronomeTimbre,
  isSubdivisionId,
  meterLabel,
  metronomeBeatSeconds,
  nextBeatType,
  noteValueName,
  normalizeMetronomeConfig,
  normalizeMetronomeSettings,
  presetSummary,
  resizeBeatRhythms,
  resizeBeatTypes,
  resolveBeatPattern,
  tempoMarking,
  timbreLabel,
  upsertPreset,
} from '../metronome'

describe('节拍器 BPM 与速度术语', () => {
  it('BPM 限制在 10–300 并取整，非法值回退默认 120', () => {
    expect(clampBpm(120)).toBe(120)
    expect(clampBpm(120.4)).toBe(120)
    expect(clampBpm(5)).toBe(METRONOME_BPM_MIN)
    expect(clampBpm(999)).toBe(METRONOME_BPM_MAX)
    expect(clampBpm(Number.NaN)).toBe(120)
    expect(clampBpm(60)).toBe(60)
  })

  it('每拍秒数与速度术语阈值', () => {
    expect(metronomeBeatSeconds(60)).toBe(1)
    expect(metronomeBeatSeconds(120)).toBe(0.5)
    expect(metronomeBeatSeconds(240)).toBe(0.25)
    expect(tempoMarking(39)).toEqual({ italian: 'Grave', zh: '庄板' })
    expect(tempoMarking(40)).toEqual({ italian: 'Largo', zh: '广板' })
    expect(tempoMarking(75)).toEqual({ italian: 'Adagio', zh: '柔板' })
    expect(tempoMarking(107)).toEqual({ italian: 'Andante', zh: '行板' })
    expect(tempoMarking(119)).toEqual({ italian: 'Moderato', zh: '中板' })
    expect(tempoMarking(167)).toEqual({ italian: 'Allegro', zh: '快板' })
    expect(tempoMarking(199)).toEqual({ italian: 'Presto', zh: '急板' })
    expect(tempoMarking(200)).toEqual({ italian: 'Prestissimo', zh: '最急板' })
  })
})

describe('Tap Tempo', () => {
  it('单次点按只预备，第二次开始给出平均 BPM，第三次锁定', () => {
    const tracker = new TapTempoTracker()
    expect(tracker.registerTap(1000)).toMatchObject({ state: 'primed', bpm: null, sampleCount: 1 })
    expect(tracker.registerTap(1500)).toMatchObject({ state: 'collecting', bpm: 120, sampleCount: 2 })
    expect(tracker.registerTap(2000)).toMatchObject({ state: 'locked', bpm: 120, sampleCount: 3 })
    expect(tracker.sampleCount).toBe(3)
  })

  it('忽略异常间隔；连续两次异常间隔一致时视为快速变速并切换', () => {
    const tracker = new TapTempoTracker()
    tracker.registerTap(0)
    tracker.registerTap(500)
    tracker.registerTap(1000)
    // 300ms 间隔与平均 500ms 相差 40% → 异常，不计入
    expect(tracker.registerTap(1300)).toMatchObject({ state: 'outlier', bpm: null, sampleCount: 3 })
    // 回到正常间隔仍锁定在 120
    expect(tracker.registerTap(1800)).toMatchObject({ state: 'locked', bpm: 120 })
    // 快速变速到 700ms 间隔：第一次异常，第二次同样间隔才采纳
    expect(tracker.registerTap(2500)).toMatchObject({ state: 'outlier', bpm: null })
    const switched = tracker.registerTap(3200)
    expect(switched.state).toBe('collecting')
    expect(switched.bpm).toBe(86)
    for (const time of [3900, 4600]) {
      const update = tracker.registerTap(time)
      expect(update).toMatchObject({ state: 'locked', bpm: 86 })
    }
  })

  it('负间隔或零间隔视为异常，不改变已有结果', () => {
    const tracker = new TapTempoTracker()
    tracker.registerTap(1000)
    expect(tracker.registerTap(1000)).toMatchObject({ state: 'outlier', bpm: null })
  })

  it('超过 2 秒没有点按会重新开始', () => {
    const tracker = new TapTempoTracker()
    tracker.registerTap(0)
    tracker.registerTap(500)
    expect(tracker.registerTap(1000)).toMatchObject({ state: 'locked', bpm: 120 })
    expect(tracker.registerTap(3500)).toMatchObject({ state: 'primed', bpm: null, sampleCount: 1 })
    expect(tracker.registerTap(4000)).toMatchObject({ state: 'collecting', bpm: 120 })
  })

  it('滑动窗口只保留最近若干次间隔，并支持 reset', () => {
    const tracker = new TapTempoTracker({ windowSize: 2 })
    tracker.registerTap(0)
    tracker.registerTap(500)
    tracker.registerTap(1000)
    expect(tracker.registerTap(1500).sampleCount).toBe(2)
    tracker.reset()
    expect(tracker.sampleCount).toBe(0)
    expect(tracker.registerTap(5000)).toMatchObject({ state: 'primed', sampleCount: 1 })
  })
})

describe('每拍强弱', () => {
  it('循环顺序与原版一致：弱 → 次强 → 重音 → 休止 → 弱', () => {
    expect(BEAT_TYPE_CYCLE).toEqual(['light', 'secondary', 'accent', 'rest'])
    expect(nextBeatType('light')).toBe('secondary')
    expect(nextBeatType('secondary')).toBe('accent')
    expect(nextBeatType('accent')).toBe('rest')
    expect(nextBeatType('rest')).toBe('light')
    expect(isBeatType('accent')).toBe(true)
    expect(isBeatType('silent')).toBe(false)
    expect(BEAT_TYPE_META.accent.label).toBe('重音')
    expect(BEAT_TYPE_META.rest.hint).toContain('静音')
  })
})

describe('拍号、默认强弱规律与增删拍', () => {
  it('常用拍号的默认强弱符合节奏篇的规律', () => {
    expect(defaultBeatPattern(4, 4)).toEqual(['accent', 'light', 'secondary', 'light'])
    expect(defaultBeatPattern(3, 4)).toEqual(['accent', 'light', 'light'])
    expect(defaultBeatPattern(2, 4)).toEqual(['accent', 'light'])
    expect(defaultBeatPattern(5, 4)).toEqual(['accent', 'light', 'light', 'secondary', 'light'])
    expect(defaultBeatPattern(6, 8)).toEqual(['accent', 'light', 'light', 'secondary', 'light', 'light'])
    // 自定义拍号：第一拍重音，其余弱拍
    expect(defaultBeatPattern(7, 8)).toEqual(['accent', 'light', 'light', 'light', 'light', 'light', 'light'])
    expect(defaultBeatPattern(4, 8)).toEqual(['accent', 'light', 'light', 'light'])
  })

  it('改拍数时保留已有的强弱与节奏型，新拍补默认值', () => {
    expect(resizeBeatTypes(['accent', 'rest', 'secondary'], 5)).toEqual(['accent', 'rest', 'secondary', 'light', 'light'])
    expect(resizeBeatTypes(['accent', 'rest', 'secondary', 'light'], 2)).toEqual(['accent', 'rest'])
    expect(resizeBeatTypes([], 3)).toEqual(['accent', 'light', 'light'])
    expect(resizeBeatRhythms(['eighthPair', 'quarter', 'eighthTriplet'], 5)).toEqual([
      'eighthPair',
      'quarter',
      'eighthTriplet',
      'quarter',
      'quarter',
    ])
    expect(resizeBeatRhythms(['eighthPair', 'quarter'], 1)).toEqual(['eighthPair'])
    expect(clampBeats(0)).toBe(1)
    expect(clampBeats(99)).toBe(16)
    expect(clampBeats(Number.NaN)).toBe(4)
  })

  it('拍号标签、音符名称与说明文案', () => {
    expect(QUICK_METERS.map((m) => m.label)).toEqual(['2/4', '3/4', '4/4', '5/4', '6/8'])
    expect(meterLabel(6, 8)).toBe('6/8')
    expect(noteValueName(4)).toBe('四分音符')
    expect(noteValueName(32)).toBe('三十二分音符')
    expect(describeMeter(4, 4)).toContain('强 · 弱 · 次强 · 弱')
    expect(describeMeter(6, 8)).toContain('3+3')
    expect(describeMeter(5, 4)).toContain('3+2')
    expect(describeMeter(7, 8)).toContain('以八分音符为一拍')
  })
})

describe('全局细分与每拍节奏型', () => {
  it('十一种全局细分的发声格子正确', () => {
    expect(SUBDIVISIONS).toHaveLength(11)
    const map = Object.fromEntries(SUBDIVISIONS.map((s) => [s.id, s.pattern]))
    expect(map.quarter).toMatchObject({ slots: 1, sounding: [true] })
    expect(map.eighth).toMatchObject({ slots: 2, sounding: [true, true] })
    expect(map.sixteenth).toMatchObject({ slots: 4, sounding: [true, true, true, true] })
    expect(map.triplet).toMatchObject({ slots: 3, sounding: [true, true, true], triplet: true })
    expect(map.sixteenthTriplet).toMatchObject({ slots: 6, sounding: [true, true, true, true, true, true], triplet: true })
    expect(map.eighthTwoSixteenth).toMatchObject({ slots: 4, sounding: [true, false, true, true] })
    expect(map.twoSixteenthEighth).toMatchObject({ slots: 4, sounding: [true, true, true, false] })
    expect(map.dottedEighthSixteenth).toMatchObject({ slots: 4, sounding: [true, false, false, true] })
    expect(map.sixteenthDottedEighth).toMatchObject({ slots: 4, sounding: [true, true, false, false] })
    expect(map.sixteenthEighthSixteenth).toMatchObject({ slots: 4, sounding: [true, true, false, true] })
    expect(map.swingEighth).toMatchObject({ slots: 3, sounding: [true, false, true], triplet: true })
    expect(isSubdivisionId('triplet')).toBe(true)
    expect(isSubdivisionId('swingEighth')).toBe(true)
    expect(isSubdivisionId('unknown')).toBe(false)
    expect(getSubdivision('triplet').label).toBe('三连音')
  })

  it('十种每拍节奏型；四分音符拍跟随全局细分', () => {
    expect(BEAT_RHYTHMS).toHaveLength(10)
    expect(BEAT_RHYTHMS.map((r) => r.id)).toEqual([
      'quarter',
      'eighthPair',
      'eighthTriplet',
      'sixteenthFour',
      'dottedEighthSixteenth',
      'sixteenthDottedEighth',
      'eighthTwoSixteenth',
      'twoSixteenthEighth',
      'sixteenthEighthSixteenth',
      'sixteenthTriplet',
    ])
    expect(resolveBeatPattern('quarter', 'triplet')).toMatchObject({ slots: 3, triplet: true })
    expect(resolveBeatPattern('quarter', 'quarter')).toMatchObject({ slots: 1 })
    expect(resolveBeatPattern('eighthPair', 'triplet')).toMatchObject({ slots: 2, sounding: [true, true] })
    expect(resolveBeatPattern('eighthTriplet', 'quarter')).toMatchObject({ slots: 3, triplet: true })
    expect(resolveBeatPattern('dottedEighthSixteenth', 'quarter')).toMatchObject({
      slots: 4,
      sounding: [true, false, false, true],
    })
    expect(resolveBeatPattern('sixteenthDottedEighth', 'quarter')).toMatchObject({
      slots: 4,
      sounding: [true, true, false, false],
    })
    expect(resolveBeatPattern('eighthTwoSixteenth', 'quarter')).toMatchObject({
      slots: 4,
      sounding: [true, false, true, true],
    })
    expect(resolveBeatPattern('twoSixteenthEighth', 'quarter')).toMatchObject({
      slots: 4,
      sounding: [true, true, true, false],
    })
    expect(resolveBeatPattern('sixteenthEighthSixteenth', 'quarter')).toMatchObject({
      slots: 4,
      sounding: [true, true, false, true],
    })
    expect(resolveBeatPattern('sixteenthTriplet', 'quarter')).toMatchObject({
      slots: 6,
      triplet: true,
    })
    expect(BEAT_RHYTHM_BY_ID.quarter.description).toBe('跟随全局细分')
    expect(isBeatRhythmId('eighthPair')).toBe(true)
    expect(isBeatRhythmId('whole')).toBe(false)
  })

  it('八种合成音色（含四种架子鼓音色）', () => {
    expect(METRONOME_TIMBRES.map((t) => t.id)).toEqual([
      'accent',
      'wood',
      'mechanical',
      'electronic',
      'kick',
      'snare',
      'hihat',
      'ride',
    ])
    expect(timbreLabel('wood')).toBe('木质')
    expect(timbreLabel('kick')).toBe('底鼓')
    expect(timbreLabel('snare')).toBe('军鼓')
    expect(timbreLabel('hihat')).toBe('踩镲')
    expect(timbreLabel('ride')).toBe('叮叮镲')
    expect(isMetronomeTimbre('electronic')).toBe(true)
    expect(isMetronomeTimbre('snare')).toBe(true)
    expect(isMetronomeTimbre('bells')).toBe(false)
  })
})

describe('设置清洗与预设', () => {
  it('默认设置：4/4、120 BPM、重音-弱-次强-弱、清脆与木质（次强沿用木质）', () => {
    expect(DEFAULT_METRONOME_SETTINGS).toMatchObject({
      bpm: 120,
      beats: 4,
      noteValue: 4,
      beatTypes: ['accent', 'light', 'secondary', 'light'],
      subdivision: 'quarter',
      accentSound: 'accent',
      secondarySound: 'wood',
      regularSound: 'wood',
      accentVibrate: true,
      timerEnabled: false,
      timerMinutes: 5,
      presets: [],
    })
    expect(DEFAULT_METRONOME_CONFIG.beatRhythms).toEqual(['quarter', 'quarter', 'quarter', 'quarter'])
  })

  it('旧设置里没有次强音色时沿用常规音色，显式设置的次强音色会被保留', () => {
    expect(normalizeMetronomeConfig({ accentSound: 'kick', regularSound: 'mechanical' })).toMatchObject({
      accentSound: 'kick',
      secondarySound: 'mechanical',
      regularSound: 'mechanical',
    })
    expect(
      normalizeMetronomeConfig({ accentSound: 'kick', secondarySound: 'snare', regularSound: 'hihat' }),
    ).toMatchObject({ accentSound: 'kick', secondarySound: 'snare', regularSound: 'hihat' })
    expect(normalizeMetronomeConfig({ secondarySound: 'bogus', regularSound: 'electronic' }).secondarySound).toBe(
      'electronic',
    )
  })

  it('清洗脏数据：非法字段回退默认值，数组按拍数补齐或截断', () => {
    expect(normalizeMetronomeConfig(null)).toMatchObject({
      bpm: 120,
      beats: 4,
      noteValue: 4,
      beatTypes: ['accent', 'light', 'secondary', 'light'],
    })
    const cleaned = normalizeMetronomeConfig({
      bpm: 9999,
      beats: 3,
      noteValue: 8,
      beatTypes: ['accent', 'bogus'],
      beatRhythms: ['eighthPair', 'not-a-rhythm', 'eighthTriplet', 'sixteenthFour'],
      subdivision: 'nope',
      accentSound: 'bells',
      secondarySound: 'bells',
      regularSound: 'wood',
      accentVibrate: 'yes',
      timerEnabled: true,
      timerMinutes: 0.2,
    })
    expect(cleaned.bpm).toBe(300)
    expect(cleaned.beats).toBe(3)
    expect(cleaned.noteValue).toBe(8)
    expect(cleaned.beatTypes).toEqual(['accent', 'light', 'light'])
    expect(cleaned.beatRhythms).toEqual(['eighthPair', 'quarter', 'eighthTriplet'])
    expect(cleaned.subdivision).toBe('quarter')
    expect(cleaned.accentSound).toBe('accent')
    expect(cleaned.secondarySound).toBe('wood')
    expect(cleaned.regularSound).toBe('wood')
    expect(cleaned.accentVibrate).toBe(true)
    expect(cleaned.timerEnabled).toBe(true)
    expect(cleaned.timerMinutes).toBe(1)

    const huge = normalizeMetronomeConfig({ beats: 99 })
    expect(huge.beats).toBe(16)
    expect(huge.beatTypes).toHaveLength(16)
    expect(huge.beatTypes[0]).toBe('accent')
    expect(huge.beatRhythms).toHaveLength(16)
  })

  it('清洗预设列表：跳过无效项、限制数量、去重 id 并规范化内部配置', () => {
    const raw = {
      bpm: 90,
      presets: [
        { id: 'a', name: '慢速音阶', savedAt: 123, config: { bpm: 60, beats: 2, noteValue: 4 } },
        { id: 'a', name: '同名不同 id 冲突', config: { bpm: 80 } },
        { id: 'b', name: '   ', config: { bpm: 80 } },
        'not-an-object',
        ...Array.from({ length: 30 }, (_, i) => ({ id: `x${i}`, name: `方案 ${i}`, config: { bpm: 100 } })),
      ],
    }
    const settings = normalizeMetronomeSettings(raw)
    expect(settings.bpm).toBe(90)
    expect(settings.presets).toHaveLength(METRONOME_PRESET_LIMIT)
    expect(settings.presets[0]).toMatchObject({ name: '慢速音阶', savedAt: 123 })
    expect(settings.presets[0].config.bpm).toBe(60)
    expect(settings.presets[0].config.beatTypes).toEqual(['accent', 'light'])
    expect(new Set(settings.presets.map((p) => p.id)).size).toBe(settings.presets.length)
    expect(settings.presets.some((p) => p.name === '方案 17')).toBe(true)
    expect(settings.presets.some((p) => p.name === '方案 18')).toBe(false) // 超过 20 个的部分被截掉
  })

  it('保存预设：新预设排在最前，空名称自动生成，同名覆盖，最多 20 个', () => {
    let presets: ReturnType<typeof upsertPreset>['presets'] = []
    const config = configFromSettings({ ...DEFAULT_METRONOME_SETTINGS, bpm: 96 })
    const first = upsertPreset(presets, '  练习一  ', config, 1000)
    expect(first.preset?.name).toBe('练习一')
    expect(first.replaced).toBe(false)
    presets = first.presets
    expect(presets).toHaveLength(1)

    const fallback = upsertPreset(presets, '   ', config, 2000)
    expect(fallback.preset?.name).toBe('4/4 · 96 BPM')
    presets = fallback.presets
    expect(presets[0].name).toBe('4/4 · 96 BPM')

    const updated = upsertPreset(presets, '练习一', { ...config, bpm: 150 }, 3000)
    expect(updated.replaced).toBe(true)
    expect(updated.preset?.id).toBe(first.preset?.id)
    expect(updated.presets).toHaveLength(2)
    expect(updated.presets.find((p) => p.name === '练习一')?.config.bpm).toBe(150)

    for (let i = 0; i < METRONOME_PRESET_LIMIT - 2; i += 1) {
      presets = upsertPreset(presets, `方案 ${i}`, config, 4000 + i).presets
    }
    expect(presets).toHaveLength(METRONOME_PRESET_LIMIT)
    const overflow = upsertPreset(presets, '超出上限', config, 9999)
    expect(overflow.limitReached).toBe(true)
    expect(overflow.preset).toBeNull()
    expect(overflow.presets).toHaveLength(METRONOME_PRESET_LIMIT)

    const removed = deletePreset(presets, presets[0].id)
    expect(removed).toHaveLength(METRONOME_PRESET_LIMIT - 1)
  })

  it('configFromSettings 只拷贝配置字段，预设摘要含拍号、速度、音色与定时', () => {
    const config = configFromSettings({ ...DEFAULT_METRONOME_SETTINGS, bpm: 88, timerEnabled: true, timerMinutes: 15 })
    expect(config).not.toHaveProperty('presets')
    config.beatTypes[0] = 'rest'
    expect(DEFAULT_METRONOME_SETTINGS.beatTypes[0]).toBe('accent')
    expect(presetSummary(config)).toBe('4/4 · 88 BPM · 清脆 / 木质 · 定时 15 分钟')
    expect(presetSummary({ ...config, timerEnabled: false })).toBe('4/4 · 88 BPM · 清脆 / 木质')
    expect(presetSummary({ ...config, timerEnabled: false, secondarySound: 'snare' })).toBe(
      '4/4 · 88 BPM · 清脆 / 军鼓 / 木质',
    )
  })

  it('倒计时格式化', () => {
    expect(formatTimerRemaining(0)).toBe('00:00')
    expect(formatTimerRemaining(-5)).toBe('00:00')
    expect(formatTimerRemaining(61)).toBe('01:01')
    expect(formatTimerRemaining(4.2)).toBe('00:05')
    expect(formatTimerRemaining(3599)).toBe('59:59')
    expect(formatTimerRemaining(3600)).toBe('60:00')
  })
})
