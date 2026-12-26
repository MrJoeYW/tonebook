import { pcOf, prettyNote, solfegeOf } from './pitch'

/** 统一的音级角色：根音、三度、五度、七度、扩展音、非和弦音 */
export type DegreeRole = 'root' | 'third' | 'fifth' | 'seventh' | 'extension' | 'nonChord'

export interface RoleMeta {
  /** 中文标签 */
  label: string
  /** 指板 / 紧凑标签 */
  short: string
  /** 主色（用作圆点填充、文字、边框） */
  color: string
  /** 浅色底（用作钢琴键高亮、标签底色） */
  soft: string
  /** 主色背景上的文字颜色 */
  onColor: string
}

/** 全站唯一的角色配色表，钢琴、指板、和弦卡片与五度圈共用 */
export const ROLE_META: Record<DegreeRole, RoleMeta> = {
  root: { label: '根音', short: 'R', color: '#C2410C', soft: '#FFE4D1', onColor: '#FFF8F1' },
  third: { label: '三度', short: '3', color: '#BE185D', soft: '#FFE0EB', onColor: '#FFF7FA' },
  fifth: { label: '五度', short: '5', color: '#1D5FBF', soft: '#DCE9FF', onColor: '#F5F9FF' },
  seventh: { label: '七度', short: '7', color: '#5B36C4', soft: '#E9E2FF', onColor: '#F8F5FF' },
  extension: { label: '扩展音', short: 'X', color: '#0A7E63', soft: '#D6F3EA', onColor: '#F2FCF8' },
  nonChord: { label: '非和弦音', short: '·', color: '#7A6F63', soft: '#ECE5DA', onColor: '#FFFDF8' },
}

export const ROLE_ORDER: DegreeRole[] = ['root', 'third', 'fifth', 'seventh', 'extension', 'nonChord']

export interface NoteRole {
  /** 音级 0-11（C = 0） */
  pc: number
  /** 拼写音名，如 Eb */
  name: string
  /** 展示用音名，如 E♭ */
  pretty: string
  /** 字母唱名：Do / 降Mi */
  solfege: string
  role: DegreeRole
  roleLabel: string
  /** 和弦内用 R/3/5/7，音阶内用 1-7 */
  degree: string
  /** 音程名称：根音 / 大三度 / 纯五度 / 小七度 */
  intervalLabel: string
  chordTone: boolean
  color: string
  soft: string
  onColor: string
  /** 可选标签，如调式的“特征音” */
  tag?: string
}

export interface MakeNoteRoleInput {
  name: string
  role: DegreeRole
  degree: string
  intervalLabel: string
  tag?: string
  /** 覆盖角色默认颜色（用于音程教学的分类颜色） */
  color?: string
  soft?: string
  onColor?: string
  roleLabel?: string
  chordTone?: boolean
}

/** 构造统一的音级条目，钢琴、指板、卡片都消费这个结构 */
export function makeNoteRole(input: MakeNoteRoleInput): NoteRole {
  const meta = ROLE_META[input.role]
  return {
    pc: pcOf(input.name),
    name: input.name,
    pretty: prettyNote(input.name),
    solfege: solfegeOf(input.name),
    role: input.role,
    roleLabel: input.roleLabel ?? meta.label,
    degree: input.degree,
    intervalLabel: input.intervalLabel,
    chordTone: input.chordTone ?? input.role !== 'nonChord',
    color: input.color ?? meta.color,
    soft: input.soft ?? meta.soft,
    onColor: input.onColor ?? meta.onColor,
    tag: input.tag,
  }
}

/** 根据与根音的半音距离推断角色（用于音阶与调式） */
export function roleForSemitone(semitones: number): DegreeRole {
  const s = ((semitones % 12) + 12) % 12
  if (s === 0) return 'root'
  if (s === 3 || s === 4) return 'third'
  if (s === 7) return 'fifth'
  if (s === 6 || s === 8) return 'extension'
  if (s === 10 || s === 11) return 'seventh'
  return 'nonChord'
}
