export interface ProgressionDef {
  id: string
  name: string
  /** 大调音阶级数 1-7 */
  degrees: number[]
  formula: string
  description: string
}

export const PROGRESSIONS: ProgressionDef[] = [
  {
    id: 'pop',
    name: '流行四和弦',
    degrees: [1, 5, 6, 4],
    formula: 'I–V–vi–IV',
    description: '稳定、张力、小调对比、回归，可以无限循环。',
  },
  {
    id: 'classic',
    name: '经典终止',
    degrees: [1, 4, 5, 1],
    formula: 'I–IV–V–I',
    description: '出发、离开、制造张力，然后回家。',
  },
  {
    id: 'axis',
    name: '小调起手',
    degrees: [6, 4, 1, 5],
    formula: 'vi–IV–I–V',
    description: '从关系小调开始，情绪更内敛。',
  },
  {
    id: 'fifties',
    name: '五零年代进行',
    degrees: [1, 6, 4, 5],
    formula: 'I–vi–IV–V',
    description: '老歌与校园民谣里常见的温柔循环。',
  },
  {
    id: 'ii-V-I',
    name: '爵士入门',
    degrees: [2, 5, 1],
    formula: 'ii–V–I',
    description: '最短的爵士终止：准备、张力、解决。',
  },
]

export const PROGRESSION_KEYS = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb'] as const

export const DEFAULT_PROGRESSION_KEY = 'C'
export const DEFAULT_PROGRESSION_ID = 'pop'

export function getProgression(id: string): ProgressionDef {
  return PROGRESSIONS.find((p) => p.id === id) ?? PROGRESSIONS[0]
}
