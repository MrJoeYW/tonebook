import { midiOf } from '../music/pitch'
import { audioEngine, type Timbre } from './engine'
import { playRhythm, rhythmDuration } from './rhythm'
import type { RhythmPatternSpec } from './rhythm'

export interface AudioGroup {
  label: string
  /** 带八度的音名，如 ["C4", "E4", "G4"]；style 为 rhythm 时留空数组 */
  notes: string[]
  /** sequence：依次弹奏；chord：同时弹下；rhythm：按节奏素材播放点击声与音符 */
  style: 'sequence' | 'chord' | 'rhythm'
  /** 依次弹奏时每个音的间隔（毫秒） */
  noteMs?: number
  timbre?: Timbre
  /** 同时弹下时的持续时间（秒） */
  holdSeconds?: number
  /** style 为 rhythm 时的节奏素材 */
  rhythm?: RhythmPatternSpec
}

export interface AudioExample {
  description: string
  groups: AudioGroup[]
}

export interface PlaybackCallbacks {
  onGroup?: (index: number | null) => void
  onEnd?: () => void
}

const GROUP_PAUSE = 0.32

/**
 * 按组播放一组音频示例，返回取消函数。
 * 音频用 Web Audio 精确排程，界面高亮用定时器跟随。
 * 节奏组（style: 'rhythm'）交给 playRhythm 排程，其余组沿用钢琴 / 吉他合成音色。
 */
export function playAudioExample(example: AudioExample, callbacks: PlaybackCallbacks = {}): () => void {
  audioEngine.resume()
  const timers: number[] = []
  const cancels: Array<() => void> = []
  let cursor = 0.06

  example.groups.forEach((group, index) => {
    const startAt = cursor
    timers.push(
      window.setTimeout(() => callbacks.onGroup?.(index), Math.max(0, startAt * 1000)),
    )

    if (group.style === 'rhythm' && group.rhythm) {
      const cancel = playRhythm({ ...group.rhythm, when: startAt })
      cancels.push(cancel)
      cursor = startAt + rhythmDuration(group.rhythm) + GROUP_PAUSE
      return
    }

    const step = (group.noteMs ?? 430) / 1000
    const midis = group.notes.map((n) => midiOf(n))

    if (group.style === 'chord') {
      const hold = group.holdSeconds ?? Math.max(1.05, step * 2.2)
      audioEngine.playChord(midis, {
        when: startAt,
        duration: hold,
        timbre: group.timbre ?? 'piano',
      })
      cursor = startAt + hold + 0.08 + GROUP_PAUSE
    } else {
      audioEngine.playSequence(midis, {
        when: startAt,
        noteDuration: step * 0.82,
        gap: step * 0.18,
        timbre: group.timbre ?? 'piano',
      })
      cursor = startAt + midis.length * step + GROUP_PAUSE
    }
  })

  timers.push(
    window.setTimeout(() => {
      callbacks.onGroup?.(null)
      callbacks.onEnd?.()
    }, Math.max(0, cursor * 1000)),
  )

  return () => {
    timers.forEach((id) => window.clearTimeout(id))
    cancels.forEach((cancel) => cancel())
    audioEngine.stopAll()
  }
}
