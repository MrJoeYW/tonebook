import { Interval, Scale } from 'tonal'
import { intervalZh } from './intervals'
import type { HarmonySelection, ModeMeta, VoicingNote } from './model'
import { pcOf, prettyNote, spellMidi } from './pitch'
import { makeNoteRole, roleForSemitone, type NoteRole } from './roles'

export type ScaleId =
  | 'major'
  | 'minor'
  | 'majorPentatonic'
  | 'minorPentatonic'
  | 'blues'
  | 'ionian'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'aeolian'
  | 'locrian'

export interface ScaleDef {
  id: ScaleId
  /** tonal 的音阶名称 */
  tonalName: string
  nameZh: string
  shortZh: string
  group: 'core' | 'pentatonic' | 'mode'
}

export const SCALE_DEFS: ScaleDef[] = [
  { id: 'major', tonalName: 'major', nameZh: '大调音阶', shortZh: '大调', group: 'core' },
  { id: 'minor', tonalName: 'minor', nameZh: '自然小调', shortZh: '小调', group: 'core' },
  { id: 'majorPentatonic', tonalName: 'major pentatonic', nameZh: '大调五声音阶', shortZh: '大调五声', group: 'pentatonic' },
  { id: 'minorPentatonic', tonalName: 'minor pentatonic', nameZh: '小调五声音阶', shortZh: '小调五声', group: 'pentatonic' },
  { id: 'blues', tonalName: 'blues', nameZh: '蓝调音阶', shortZh: '蓝调', group: 'pentatonic' },
  { id: 'dorian', tonalName: 'dorian', nameZh: '多利亚调式', shortZh: '多利亚', group: 'mode' },
  { id: 'mixolydian', tonalName: 'mixolydian', nameZh: '混合利底亚调式', shortZh: '混合利底亚', group: 'mode' },
  { id: 'lydian', tonalName: 'lydian', nameZh: '利底亚调式', shortZh: '利底亚', group: 'mode' },
  { id: 'ionian', tonalName: 'ionian', nameZh: '伊奥尼亚调式', shortZh: '伊奥尼亚', group: 'mode' },
  { id: 'phrygian', tonalName: 'phrygian', nameZh: '弗里几亚调式', shortZh: '弗里几亚', group: 'mode' },
  { id: 'aeolian', tonalName: 'aeolian', nameZh: '爱奥利亚调式', shortZh: '爱奥利亚', group: 'mode' },
  { id: 'locrian', tonalName: 'locrian', nameZh: '洛克里亚调式', shortZh: '洛克里亚', group: 'mode' },
]

export const SCALE_MAP: Record<ScaleId, ScaleDef> = Object.fromEntries(
  SCALE_DEFS.map((s) => [s.id, s]),
) as Record<ScaleId, ScaleDef>

export function getScaleDef(id: string): ScaleDef {
  const def = SCALE_MAP[id as ScaleId]
  if (!def) throw new Error(`未知的音阶类型：${id}`)
  return def
}

export const DEGREE_NAMES_MAJOR = ['主音', '上主音', '中音', '下属音', '属音', '下中音', '导音']
export const DEGREE_NAMES_MINOR = ['主音', '上主音', '中音', '下属音', '属音', '下中音', '下主音']

export const MODE_DEFS: ModeMeta[] = [
  {
    index: 0,
    nameZh: '伊奥尼亚',
    english: 'Ionian',
    summary: '与自然大调完全相同，稳定、明亮，是最熟悉的“家”。',
    featureIndex: null,
    parentDegree: 1,
  },
  {
    index: 1,
    nameZh: '多利亚',
    english: 'Dorian',
    summary: '小调色彩，但六级音没有降低，听感比自然小调更开阔。',
    featureIndex: 5,
    parentDegree: 2,
  },
  {
    index: 2,
    nameZh: '弗里几亚',
    english: 'Phrygian',
    summary: '从半音（小二度）开始，带有鲜明的西班牙与异域色彩。',
    featureIndex: 1,
    parentDegree: 3,
  },
  {
    index: 3,
    nameZh: '利底亚',
    english: 'Lydian',
    summary: '四级音升高半音，比大调更轻盈、梦幻。',
    featureIndex: 3,
    parentDegree: 4,
  },
  {
    index: 4,
    nameZh: '混合利底亚',
    english: 'Mixolydian',
    summary: '大调色彩，但七级音降低半音，带民谣与蓝调味道。',
    featureIndex: 6,
    parentDegree: 5,
  },
  {
    index: 5,
    nameZh: '爱奥利亚',
    english: 'Aeolian',
    summary: '就是自然小调，柔和、内省，略带忧郁。',
    featureIndex: null,
    parentDegree: 6,
  },
  {
    index: 6,
    nameZh: '洛克里亚',
    english: 'Locrian',
    summary: '五级音降低半音形成减五度，是所有调式里最不稳定的一个。',
    featureIndex: 4,
    parentDegree: 7,
  },
]

