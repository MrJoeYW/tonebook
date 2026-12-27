import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { audioEngine } from '../../audio/engine'
import { useToolSetting } from '../../progress/useToolSetting'
import { selectionFromQuery } from '../../lib/querySelection'
import { frequencyOfMidi, octaveOfMidi, prettyMidiName } from '../../music/pitch'
import type { PianoLabels } from '../Piano'
import { Piano, PIANO_RANGE_TOOL, pianoKeyInfo } from '../Piano'
import type { PianoKeyInfo } from '../Piano'
import { PressButton } from '../PressButton'
import { RoleLegend } from '../RoleLegend'
import { Icon } from '../Icon'

interface PianoSettings {
  labels: PianoLabels
  /** 电脑键盘 A 键对应的八度（3-5），默认 4 */
  baseOctave: number
}

const DEFAULT_PIANO_SETTINGS: PianoSettings = { labels: 'both', baseOctave: 4 }

const LABEL_OPTIONS: Array<{ value: PianoLabels; label: string }> = [
  { value: 'both', label: '音名 + 唱名' },
  { value: 'name', label: '音名' },
  { value: 'solfege', label: '唱名' },
  { value: 'none', label: '不显示' },
]

/** 类似常见在线钢琴的键位：A W S E D F T G Y H U J K */
const KEY_OFFSETS: Array<{ key: string; offset: number; isBlack: boolean }> = [
  { key: 'a', offset: 0, isBlack: false },
  { key: 'w', offset: 1, isBlack: true },
  { key: 's', offset: 2, isBlack: false },
  { key: 'e', offset: 3, isBlack: true },
  { key: 'd', offset: 4, isBlack: false },
  { key: 'f', offset: 5, isBlack: false },
  { key: 't', offset: 6, isBlack: true },
  { key: 'g', offset: 7, isBlack: false },
  { key: 'y', offset: 8, isBlack: true },
  { key: 'h', offset: 9, isBlack: false },
  { key: 'u', offset: 10, isBlack: true },
  { key: 'j', offset: 11, isBlack: false },
  { key: 'k', offset: 12, isBlack: false },
]
const KEY_MAP = new Map(KEY_OFFSETS.map((item) => [item.key, item.offset]))

const MIN_MIDI = 48
const MAX_MIDI = 84

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

/**
 * 工具 01：虚拟钢琴。
 * 支持鼠标点击、电脑键盘弹奏（A W S E D F T G Y H U J K，Z / X 换八度），
 * 并显示最近弹奏的音名、唱名与频率；从课程跳转过来时会保留当前音阶或和弦高亮。
 */
