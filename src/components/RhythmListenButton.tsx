import { useEffect, useRef, useState } from 'react'
import { playRhythm } from '../audio/rhythm'
import type { RhythmPatternSpec } from '../audio/rhythm'
import { Icon } from './Icon'

export interface RhythmListenButtonProps {
  audio: RhythmPatternSpec
  label?: string
  size?: 'md' | 'sm'
  testId?: string
}

/**
 * 播放一段节奏素材的按钮（用于听辨题）：点一下播放，再点一下停止。
 * 组件卸载（切到下一题或离开页面）时会自动停止播放。
 */
export function RhythmListenButton({ audio, label = '播放声音', size = 'md', testId }: RhythmListenButtonProps) {
  const [playing, setPlaying] = useState(false)
  const cancelRef = useRef<(() => void) | null>(null)

  useEffect(
    () => () => {
      cancelRef.current?.()
      cancelRef.current = null
    },
    [],
  )

  const toggle = () => {
    if (playing) {
      cancelRef.current?.()
      cancelRef.current = null
      setPlaying(false)
      return
    }
    cancelRef.current?.()
    setPlaying(true)
    cancelRef.current = playRhythm({
      ...audio,
      callbacks: {
        onEnd: () => {
          cancelRef.current = null
          setPlaying(false)
        },
      },
    })
  }

  return (
    <div className="listen">
      <button
        type="button"
        className={`listen-btn listen-btn-solid listen-btn-${size} ${playing ? 'is-playing' : ''}`}
        onClick={toggle}
        aria-pressed={playing}
        data-testid={testId}
      >
        <span className="listen-icon" aria-hidden="true">
          <Icon name={playing ? 'stop' : 'volume'} size={size === 'sm' ? 16 : 18} />
        </span>
        <span>{playing ? '停止播放' : label}</span>
      </button>
    </div>
  )
}
