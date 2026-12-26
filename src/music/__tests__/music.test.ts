import { describe, expect, it } from 'vitest'
import { Interval } from 'tonal'
import {
  CIRCLE_MAJORS,
  CIRCLE_SLOTS,
  buildChord,
  buildChordInversion,
  buildDiatonicChords,
  buildMinorDiatonicChords,
  buildMode,
  buildNoteSelection,
  buildScale,
  describeFretPosition,
  findStringForMidi,
  fretPosition,
  fretPositionsForPcs,
  intervalBetweenNotes,
  intervalFromSemitones,
  keyInfo,
  neighborKeys,
  prettyNote,
  scalePlayback,
} from '../index'

describe('统一乐理引擎 · 和弦', () => {
  it('C 大三和弦必须得到 C、E、G，并带有根音 / 三度 / 五度角色', () => {
    const chord = buildChord('C', 'major')
    expect(chord.notes.map((n) => n.name)).toEqual(['C', 'E', 'G'])
    expect(chord.notes.map((n) => n.role)).toEqual(['root', 'third', 'fifth'])
    expect(chord.notes.map((n) => n.intervalLabel)).toEqual(['根音', '大三度', '纯五度'])
    expect(chord.symbol).toBe('C')
    expect(chord.label).toBe('C 大三和弦')
    // 同一组音在钢琴与吉他上都是同一个音级类集合
    expect(chord.notes.map((n) => n.pc)).toEqual([0, 4, 7])
  })

  it('A 小三和弦必须得到 A、C、E', () => {
    const chord = buildChord('A', 'minor')
    expect(chord.notes.map((n) => n.name)).toEqual(['A', 'C', 'E'])
    expect(chord.notes.map((n) => n.role)).toEqual(['root', 'third', 'fifth'])
    expect(chord.notes[1].intervalLabel).toBe('小三度')
    expect(chord.symbol).toBe('Am')
    expect(chord.label).toBe('A 小三和弦')
  })

  it('大三度和小三度的半音数量正确（tonal 与本站音程表一致）', () => {
    expect(Interval.semitones('3M')).toBe(4)
    expect(Interval.semitones('3m')).toBe(3)
    expect(Interval.get('5P').semitones).toBe(7)
    expect(intervalFromSemitones(4)?.nameZh).toBe('大三度')
    expect(intervalFromSemitones(3)?.nameZh).toBe('小三度')
    expect(intervalFromSemitones(7)?.nameZh).toBe('纯五度')
    expect(intervalFromSemitones(12)?.nameZh).toBe('纯八度')

    const major = buildChord('C', 'major')
    const minor = buildChord('C', 'minor')
    expect(major.notes[1].intervalLabel).toBe('大三度')
    expect(minor.notes[1].name).toBe('Eb')
    expect(minor.notes[1].intervalLabel).toBe('小三度')
    expect(minor.notes[1].pc - minor.notes[0].pc).toBe(3)
    expect(major.notes[1].pc - major.notes[0].pc).toBe(4)
  })

  it('音程计算：C4 → G4 是纯五度，C4 → D4 是大二度', () => {
    const fifth = intervalBetweenNotes('C4', 'G4')
    expect(fifth.semitones).toBe(7)
    expect(fifth.info?.nameZh).toBe('纯五度')
    const second = intervalBetweenNotes('D4', 'C4')
    expect(second.semitones).toBe(2)
    expect(second.info?.nameZh).toBe('大二度')
    expect(second.low).toBe(60)
  })

  it('七和弦构成正确：Cmaj7、C7、Cm7、Cm7b5', () => {
    expect(buildChord('C', 'maj7').notes.map((n) => n.name)).toEqual(['C', 'E', 'G', 'B'])
    expect(buildChord('C', 'dom7').notes.map((n) => n.name)).toEqual(['C', 'E', 'G', 'Bb'])
    expect(buildChord('C', 'm7').notes.map((n) => n.name)).toEqual(['C', 'Eb', 'G', 'Bb'])
    expect(buildChord('C', 'm7b5').notes.map((n) => n.name)).toEqual(['C', 'Eb', 'Gb', 'Bb'])
    expect(buildChord('C', 'maj7').notes.map((n) => n.role)).toEqual(['root', 'third', 'fifth', 'seventh'])
  })

  it('转位后根音、低音与构成音区分正确', () => {
    const rootPos = buildChordInversion('C', 'maj7', 0)
    const first = buildChordInversion('C', 'maj7', 1)
    const second = buildChordInversion('C', 'maj7', 2)
    const third = buildChordInversion('C', 'maj7', 3)

    // 构成音（按根音排列）始终不变
    for (const chord of [rootPos, first, second, third]) {
      expect(chord.notes.map((n) => n.name)).toEqual(['C', 'E', 'G', 'B'])
      expect(chord.root).toBe('C')
      expect(chord.symbol).toBe('Cmaj7')
    }

    // 低音与转位名称依次变化
    expect(rootPos.bass?.name).toBe('C')
    expect(rootPos.bass?.inversionLabel).toBe('原位')
    expect(first.bass?.name).toBe('E')
    expect(first.bass?.role).toBe('third')
    expect(first.bass?.inversionLabel).toBe('第一转位')
    expect(first.slashSymbol).toBe('Cmaj7/E')
    expect(first.label).toContain('第一转位')
    expect(second.bass?.name).toBe('G')
    expect(second.bass?.inversionLabel).toBe('第二转位')
    expect(third.bass?.name).toBe('B')
    expect(third.bass?.role).toBe('seventh')
    expect(third.bass?.inversionLabel).toBe('第三转位')

    // 实际排列（MIDI）
    expect(rootPos.voicing?.map((v) => v.midi)).toEqual([60, 64, 67, 71])
    expect(first.voicing?.map((v) => v.midi)).toEqual([64, 67, 71, 72])
    expect(second.voicing?.map((v) => v.midi)).toEqual([67, 71, 72, 76])
    expect(third.voicing?.map((v) => v.midi)).toEqual([71, 72, 76, 79])
    expect(first.voicing?.[0].midi).toBe(Math.min(...(first.voicing ?? []).map((v) => v.midi)))
  })

  it('三和弦只有三个低音位置，越界转位自动收敛到最后一个', () => {
    const inv = buildChordInversion('C', 'major', 5)
    expect(inv.bass?.inversion).toBe(2)
    expect(inv.bass?.name).toBe('G')
    expect(inv.slashSymbol).toBe('C/G')
  })
})

