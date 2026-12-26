import { useEffect, useRef, useState } from 'react'
import type { AudioExample } from '../audio/playExample'
import { playAudioExample } from '../audio/playExample'
import { Icon } from './Icon'

interface ActivePlayback {
  token: symbol
  reset: () => void
}

let activePlayback: ActivePlayback | null = null

function stopActivePlayback(): void {
  if (!activePlayback) return
  const current = activePlayback
  activePlayback = null
  current.reset()
}

export interface ListenButtonProps {
  example: AudioExample
  /** 按钮文字，默认“听一听” */
  label?: string
  /** 是否在按钮下方显示说明 / 正在播放的组标签 */
  showDescription?: boolean
  size?: 'md' | 'sm'
  appearance?: 'solid' | 'outline'
  className?: string
}

/**
 * “听一听”按钮：播放课程或交互区的音频示例，同一时间只播放一组。
 * 播放过程中会逐组高亮当前正在响的示例标签。
 */
export function ListenButton({
  example,
  label = '听一听',
  showDescription = true,
  size = 'md',
  appearance = 'solid',
  className,
}: ListenButtonProps) {
  const [playing, setPlaying] = useState(false)
  const [activeGroup, setActiveGroup] = useState<number | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)
  const tokenRef = useRef<symbol | null>(null)
  const exampleKey = JSON.stringify(example)

  // 示例内容改变时停掉旧播放
  useEffect(() => {
    const token = tokenRef.current
    if (token && activePlayback?.token === token) {
      stopActivePlayback()
    } else if (token && cleanupRef.current) {
      cleanupRef.current()
    }
    // 仅当示例内容变化时触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exampleKey])

  useEffect(
    () => () => {
      const token = tokenRef.current
      if (token && activePlayback?.token === token) stopActivePlayback()
      else cleanupRef.current?.()
    },
    [],
  )

  const handleClick = () => {
    if (playing) {
      const token = tokenRef.current
      if (token && activePlayback?.token === token) stopActivePlayback()
      else {
        cleanupRef.current?.()
        cleanupRef.current = null
        tokenRef.current = null
        setPlaying(false)
        setActiveGroup(null)
      }
      return
    }
    stopActivePlayback()
    const token = Symbol('listen')
    tokenRef.current = token
    setPlaying(true)
    setActiveGroup(null)
    const reset = () => {
      cleanupRef.current?.()
      cleanupRef.current = null
      if (tokenRef.current === token) tokenRef.current = null
      setPlaying(false)
      setActiveGroup(null)
    }
    const cancel = playAudioExample(example, {
      onGroup: (index) => setActiveGroup(index),
      onEnd: () => {
        if (activePlayback?.token === token) activePlayback = null
        cleanupRef.current = null
        if (tokenRef.current === token) tokenRef.current = null
        setPlaying(false)
        setActiveGroup(null)
      },
    })
    cleanupRef.current = cancel
    activePlayback = { token, reset: () => { cancel(); reset() } }
  }

  const caption =
    activeGroup !== null && example.groups[activeGroup]
      ? `正在播放：${example.groups[activeGroup].label}`
      : example.description

  return (
    <div className={`listen ${className ?? ''}`}>
      <button
        type="button"
        className={`listen-btn listen-btn-${appearance} listen-btn-${size} ${playing ? 'is-playing' : ''}`}
        onClick={handleClick}
        aria-pressed={playing}
      >
        <span className="listen-icon" aria-hidden="true">
          <Icon name={playing ? 'stop' : 'volume'} size={size === 'sm' ? 16 : 18} />
        </span>
        <span>{playing ? '停止播放' : label}</span>
      </button>
      {showDescription && (
        <p className={`listen-caption ${activeGroup !== null ? 'is-active' : ''}`} aria-live="polite">
          {caption}
        </p>
      )}
    </div>
  )
}
