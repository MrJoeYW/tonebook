import type { ToolId } from './types'

export interface ToolDef {
  id: ToolId
  number: string
  name: string
  /** 首页等紧凑位置的短名称 */
  short: string
  description: string
  path: string
  cta: string
  tags: string[]
}

export const TOOLS: ToolDef[] = [
  {
    id: 'piano',
    number: '01',
    name: '虚拟钢琴',
    short: '钢琴',
    description: '点击琴键或用电脑键盘弹奏，支持用颜色高亮任意音阶、和弦与音程，并显示音名与唱名。',
    path: '/tools/piano',
    cta: '打开钢琴',
    tags: ['鼠标 / 键盘输入', '音名 · 唱名', '和弦高亮'],
  },
  {
    id: 'fretboard',
    number: '02',
    name: '吉他指板',
    short: '指板',
    description: '标准调弦的 0–12 品指板，按统一角色配色标出音阶与和弦的所有位置，点击任意品位即可听到声音。',
    path: '/tools/fretboard',
    cta: '打开指板',
    tags: ['标准调弦', '音阶 · 和弦', '音名 / 音级切换'],
  },
  {
    id: 'chords',
    number: '03',
    name: '和弦探索器',
    short: '和弦',
    description: '从三和弦到七和弦，切换根音、性质与低音位置，钢琴与指板同步显示每个音的角色。',
    path: '/tools/chords',
    cta: '探索和弦',
    tags: ['三和弦 · 七和弦', '转位', '同步钢琴与指板'],
  },
  {
    id: 'circle',
    number: '04',
    name: '五度圈',
    short: '五度圈',
    description: '点击圆盘切换十二个调，查看调号、关系大小调、音阶与调内和弦，并听听相邻调的区别。',
    path: '/tools/circle',
    cta: '转动五度圈',
    tags: ['调号', '关系大小调', '调内和弦'],
  },
  {
    id: 'ear-training',
    number: '05',
    name: '音程与听音练习',
    short: '听音',
    description: '先在音程对照里点击两个音认识音程，再进入听音练习，随机辨认单音、音程与和弦性质，并记录连对与正确率。',
    path: '/tools/ear-training',
    cta: '开始练习',
    tags: ['音程对照', '单音 · 和弦', '随机出题'],
  },
  {
    id: 'metronome',
    number: '06',
    name: '节拍器',
    short: '节拍器',
    description: '可调速度、拍号与每拍强弱，支持每拍节奏型、Tap Tempo、跟歌对齐、定时与调音器。',
    path: '/tools/metronome',
    cta: '打开节拍器',
    tags: ['BPM · Tap Tempo', '拍号 · 节奏型', '调音器'],
  },
]

export const TOOLS_BY_ID: Record<ToolId, ToolDef> = Object.fromEntries(
  TOOLS.map((tool) => [tool.id, tool]),
) as Record<ToolId, ToolDef>

export function getTool(id: string): ToolDef | undefined {
  return TOOLS.find((tool) => tool.id === id)
}

export function isToolId(id: string): id is ToolId {
  return TOOLS.some((tool) => tool.id === id)
}