describe('统一乐理引擎 · 音阶、级数与调式', () => {
  it('C 大调与 A 自然小调的音名、公式与角色正确', () => {
    const cMajor = buildScale('C', 'major')
    expect(cMajor.notes.map((n) => n.name)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B'])
    expect(cMajor.formula).toBe('全 · 全 · 半 · 全 · 全 · 全 · 半')
    expect(cMajor.notes.map((n) => n.role)).toEqual(['root', 'nonChord', 'third', 'nonChord', 'fifth', 'nonChord', 'seventh'])
    expect(cMajor.degreeNames?.[0]).toBe('主音')
    expect(cMajor.degreeNames?.[4]).toBe('属音')
    expect(cMajor.notes[4].intervalLabel).toBe('纯五度')

    const aMinor = buildScale('A', 'minor')
    expect(aMinor.notes.map((n) => n.name)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
    expect(aMinor.formula).toBe('全 · 半 · 全 · 全 · 半 · 全 · 全')
    expect(aMinor.notes.map((n) => n.pc).sort((a, b) => a - b)).toEqual(cMajor.notes.map((n) => n.pc).sort((a, b) => a - b))
    expect(aMinor.notes[2].role).toBe('third')
    expect(aMinor.degreeNames?.[6]).toBe('下主音')
  })

  it('D 大调使用 F♯ 与 C♯', () => {
    const dMajor = buildScale('D', 'major')
    expect(dMajor.notes.map((n) => n.name)).toEqual(['D', 'E', 'F#', 'G', 'A', 'B', 'C#'])
    expect(dMajor.notes[2].pretty).toBe('F♯')
  })

  it('调内三和弦：C 大调 I ii iii IV V vi vii°，G 大调 I–V–vi–IV', () => {
    const c = buildDiatonicChords('C')
    expect(c.map((ch) => ch.symbol)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'])
    expect(c.map((ch) => ch.roman)).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'])

    const g = buildDiatonicChords('G')
    expect([1, 5, 6, 4].map((d) => g[d - 1].symbol)).toEqual(['G', 'D', 'Em', 'C'])

    const cMinor = buildMinorDiatonicChords('C')
    expect(cMinor.map((ch) => ch.symbol)).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G'])
    expect(cMinor.map((ch) => ch.roman)).toEqual(['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'])
  })

  it('调式来自 C 大调的不同级，特征音标注正确', () => {
    const dorian = buildMode('C', 1)
    expect(dorian.root).toBe('D')
    expect(dorian.label).toBe('D 多利亚调式')
    expect(dorian.notes.map((n) => n.name)).toEqual(['D', 'E', 'F', 'G', 'A', 'B', 'C'])
    expect(dorian.notes[5].tag).toBe('特征音')
    expect(dorian.notes[5].name).toBe('B')
    expect(dorian.parentKey).toBe('C')

    const mixolydian = buildMode('C', 4)
    expect(mixolydian.root).toBe('G')
    expect(mixolydian.notes[6].tag).toBe('特征音')
    expect(mixolydian.notes[6].name).toBe('F')

    const lydian = buildMode('C', 3)
    expect(lydian.root).toBe('F')
    expect(lydian.notes[3].tag).toBe('特征音')
    expect(lydian.notes[3].intervalLabel).toBe('增四度')
  })

  it('音阶播放序列包含高八度根音并可上下行', () => {
    const cMajor = buildScale('C', 'major')
    const playback = scalePlayback(cMajor)
    expect(playback.up.map((v) => v.withOctave)).toEqual(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'])
    expect(playback.down.map((v) => v.withOctave)).toEqual(['C5', 'B4', 'A4', 'G4', 'F4', 'E4', 'D4', 'C4'])
    expect(playback.upDown).toHaveLength(15)
  })
})

describe('五度圈', () => {
  it('顺时针是上行纯五度（G），逆时针是上行纯四度（F）', () => {
    expect(CIRCLE_MAJORS).toEqual(['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'])
    expect(CIRCLE_SLOTS).toHaveLength(12)
    expect(CIRCLE_SLOTS[6].majorLabel).toBe('F♯/G♭')

    const c = neighborKeys('C')
    expect(c.clockwise.major).toBe('G')
    expect(c.clockwise.fifths).toBe(1)
    expect(c.counterClockwise.major).toBe('F')
    expect(c.counterClockwise.fifths).toBe(-1)

    // 每一步 +1 五度
    expect(neighborKeys('G').clockwise.major).toBe('D')
    expect(neighborKeys('F').clockwise.major).toBe('C')
    expect(neighborKeys('F').counterClockwise.major).toBe('Bb')
    // 升降交界处
    expect(neighborKeys('F#').clockwise.major).toBe('Db')
    expect(neighborKeys('F#').counterClockwise.major).toBe('B')
    expect(neighborKeys('Gb').clockwise.major).toBe('Db')
    expect(neighborKeys('Gb').counterClockwise.major).toBe('B')
  })

  it('调号数量与顺序正确', () => {
    expect(keyInfo('C').signatureZh).toBe('无升降号')
    expect(keyInfo('G').signatureZh).toBe('1 个升号（F♯）')
    expect(keyInfo('D').signatureZh).toBe('2 个升号（F♯、C♯）')
    expect(keyInfo('A').accidentals).toEqual(['F#', 'C#', 'G#'])
    expect(keyInfo('F').signatureZh).toBe('1 个降号（B♭）')
    expect(keyInfo('Eb').signatureZh).toBe('3 个降号（B♭、E♭、A♭）')
    expect(keyInfo('Db').accidentalCount).toBe(5)
    expect(keyInfo('F#').accidentalCount).toBe(6)
    expect(keyInfo('Gb').accidentalCount).toBe(6)
    expect(keyInfo('F#').enharmonic).toBe('Gb')
    expect(keyInfo('G').minorLabel).toBe('E 小调')
    expect(keyInfo('G').minorSymbol).toBe('Em')
    expect(keyInfo('Eb').index).toBe(9)
  })
})

describe('吉他指板与单音', () => {
  it('标准调弦与品位换算正确', () => {
    expect(fretPosition(6, 0).name).toBe('E2')
    expect(fretPosition(1, 0).name).toBe('E4')
    expect(fretPosition(5, 3).name).toBe('C3')
    expect(fretPosition(5, 3).midi).toBe(48)
    expect(fretPosition(6, 12).name).toBe('E3')
    expect(describeFretPosition(fretPosition(5, 3))).toBe('第 5 弦 · 第 3 品 · C3')
    expect(describeFretPosition(fretPosition(6, 0))).toBe('第 6 弦 · 空弦 · E2')
  })

  it('同一组和弦音在指板上能找到所有对应位置', () => {
    const chord = buildChord('C', 'major')
    const positions = fretPositionsForPcs(chord.notes.map((n) => n.pc))
    // C 大三和弦在 0-12 品内：C 6 个、E 8 个、G 7 个位置
    expect(positions.filter((p) => p.pc === 0)).toHaveLength(6)
    expect(positions.filter((p) => p.pc === 4)).toHaveLength(8)
    expect(positions.filter((p) => p.pc === 7)).toHaveLength(7)
    expect(positions.some((p) => p.string === 5 && p.fret === 3)).toBe(true)
    expect(positions.every((p) => [0, 4, 7].includes(p.pc))).toBe(true)
  })

  it('为单音寻找省力的弦位', () => {
    expect(findStringForMidi(60)).toEqual({ string: 2, fret: 1 })
    expect(findStringForMidi(64)).toEqual({ string: 1, fret: 0 })
    expect(findStringForMidi(48)).toEqual({ string: 5, fret: 3 })
  })

  it('单音选择模型与拼写', () => {
    const note = buildNoteSelection('C4')
    expect(note.notes[0].name).toBe('C')
    expect(note.notes[0].role).toBe('root')
    expect(note.symbol).toBe('C4')
    const black = buildNoteSelection('C#4')
    expect(black.notes[0].pretty).toBe('C♯')
    expect(prettyNote('Eb')).toBe('E♭')
  })
})
