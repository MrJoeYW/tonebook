import type { CSSProperties } from 'react'
import { audioEngine } from '../../audio/engine'
import type { AudioExample } from '../../audio/playExample'
import { CHORD_QUALITY_MAP, buildChord } from '../../music/chords'
import { ROOT_CHOICES, prettyNote } from '../../music'
import { usePersistentState } from '../../lib/hooks'
import { HarmonyBoard } from '../HarmonyBoard'
import { ListenButton } from '../ListenButton'
import { OpenInToolButton } from '../OpenInToolButton'
import { PressButton } from '../PressButton'

type TriadQuality = 'major' | 'minor'

interface TriadState {
  root: string
  quality: TriadQuality
}

const PRESETS: Array<{ label: string; root: string; quality: TriadQuality; hint: string }> = [
  { label: 'C', root: 'C', quality: 'major', hint: 'C 大三和弦' },
  { label: 'G', root: 'G', quality: 'major', hint: 'G 大三和弦' },
  { label: 'Am', root: 'A', quality: 'minor', hint: 'A 小三和弦' },
  { label: 'F', root: 'F', quality: 'major', hint: 'F 大三和弦' },
  { label: 'Dm', root: 'D', quality: 'minor', hint: 'D 小三和弦' },
  { label: 'Em', root: 'E', quality: 'minor', hint: 'E 小三和弦' },
]

function sanitize(value: TriadState): TriadState {
  const root = (ROOT_CHOICES as readonly string[]).includes(value?.root) ? value.root : 'C'
  const quality: TriadQuality = value?.quality === 'minor' ? 'minor' : 'major'
  return { root, quality }
}

/**
 * 第 5 课交互：搭建大三 / 小三和弦。
 * 钢琴显示音名、指板显示音级（R / 3 / 5），两者都由同一份 selection.notes 驱动。
 */
export function TriadBuilder({ lessonId }: { lessonId?: string }) {
  const [raw, setState] = usePersistentState<TriadState>('lesson-5-triad-builder', { root: 'C', quality: 'major' })
  const { root, quality } = sanitize(raw)
  const selection = buildChord(root, quality)
  const def = CHORD_QUALITY_MAP[selection.qualityId ?? 'major']
  const voicing = selection.voicing ?? []

  const example: AudioExample = {
    description: `先拆开弹，再同时弹：${selection.label}`,
    groups: [
      { label: `拆开弹：${voicing.map((v) => v.prettyOctave).join(' – ')}`, notes: voicing.map((v) => v.withOctave), style: 'sequence', noteMs: 430 },
      { label: '同时弹：三个音一起响', notes: voicing.map((v) => v.withOctave), style: 'chord', holdSeconds: 1.6 },
    ],
  }

  return (
    <div className="interactive interactive-triad">
      <div className="explorer-controls">
        <div className="control-group">
          <span className="control-label">和弦性质</span>
          <div className="segmented" role="group" aria-label="选择和弦性质">
            <button
              type="button"
              className={`segment ${quality === 'major' ? 'is-active' : ''}`}
              aria-pressed={quality === 'major'}
              onClick={() => setState({ root, quality: 'major' })}
            >
              大三和弦
            </button>
            <button
              type="button"
              className={`segment ${quality === 'minor' ? 'is-active' : ''}`}
              aria-pressed={quality === 'minor'}
              onClick={() => setState({ root, quality: 'minor' })}
            >
              小三和弦
            </button>
          </div>
        </div>
        <div className="control-group control-group-grow">
          <span className="control-label">根音</span>
          <div className="chip-row" role="group" aria-label="选择根音">
            {ROOT_CHOICES.map((r) => (
              <button
                key={r}
                type="button"
                className={`note-choice ${r === root ? 'is-active' : ''}`}
                aria-pressed={r === root}
                onClick={() => setState({ root: r, quality })}
                data-testid={`triad-root-${r}`}
              >
                {prettyNote(r)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="preset-row">
        <span className="control-label">快捷尝试</span>
        <div className="chip-row">
          {PRESETS.map((preset) => {
            const active = preset.root === root && preset.quality === quality
            return (
              <button
                key={preset.label}
                type="button"
                className={`preset-chip ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                title={preset.hint}
                onClick={() => setState({ root: preset.root, quality: preset.quality })}
                data-testid={`triad-preset-${preset.label}`}
              >
                {prettyNote(preset.label)}
              </button>
            )
          })}
        </div>
      </div>

      <div className="triad-head">
        <div className="triad-title">
          <span className="triad-symbol">{selection.symbol}</span>
          <div>
            <h3>{selection.label}</h3>
            <p>{def.summary}</p>
          </div>
        </div>
        <ListenButton example={example} label="听这个和弦" size="sm" showDescription={false} />
      </div>

      <div className="triad-equation" aria-label="和弦构成">
        <span className="equation-label">构成</span>
        {selection.notes.map((note, i) => (
          <span key={note.name} className="equation-part">
            {i > 0 && <span className="equation-op">+</span>}
            <PressButton
              type="button"
              className="chord-tone-card"
              style={{ '--chip-color': note.color, '--chip-soft': note.soft, '--chip-on': note.onColor } as CSSProperties}
              onPress={() => {
                const midi = voicing[i]?.midi
                if (midi === undefined) return
                audioEngine.resume()
                audioEngine.playNote(midi, { duration: 0.9, timbre: 'piano' })
              }}
              aria-label={`${note.roleLabel} ${note.pretty}，${note.intervalLabel}，点击播放`}
            >
              <span className="tone-role" style={{ background: note.color, color: note.onColor }}>
                {note.roleLabel}
              </span>
              <strong className="tone-note">{note.pretty}</strong>
              <span className="tone-detail">
                {note.solfege} · {note.intervalLabel}
              </span>
            </PressButton>
          </span>
        ))}
      </div>
      <p className="formula-line">
        <span className="formula-tag">叠法</span>
        {def.formula}
        <span className="formula-sep">·</span>
        {voicing.map((v) => v.prettyOctave).join(' – ')}
      </p>

      <HarmonyBoard
        selection={selection}
        pianoRange={['C4', 'C6']}
        pianoLabels="name"
        fretLabelMode="degree"
        pianoTestId="triad-piano"
        fretTestId="triad-fretboard"
      />

      <div className="interactive-footer">
        <p className="interactive-footnote">
          钢琴上是音名，指板上是同一个和弦的音级：<strong>R</strong> 根音、<strong>3</strong> 三度音、<strong>5</strong> 五度音。点击“构成”里的卡片也能单独听每个音。
        </p>
        <div className="interactive-actions">
          <OpenInToolButton
            tool="chords"
            params={{ root, quality }}
            fromLessonId={lessonId}
            label="在和弦探索器中打开"
          />
        </div>
      </div>
    </div>
  )
}