export function PianoTool() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selection = selectionFromQuery(searchParams)
  const [settings, updateSettings] = useToolSetting<PianoSettings>('piano', DEFAULT_PIANO_SETTINGS)
  const labels: PianoLabels = LABEL_OPTIONS.some((o) => o.value === settings.labels) ? settings.labels : 'both'
  const baseOctave = [3, 4, 5].includes(settings.baseOctave) ? settings.baseOctave : 4

  const [lastNote, setLastNote] = useState<PianoKeyInfo | null>(null)
  const [pressed, setPressed] = useState<number[]>([])
  const timersRef = useRef<number[]>([])

  useEffect(
    () => () => {
      timersRef.current.forEach((id) => window.clearTimeout(id))
    },
    [],
  )

  const triggerNote = useCallback((midi: number, hold = false) => {
    if (midi < MIN_MIDI || midi > MAX_MIDI) return
    audioEngine.resume()
    audioEngine.playNote(midi, { duration: 1.35, timbre: 'piano' })
    setLastNote(pianoKeyInfo(midi))
    setPressed((prev) => (prev.includes(midi) ? prev : [...prev, midi]))
    if (!hold) {
      const id = window.setTimeout(() => {
        setPressed((prev) => prev.filter((m) => m !== midi))
      }, 280)
      timersRef.current.push(id)
    }
  }, [])

  useEffect(() => {
    const handleDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      const k = event.key.toLowerCase()
      if (k === 'z') {
        updateSettings({ baseOctave: Math.max(3, baseOctave - 1) })
        return
      }
      if (k === 'x') {
        updateSettings({ baseOctave: Math.min(5, baseOctave + 1) })
        return
      }
      const offset = KEY_MAP.get(k)
      if (offset === undefined) return
      event.preventDefault()
      triggerNote(12 * (baseOctave + 1) + offset, true)
    }
    const handleUp = (event: KeyboardEvent) => {
      const offset = KEY_MAP.get(event.key.toLowerCase())
      if (offset === undefined) return
      const midi = 12 * (baseOctave + 1) + offset
      setPressed((prev) => prev.filter((m) => m !== midi))
    }
    window.addEventListener('keydown', handleDown)
    window.addEventListener('keyup', handleUp)
    return () => {
      window.removeEventListener('keydown', handleDown)
      window.removeEventListener('keyup', handleUp)
    }
  }, [baseOctave, triggerNote, updateSettings])

  const shiftOctave = (delta: number) => {
    updateSettings({ baseOctave: Math.max(3, Math.min(5, baseOctave + delta)) })
  }

  const baseMidi = 12 * (baseOctave + 1)
  const baseLabel = prettyMidiName(baseMidi)

  return (
    <div className="tool-panel piano-tool">
      {selection && (
        <div className="handoff-banner" data-testid="piano-handoff">
          <div className="handoff-banner-main">
            <span className="eyebrow">来自课程的当前选择</span>
            <strong>{selection.label}</strong>
            <div className="handoff-notes">
              {selection.notes.map((note) => (
                <span
                  key={note.name}
                  className="handoff-note"
                  style={{ background: note.soft, color: note.color, borderColor: note.color }}
                >
                  {note.pretty}
                  <small>{note.roleLabel}</small>
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}
          >
            清除高亮
          </button>
        </div>
      )}

      <div className="tool-toolbar">
        <div className="control-group">
          <span className="control-label">琴键文字</span>
          <div className="segmented segmented-sm" role="group" aria-label="选择琴键显示的文字">
            {LABEL_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segment segment-sm ${labels === option.value ? 'is-active' : ''}`}
                aria-pressed={labels === option.value}
                onClick={() => updateSettings({ labels: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="control-group">
          <span className="control-label">中央 C 以下八度范围：C3 – C6</span>
          {selection && <RoleLegend notes={selection.notes} />}
        </div>
      </div>

      <div className="piano-stage">
        <Piano
          range={PIANO_RANGE_TOOL}
          marks={selection?.notes}
          selectedMidis={pressed}
          labels={labels}
          size="lg"
          onKeyClick={(info) => triggerNote(info.midi)}
          ariaLabel="虚拟钢琴，C3 到 C6"
          testId="piano-tool"
        />
        <p className="tool-micro-hint">
          点击琴键，或用电脑键盘弹奏。Tab 聚焦键盘后可用 ← → 移动、Enter 或空格点击。
        </p>
      </div>

      <div className="piano-side-grid">
        <div className="last-note-card" data-testid="piano-last-note" aria-live="polite">
          <span className="last-note-kicker">最近弹奏</span>
          {lastNote ? (
            <div className="last-note-body">
              <strong className="last-note-name">{lastNote.pretty}{octaveOfMidi(lastNote.midi)}</strong>
              <div className="last-note-meta">
                <span>唱名 {lastNote.solfege}</span>
                <span>频率约 {Math.round(frequencyOfMidi(lastNote.midi))} Hz</span>
                <span>{lastNote.isBlack ? '黑键' : '白键'}</span>
              </div>
            </div>
          ) : (
            <p className="last-note-empty">还没有弹奏。点一下琴键，或按键盘上的 A 键试试。</p>
          )}
        </div>

        <div className="kb-map-card">
          <div className="kb-map-head">
            <div>
              <span className="last-note-kicker">电脑键盘</span>
              <p>
                A 当前对应 <strong>{baseLabel}</strong>，K 到高八度的 C。Z / X 降低或升高电脑键盘的八度。
              </p>
            </div>
            <div className="kb-octave-controls">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => shiftOctave(-1)} disabled={baseOctave <= 3}>
                Z · 降八度
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => shiftOctave(1)} disabled={baseOctave >= 5}>
                X · 升八度
              </button>
            </div>
          </div>
          <div className="kb-map" role="group" aria-label="电脑键盘与音名对照">
            {KEY_OFFSETS.map(({ key, offset, isBlack }) => {
              const midi = baseMidi + offset
              const pitch = prettyMidiName(midi).replace(/\d+$/, '')
              const octave = octaveOfMidi(midi)
              const active = pressed.includes(midi)
              return (
                <PressButton
                  key={key}
                  type="button"
                  className={`kb-key ${isBlack ? 'is-black' : ''} ${active ? 'is-down' : ''}`}
                  onPress={() => triggerNote(midi)}
                  aria-label={`电脑键盘 ${key.toUpperCase()}：${pitch}${octave}`}
                  disabled={midi < MIN_MIDI || midi > MAX_MIDI}
                >
                  <kbd>{key.toUpperCase()}</kbd>
                  <span>
                    {pitch}
                    <small>{octave}</small>
                  </span>
                </PressButton>
              )
            })}
          </div>
          <p className="kb-map-foot">
            <Icon name="sparkle" size={13} /> 按住键会持续发声，松开即止；使用键盘操作时不会干扰输入框。
          </p>
        </div>
      </div>
    </div>
  )
}
