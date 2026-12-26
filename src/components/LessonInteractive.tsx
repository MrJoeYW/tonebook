import type { Lesson } from '../content/types'
import { AdvancedLab } from './interactive/AdvancedLab'
import { CircleExplorer } from './interactive/CircleExplorer'
import { IntervalBuilder } from './interactive/IntervalBuilder'
import { MeterLab } from './interactive/MeterLab'
import { NoteFinder } from './interactive/NoteFinder'
import { ProgressionPlayer } from './interactive/ProgressionPlayer'
import { RhythmBarBuilder } from './interactive/RhythmBarBuilder'
import { RhythmPatternLab } from './interactive/RhythmPatternLab'
import { ScaleExplorer } from './interactive/ScaleExplorer'
import { SemitoneLab } from './interactive/SemitoneLab'
import { TriadBuilder } from './interactive/TriadBuilder'

/** 根据课程数据里的 interactive.type 渲染对应的交互组件 */
export function LessonInteractive({ lesson }: { lesson: Lesson }) {
  const lessonId = lesson.id
  switch (lesson.interactive.type) {
    case 'noteFinder':
      return <NoteFinder lessonId={lessonId} />
    case 'semitoneLab':
      return <SemitoneLab lessonId={lessonId} />
    case 'rhythmLab':
      return <RhythmBarBuilder />
    case 'meterLab':
      return <MeterLab />
    case 'rhythmPatternLab':
      return <RhythmPatternLab />
    case 'intervalBuilder':
      return <IntervalBuilder lessonId={lessonId} />
    case 'scaleExplorer':
      return <ScaleExplorer lessonId={lessonId} />
    case 'triadBuilder':
      return <TriadBuilder lessonId={lessonId} />
    case 'progressionPlayer':
      return <ProgressionPlayer lessonId={lessonId} />
    case 'circleExplorer':
      return <CircleExplorer persistKey="lesson-7-circle-explorer" fromLessonId={lessonId} showToolLink />
    case 'advancedLab':
      return <AdvancedLab lessonId={lessonId} />
    default:
      return null
  }
}