function formatFormula(steps: number[]): string {
  if (steps.every((s) => s === 1 || s === 2)) {
    return steps.map((s) => (s === 2 ? '全' : '半')).join(' · ')
  }
  return `${steps.join(' · ')} 半音`
}

function buildNotesFromScale(
  root: string,
  notes: string[],
  intervals: string[],
  semis: number[],
  options: { tags?: Record<number, string>; degreeNames?: string[] } = {},
): NoteRole[] {
  return notes.map((name, i) => {
    const intervalLabel = i === 0 ? '根音' : intervalZh(intervals[i] ?? Interval.distance(root, name))
    return makeNoteRole({
      name,
      role: roleForSemitone(semis[i]),
      degree: String(i + 1),
      intervalLabel,
      tag: options.tags?.[i],
    })
  })
}

/** 构造音阶选择（大调、自然小调、五声音阶、蓝调、教会调式） */
export function buildScale(root: string, scaleId: ScaleId | string): HarmonySelection {
  const def = getScaleDef(scaleId)
  const scale = Scale.get(`${root} ${def.tonalName}`)
  if (scale.empty || scale.notes.length === 0) {
    throw new Error(`无法构造音阶：${root} ${def.tonalName}`)
  }
  const rootPc = pcOf(root)
  const semis = scale.notes.map((n) => (pcOf(n) - rootPc + 12) % 12)
  const steps = semis.map((s, i) => (i + 1 < semis.length ? semis[i + 1] : 12) - s)

  const isCore = def.id === 'major' || def.id === 'minor'
  let degreeNames: string[] | undefined
  if (def.id === 'major') degreeNames = DEGREE_NAMES_MAJOR
  if (def.id === 'minor') degreeNames = DEGREE_NAMES_MINOR

  const notes = buildNotesFromScale(root, scale.notes, scale.intervals, semis, { degreeNames })
  const symbol =
    def.id === 'major' ? `${prettyNote(root)} 大调` : def.id === 'minor' ? `${prettyNote(root)} 小调` : `${prettyNote(root)} ${def.shortZh}`

  return {
    id: `scale:${root}:${def.id}`,
    kind: 'scale',
    root,
    rootPretty: prettyNote(root),
    label: `${prettyNote(root)} ${def.nameZh}`,
    symbol,
    notes,
    formula: formatFormula(steps),
    degreeNames: isCore ? degreeNames : undefined,
  }
}

/** 以某个大调为父调，构造第 index 级上的教会调式 */
export function buildMode(parentMajor: string, modeIndex: number): HarmonySelection {
  const meta = MODE_DEFS[((modeIndex % 7) + 7) % 7]
  const parent = Scale.get(`${parentMajor} major`)
  if (parent.empty) throw new Error(`无法构造父调：${parentMajor} major`)
  const root = parent.notes[meta.index]
  const scale = Scale.get(`${root} ${meta.english.toLowerCase()}`)
  if (scale.empty) throw new Error(`无法构造调式：${root} ${meta.english}`)

  const rootPc = pcOf(root)
  const semis = scale.notes.map((n) => (pcOf(n) - rootPc + 12) % 12)
  const steps = semis.map((s, i) => (i + 1 < semis.length ? semis[i + 1] : 12) - s)
  const tags: Record<number, string> = {}
  if (meta.featureIndex !== null) tags[meta.featureIndex] = '特征音'

  const notes = buildNotesFromScale(root, scale.notes, scale.intervals, semis, { tags })

  return {
    id: `mode:${parentMajor}:${meta.index}`,
    kind: 'mode',
    root,
    rootPretty: prettyNote(root),
    label: `${prettyNote(root)} ${meta.nameZh}调式`,
    symbol: `${prettyNote(root)} ${meta.english}`,
    notes,
    formula: formatFormula(steps),
    parentKey: parentMajor,
    parentKeyPretty: prettyNote(parentMajor),
    modeMeta: meta,
  }
}

/** 生成音阶的播放排列：上行到高八度，再下行回来 */
export function scaleVoicing(selection: HarmonySelection): VoicingNote[] {
  const rootPc = pcOf(selection.root)
  const baseMidi = 60 + rootPc
  const toVoicing = (note: NoteRole, midi: number): VoicingNote => {
    const withOctave = spellMidi(midi, note.name)
    return { ...note, midi, withOctave, prettyOctave: prettyNote(withOctave) }
  }
  const ascending = selection.notes.map((note, i) =>
    toVoicing(note, baseMidi + ((note.pc - rootPc + 12) % 12) + (i === 0 ? 0 : 0)),
  )
  // 音阶各音按音级类排序后是正确的上行顺序；再补上高八度的根音
  const top = toVoicing(selection.notes[0], baseMidi + 12)
  return [...ascending, top]
}

/** 供播放使用的上下行序列（含八度根音） */
export function scalePlayback(selection: HarmonySelection): { up: VoicingNote[]; down: VoicingNote[]; upDown: VoicingNote[] } {
  const up = scaleVoicing(selection)
  const down = [...up].reverse()
  return { up, down, upDown: [...up, ...down.slice(1)] }
}
