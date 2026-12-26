import type { ComponentType } from 'react'
import type { AudioExample } from '../audio/playExample'
import type { UnlockRule } from '../progress/logic'

export type AnimationType =
  | 'noteNames'
  | 'semitone'
  | 'interval'
  | 'scale'
  | 'triad'
  | 'progression'
  | 'circle'
  | 'seventh'

export type InteractiveType =
  | 'noteFinder'
  | 'semitoneLab'
  | 'intervalBuilder'
  | 'scaleExplorer'
  | 'triadBuilder'
  | 'progressionPlayer'
  | 'circleExplorer'
  | 'advancedLab'

export type ToolId = 'piano' | 'fretboard' | 'chords' | 'circle' | 'ear-training'

export interface ChoiceQuestion {
  id: string
  type: 'choice'
  prompt: string
  options: string[]
  /** 正确选项下标 */
  answer: number
  explanation: string
}

export interface PianoKeyQuestion {
  id: string
  type: 'piano'
  prompt: string
  /** 正确答案的音级类 0-11 */
  targetPc: number
  /** 正确答案的拼写（ASCII，用于键盘高亮），如 Eb */
  targetName: string
  /** 复习时显示的答案文字，如 "E♭（降Mi）" */
  targetLabel: string
  explanation: string
}

export type QuizQuestion = ChoiceQuestion | PianoKeyQuestion

export interface LessonMeta {
  /** 课程编号，如 lesson-1 */
  id: string
  slug: string
  number: number
  /** 所属模块：准备篇 / 旋律篇 / 和弦篇 / 进阶篇 */
  module: string
  moduleEn: string
  title: string
  subtitle: string
  summary: string
  /** 前置课程 id */
  prerequisites: string[]
  difficulty: '入门' | '基础' | '进阶'
  durationMin: number
  objectives: string[]
  keywords: string[]
  /** 动画类型 */
  animation: { type: AnimationType; caption: string }
  /** 音频示例 */
  audioExample: AudioExample
  /** 交互区域类型 */
  interactive: {
    type: InteractiveType
    title: string
    description: string
    /** 可打开的工具页 */
    tool: ToolId
    toolLabel: string
  }
  /** 小练习 3-5 题 */
  quiz: QuizQuestion[]
  /** 解锁条件 */
  unlock: UnlockRule
  /** 课后动手任务 */
  task: string
  taskHint?: string
  /** 复习标签 */
  reviewTags: string[]
}

export type MdxComponentMap = Record<string, ComponentType<Record<string, unknown>>>

export interface Lesson extends LessonMeta {
  /** MDX 正文组件 */
  Content: ComponentType<{ components?: MdxComponentMap }>
}

export interface ModuleGroup {
  name: string
  nameEn: string
  description: string
  lessons: Lesson[]
}
