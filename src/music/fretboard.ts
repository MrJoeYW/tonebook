import { midiOf, nameFromMidi, pcOf, prettyMidiName, prettyNote } from './pitch'

export const FRET_COUNT = 12

export interface GuitarString {
  /** 弦号：1 为最细的高音 E 弦，6 为最粗的低音 E 弦 */
  string: number
  open: string
  openMidi: number
  openPc: number
  openPretty: string
  label: string
}

const TUNING: Array<{ string: number; open: string; label: string }> = [
  { string: 1, open: 'E4', label: '第 1 弦 · 高音 E' },
  { string: 2, open: 'B3', label: '第 2 弦 · B' },
  { string: 3, open: 'G3', label: '第 3 弦 · G' },
  { string: 4, open: 'D3', label: '第 4 弦 · D' },
  { string: 5, open: 'A2', label: '第 5 弦 · A' },
  { string: 6, open: 'E2', label: '第 6 弦 · 低音 E' },
]

/** 标准调弦，按指板从上到下（第 1 弦 → 第 6 弦）排列 */
export const GUITAR_STRINGS: GuitarString[] = TUNING.map((s) => ({
  string: s.string,
  open: s.open,
  openMidi: midiOf(s.open),
  openPc: pcOf(s.open),
  openPretty: prettyNote(nameFromMidi(midiOf(s.open), true)),
  label: s.label,
}))

export function stringByNumber(stringNo: number): GuitarString {
  const found = GUITAR_STRINGS.find((s) => s.string === stringNo)
  if (!found) throw new Error(`无效的弦号：${stringNo}`)
  return found
}

export interface FretPosition {
  string: number
  fret: number
  midi: number
  pc: number
  /** 标准音名（升号），如 C#3 */
  name: string
  /** 展示用音名，如 C♯3 */
  pretty: string
  /** 不带八度的标准音名，如 C# */
  pitch: string
  pitchPretty: string
  octave: number
}

/** 某一根弦上某一品的音；fret = 0 表示空弦 */
export function fretPosition(stringNo: number, fret: number): FretPosition {
  const str = stringByNumber(stringNo)
  const f = Math.max(0, Math.min(FRET_COUNT, Math.trunc(fret)))
  const midi = str.openMidi + f
  const name = nameFromMidi(midi)
  const pitch = name.replace(/-?\d+$/, '')
  return {
    string: stringNo,
    fret: f,
    midi,
    pc: ((midi % 12) + 12) % 12,
    name,
    pretty: prettyMidiName(midi),
    pitch,
    pitchPretty: prettyNote(pitch),
    octave: Math.floor(midi / 12) - 1,
  }
}

/** 指板上所有属于给定音级集合的位置（0-12 品） */
export function fretPositionsForPcs(pcs: Iterable<number>, maxFret = FRET_COUNT): FretPosition[] {
  const wanted = new Set<number>()
  for (const pc of pcs) wanted.add(((pc % 12) + 12) % 12)
  const positions: FretPosition[] = []
  for (const str of GUITAR_STRINGS) {
    for (let fret = 0; fret <= maxFret; fret += 1) {
      const pos = fretPosition(str.string, fret)
      if (wanted.has(pos.pc)) positions.push(pos)
    }
  }
  return positions
}

/** 信息面板与测试使用的文案：第 5 弦 · 第 3 品 · C3 */
export function describeFretPosition(pos: FretPosition): string {
  return `第 ${pos.string} 弦 · ${pos.fret === 0 ? '空弦' : `第 ${pos.fret} 品`} · ${pos.pretty}`
}

/**
 * 为某个 MIDI 音寻找最省力的弦位（最小品位）。
 * maxFret 用于给后续升降留出空间。
 */
export function findStringForMidi(midi: number, maxFret = 10): { string: number; fret: number } | null {
  let best: { string: number; fret: number } | null = null
  for (const str of GUITAR_STRINGS) {
    const fret = midi - str.openMidi
    if (fret < 0 || fret > maxFret || fret > FRET_COUNT) continue
    if (!best || fret < best.fret) best = { string: str.string, fret }
  }
  return best
}

export const FRET_MARKERS = [3, 5, 7, 9] as const
export const DOUBLE_FRET_MARKER = 12
