import { Chord, Interval } from 'tonal'
import { intervalZh } from './intervals'
import type {
  BassInfo,
  ChordQualityDef,
  ChordQualityId,
  HarmonySelection,
  VoicingNote,
} from './model'
import { pcOf, prettyNote, spellMidi } from './pitch'
import { makeNoteRole, type NoteRole } from './roles'

export const CHORD_QUALITIES: ChordQualityDef[] = [
  {
    id: 'major',
    tonalType: 'maj',
    nameZh: '大三和弦',
    suffix: '',
    group: 'triad',
    formula: '根音 + 大三度 + 小三度',
    roles: ['root', 'third', 'fifth'],
    degrees: ['R', '3', '5'],
    summary: '明亮、稳定，是大调里最常听到的主和弦色彩。',
  },
  {
    id: 'minor',
    tonalType: 'm',
    nameZh: '小三和弦',
    suffix: 'm',
    group: 'triad',
    formula: '根音 + 小三度 + 大三度',
    roles: ['root', 'third', 'fifth'],
    degrees: ['R', '3', '5'],
    summary: '柔和、略带忧郁，与大三和弦只差三度音的半音位置。',
  },
  {
    id: 'dim',
    tonalType: 'dim',
    nameZh: '减三和弦',
    suffix: 'dim',
    group: 'triad',
    formula: '根音 + 小三度 + 小三度',
    roles: ['root', 'third', 'fifth'],
    degrees: ['R', '3', '5'],
    summary: '两个小三度叠在一起，听感紧张，常出现在导音级上。',
  },
  {
    id: 'aug',
    tonalType: 'aug',
    nameZh: '增三和弦',
    suffix: 'aug',
    group: 'triad',
    formula: '根音 + 大三度 + 大三度',
    roles: ['root', 'third', 'fifth'],
    degrees: ['R', '3', '5'],
    summary: '两个大三度叠在一起，色彩悬浮、不稳定。',
  },
  {
    id: 'maj7',
    tonalType: 'maj7',
    nameZh: '大七和弦',
    suffix: 'maj7',
    group: 'seventh',
    formula: '根音 + 大三度 + 小三度 + 大三度',
    roles: ['root', 'third', 'fifth', 'seventh'],
    degrees: ['R', '3', '5', '7'],
    summary: '在大三和弦上加入大七度音，通透而带一点梦幻感。',
  },
  {
    id: 'm7',
    tonalType: 'm7',
    nameZh: '小七和弦',
    suffix: 'm7',
    group: 'seventh',
    formula: '根音 + 小三度 + 大三度 + 小三度',
    roles: ['root', 'third', 'fifth', 'seventh'],
    degrees: ['R', '3', '5', '7'],
    summary: '在小三和弦上加入小七度音，温和、松弛。',
  },
  {
    id: 'dom7',
    tonalType: '7',
    nameZh: '属七和弦',
    suffix: '7',
    group: 'seventh',
    formula: '根音 + 大三度 + 小三度 + 小三度',
    roles: ['root', 'third', 'fifth', 'seventh'],
    degrees: ['R', '3', '5', '7'],
    summary: '大三和弦加小七度音，张力强，强烈地想回到主和弦。',
  },
  {
    id: 'm7b5',
    tonalType: 'm7b5',
    nameZh: '半减七和弦',
    suffix: 'm7b5',
    group: 'seventh',
    formula: '根音 + 小三度 + 小三度 + 大三度',
    roles: ['root', 'third', 'fifth', 'seventh'],
    degrees: ['R', '3', '5', '7'],
    summary: '小三和弦加小七度、并把五度音降低半音，常出现在小调的 ii 级。',
  },
]

export const CHORD_QUALITY_MAP: Record<ChordQualityId, ChordQualityDef> = Object.fromEntries(
  CHORD_QUALITIES.map((q) => [q.id, q]),
) as Record<ChordQualityId, ChordQualityDef>

export function getChordQuality(id: string): ChordQualityDef {
  const def = CHORD_QUALITY_MAP[id as ChordQualityId]
  if (!def) throw new Error(`未知的和弦性质：${id}`)
  return def
}

