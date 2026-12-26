import { midiOf, prettyMidiName } from './pitch'

/** 音程名称对照（与 tonal 的音程缩写对应） */
export const INTERVAL_ZH: Record<string, string> = {
  '1P': '纯一度',
  '2m': '小二度',
  '2M': '大二度',
  '2A': '增二度',
  '3m': '小三度',
  '3M': '大三度',
  '3A': '增三度',
  '4P': '纯四度',
  '4A': '增四度',
  '5d': '减五度',
  '5P': '纯五度',
  '5A': '增五度',
  '6m': '小六度',
  '6M': '大六度',
  '7m': '小七度',
  '7M': '大七度',
  '8P': '纯八度',
}

export function intervalZh(code: string): string {
  return INTERVAL_ZH[code] ?? code
}

export interface IntervalInfo {
  /** 半音数量 1-12 */
  semitones: number
  /** 中文名称，如 大三度 */
  nameZh: string
  /** 度数名称，如 三度 */
  familyZh: string
  /** 数字度数 2-8 */
  number: number
  /** 全站统一的“音程家族”颜色 */
  color: string
  soft: string
  onColor: string
}

interface IntervalSpec {
  semitones: number
  nameZh: string
  familyZh: string
  number: number
}

const INTERVAL_SPECS: IntervalSpec[] = [
  { semitones: 1, nameZh: '小二度', familyZh: '二度', number: 2 },
  { semitones: 2, nameZh: '大二度', familyZh: '二度', number: 2 },
  { semitones: 3, nameZh: '小三度', familyZh: '三度', number: 3 },
  { semitones: 4, nameZh: '大三度', familyZh: '三度', number: 3 },
  { semitones: 5, nameZh: '纯四度', familyZh: '四度', number: 4 },
  { semitones: 6, nameZh: '三全音（增四度 / 减五度）', familyZh: '四度 / 五度', number: 4 },
  { semitones: 7, nameZh: '纯五度', familyZh: '五度', number: 5 },
  { semitones: 8, nameZh: '小六度', familyZh: '六度', number: 6 },
  { semitones: 9, nameZh: '大六度', familyZh: '六度', number: 6 },
  { semitones: 10, nameZh: '小七度', familyZh: '七度', number: 7 },
  { semitones: 11, nameZh: '大七度', familyZh: '七度', number: 7 },
  { semitones: 12, nameZh: '纯八度', familyZh: '八度', number: 8 },
]

const FAMILY_COLORS: Record<string, { color: string; soft: string; onColor: string }> = {
  二度: { color: '#2B8A3E', soft: '#DDF2E2', onColor: '#F6FCF7' },
  三度: { color: '#BE185D', soft: '#FFE0EB', onColor: '#FFF7FA' },
  四度: { color: '#5B36C4', soft: '#E9E2FF', onColor: '#F8F5FF' },
  五度: { color: '#1D5FBF', soft: '#DCE9FF', onColor: '#F5F9FF' },
  六度: { color: '#0A7E63', soft: '#D6F3EA', onColor: '#F2FCF8' },
  七度: { color: '#0B7285', soft: '#D6EFF3', onColor: '#F2FBFD' },
  八度: { color: '#C2410C', soft: '#FFE4D1', onColor: '#FFF8F1' },
}

/** 从半音数得到音程信息；不在这张表内返回 null */
export function intervalFromSemitones(semitones: number): IntervalInfo | null {
  const spec = INTERVAL_SPECS.find((item) => item.semitones === semitones)
  if (!spec) return null
  const palette = FAMILY_COLORS[spec.familyZh] ?? FAMILY_COLORS['四度']
  return { ...spec, ...palette }
}

/** 课上重点讲解的六个音程 */
export const LESSON_INTERVALS = [2, 3, 4, 5, 7, 12] as const

/** 计算两个音之间的音程（自动把较低的音作为下方音） */
export function intervalBetween(midiA: number, midiB: number) {
  const low = Math.min(midiA, midiB)
  const high = Math.max(midiA, midiB)
  const semitones = high - low
  return {
    low,
    high,
    semitones,
    lowName: prettyMidiName(low),
    highName: prettyMidiName(high),
    info: intervalFromSemitones(semitones),
  }
}

/** 用名称指定两个音并求音程 */
export function intervalBetweenNotes(noteA: string, noteB: string) {
  return intervalBetween(midiOf(noteA), midiOf(noteB))
}
