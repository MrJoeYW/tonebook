import { Note } from 'tonal'

/** 十二个半音，以 C 为 0，使用升号拼写 */
export const SHARP_NAMES = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
] as const

/** 十二个半音，使用降号拼写 */
export const FLAT_NAMES = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
] as const

export const SOLFEGE_BY_LETTER: Record<string, string> = {
  C: 'Do',
  D: 'Re',
  E: 'Mi',
  F: 'Fa',
  G: 'Sol',
  A: 'La',
  B: 'Si',
}

/** 把 C# / Eb 转成更易读的 C♯ / E♭ */
export function prettyNote(name: string): string {
  return name.replace(/([A-G])#/g, '$1♯').replace(/([A-G])b/g, '$1♭')
}

/** 字母唱名：C → Do，Eb → 降Mi，F# → 升Fa */
export function solfegeOf(name: string): string {
  const letter = name[0]?.toUpperCase() ?? ''
  const accidental = name.slice(1)
  const prefix =
    accidental === '#' ? '升' : accidental === 'b' ? '降' : accidental === '##' ? '重升' : accidental === 'bb' ? '重降' : ''
  return `${prefix}${SOLFEGE_BY_LETTER[letter] ?? ''}`
}

/** 音级类 0-11（C = 0），参数可以带八度，如 "Eb4" */
export function pcOf(name: string): number {
  const chroma = Note.chroma(name)
  if (typeof chroma !== 'number' || Number.isNaN(chroma)) {
    throw new Error(`无法识别的音名：${name}`)
  }
  return chroma
}

/** 带八度的音名转 MIDI，如 C4 → 60 */
export function midiOf(nameWithOctave: string): number {
  const midi = Note.midi(nameWithOctave)
  if (midi === null || Number.isNaN(midi)) {
    throw new Error(`无法识别的音名：${nameWithOctave}`)
  }
  return midi
}

export function octaveOfMidi(midi: number): number {
  return Math.floor(midi / 12) - 1
}

/** MIDI 转标准音名（默认升号拼写） */
export function nameFromMidi(midi: number, preferFlats = false): string {
  const names = preferFlats ? FLAT_NAMES : SHARP_NAMES
  const pc = ((midi % 12) + 12) % 12
  return `${names[pc]}${octaveOfMidi(midi)}`
}

export function prettyMidiName(midi: number, preferFlats = false): string {
  return prettyNote(nameFromMidi(midi, preferFlats))
}

/**
 * 按照指定的拼写给 MIDI 音加上正确的八度。
 * 例如 midi 59 + 拼写 "Cb" → "Cb4"（而不是 Cb3）。
 */
export function spellMidi(midi: number, pitchName: string): string {
  let octave = octaveOfMidi(midi)
  for (let i = 0; i < 4; i += 1) {
    const candidate = Note.midi(`${pitchName}${octave}`)
    if (candidate === null) break
    if (candidate === midi) return `${pitchName}${octave}`
    octave += candidate < midi ? 1 : -1
  }
  return `${pitchName}${octaveOfMidi(midi)}`
}

/** 十二平均律频率，A4 = 440Hz */
export function frequencyOfMidi(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

/** 生成包含首尾的 MIDI 区间 */
export function midiRange(fromMidi: number, toMidi: number): number[] {
  const result: number[] = []
  const step = fromMidi <= toMidi ? 1 : -1
  for (let m = fromMidi; step > 0 ? m <= toMidi : m >= toMidi; m += step) {
    result.push(m)
  }
  return result
}

/** 把带升降号的唱名/音名统一成 ASCII 查询参数的安全形式 */
export function isBlackKey(midi: number): boolean {
  return [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12)
}