export const INVERSION_LABELS = ['原位', '第一转位', '第二转位', '第三转位'] as const

/** 让原位和弦落在 C4 附近的舒适音区 */
export function chordBaseMidi(root: string): number {
  const midi = 60 + pcOf(root)
  return midi > 67 ? midi - 12 : midi
}

function toVoicingNote(note: NoteRole, midi: number): VoicingNote {
  const withOctave = spellMidi(midi, note.name)
  return {
    ...note,
    midi,
    withOctave,
    prettyOctave: prettyNote(withOctave),
  }
}

function bassFromNote(note: NoteRole, inversion: number): BassInfo {
  return {
    pc: note.pc,
    name: note.name,
    pretty: note.pretty,
    role: note.role,
    roleLabel: note.roleLabel,
    degree: note.degree,
    intervalLabel: note.intervalLabel,
    inversion,
    inversionLabel: INVERSION_LABELS[inversion] ?? INVERSION_LABELS[0],
  }
}

/**
 * 按根音与性质构造和弦（原位）。
 * 音的拼写、音程来自 tonal，角色与配色来自统一数据模型。
 */
export function buildChord(root: string, qualityId: ChordQualityId | string): HarmonySelection {
  const def = getChordQuality(qualityId)
  const chord = Chord.getChord(def.tonalType, root)
  if (chord.empty || chord.notes.length !== def.roles.length) {
    throw new Error(`无法构造和弦：${root} ${qualityId}`)
  }

  const notes: NoteRole[] = chord.notes.map((name, i) =>
    makeNoteRole({
      name,
      role: def.roles[i],
      degree: def.degrees[i],
      intervalLabel: i === 0 ? '根音' : intervalZh(chord.intervals[i]),
    }),
  )

  const baseMidi = chordBaseMidi(root)
  const voicing: VoicingNote[] = notes.map((note, i) => {
    const semitones = Interval.get(chord.intervals[i]).semitones
    return toVoicingNote(note, baseMidi + semitones)
  })

  const symbol = `${prettyNote(root)}${def.suffix}`
  return {
    id: `chord:${root}:${def.id}`,
    kind: 'chord',
    root,
    rootPretty: prettyNote(root),
    label: `${prettyNote(root)} ${def.nameZh}`,
    symbol,
    notes,
    bass: bassFromNote(notes[0], 0),
    voicing,
    qualityId: def.id,
    description: def.summary,
  }
}

/**
 * 构造指定转位的和弦。
 * 根音（决定和弦名称）不变，低音变成对应转位的和弦音。
 */
export function buildChordInversion(
  root: string,
  qualityId: ChordQualityId | string,
  inversion: number,
): HarmonySelection {
  const base = buildChord(root, qualityId)
  const count = base.notes.length
  const inv = Math.max(0, Math.min(count - 1, Math.trunc(inversion)))
  if (inv === 0 || !base.voicing) return base

  const voicing: VoicingNote[] = []
  for (let j = 0; j < count; j += 1) {
    const src = (inv + j) % count
    const original = base.voicing[src]
    const midi = original.midi + (src < inv ? 12 : 0)
    voicing.push(toVoicingNote(base.notes[src], midi))
  }

  const bassNote = base.notes[inv]
  const inversionLabel = INVERSION_LABELS[inv]
  return {
    ...base,
    id: `${base.id}:inv${inv}`,
    bass: bassFromNote(bassNote, inv),
    voicing,
    slashSymbol: `${base.symbol}/${prettyNote(bassNote.name)}`,
    label: `${base.label}（${inversionLabel}）`,
    description: `${inversionLabel}：低音是${bassNote.roleLabel === '根音' ? '根音' : bassNote.roleLabel + '音'} ${prettyNote(bassNote.name)}，但根音仍是 ${prettyNote(root)}，所以和弦名称不变。`,
  }
}

/** 播放用的原位 MIDI 列表 */
export function chordMidis(root: string, qualityId: ChordQualityId | string, inversion = 0): number[] {
  return (buildChordInversion(root, qualityId, inversion).voicing ?? []).map((v) => v.midi)
}

export function inversionName(inversion: number): string {
  return INVERSION_LABELS[inversion] ?? INVERSION_LABELS[0]
}
