import type { CSSProperties } from 'react'
import { useSearchParams } from 'react-router-dom'
import { audioEngine } from '../../audio/engine'
import type { AudioExample } from '../../audio/playExample'
import { parseSelectionQuery } from '../../lib/querySelection'
import { useToolSetting } from '../../progress/useToolSetting'
import {
  CHORD_QUALITIES,
  CHORD_QUALITY_MAP,
  INVERSION_LABELS,
  buildChord,
  buildChordInversion,
} from '../../music/chords'
import { ROOT_CHOICES } from '../../music/circle'
import { prettyNote } from '../../music/pitch'
import { ROLE_META } from '../../music/roles'
import type { ChordQualityDef } from '../../music/model'
import { HarmonyBoard } from '../HarmonyBoard'
import { ListenButton } from '../ListenButton'
import { PressButton } from '../PressButton'

interface ChordSettings {
  root: string
  quality: string
  inversion: number
}

const DEFAULT_CHORD_SETTINGS: ChordSettings = { root: 'C', quality: 'major', inversion: 0 }
const VALID_ROOTS = new Set<string>(ROOT_CHOICES)

function sanitize(value: Partial<ChordSettings>): ChordSettings {
  const root = typeof value.root === 'string' && VALID_ROOTS.has(value.root) ? value.root : 'C'
  const quality = CHORD_QUALITIES.some((q) => q.id === value.quality) ? (value.quality as string) : 'major'
  const inversion =
    typeof value.inversion === 'number' && Number.isFinite(value.inversion)
      ? Math.max(0, Math.min(3, Math.trunc(value.inversion)))
      : 0
  return { root, quality, inversion }
}

function normalize(value: Partial<ChordSettings>): ChordSettings {
  const s = sanitize(value)
  const base = buildChord(s.root, s.quality)
  return { ...s, inversion: Math.min(s.inversion, base.notes.length - 1) }
}

function qualityParam(settings: ChordSettings): URLSearchParams {
  const params = new URLSearchParams()
  params.set('root', settings.root)
  params.set('quality', settings.quality)
  params.set('inversion', String(settings.inversion))
  return params
}

function qualitySubtitle(q: ChordQualityDef, active: boolean, root: string): string {
  return `${prettyNote(active ? root : 'C')}${q.suffix}`
}

/**
 * 工具 03：和弦探索器。
 * 选择根音、性质（三和弦 / 七和弦）与低音位置（转位），
 * 同步查看钢琴、吉他指板、音的排列与角色，也可以从课程带着和弦跳转过来。
 */
export function ChordExplorerTool() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [stored, update] = useToolSetting<Partial<ChordSettings>>('chords', {})
  const query = parseSelectionQuery(searchParams)
  const queryChord = query?.kind === 'chord' ? query : null
  const settings: ChordSettings = queryChord
    ? normalize({ root: queryChord.root, quality: queryChord.quality, inversion: queryChord.inversion })
    : normalize({ ...DEFAULT_CHORD_SETTINGS, ...stored })

  const { root, quality } = settings
  const selection = buildChordInversion(root, quality, settings.inversion)
  const inversion = selection.bass?.inversion ?? 0
  const def = CHORD_QUALITY_MAP[selection.qualityId ?? 'major']
  const baseChord = buildChord(root, quality)
  const maxInversion = baseChord.notes.length - 1
  const voicing = selection.voicing ?? []
  const bass = selection.bass

  const triadQualities = CHORD_QUALITIES.filter((q) => q.group === 'triad')
  const seventhQualities = CHORD_QUALITIES.filter((q) => q.group === 'seventh')

  const applyPatch = (patch: Partial<ChordSettings>) => {
    const next = normalize({ ...settings, ...patch })
    update(next)
    setSearchParams(qualityParam(next), { replace: true })
  }

  const example: AudioExample = {
    description: `${selection.label}：先拆开弹，再同时弹`,
    groups: [
      {
        label: `拆开弹：${voicing.map((v) => v.prettyOctave).join(' – ')}`,
        notes: voicing.map((v) => v.withOctave),
        style: 'sequence',
        noteMs: 430,
      },
      { label: '同时弹：所有音一起响', notes: voicing.map((v) => v.withOctave), style: 'chord', holdSeconds: 1.7 },
    ],
  }

  const renderQualityButton = (q: ChordQualityDef) => {
    const active = quality === q.id
    return (
      <button
        key={q.id}
        type="button"
        className={`quality-chip ${active ? 'is-active' : ''}`}
        aria-pressed={active}
        onClick={() => applyPatch({ quality: q.id, inversion: 0 })}
        data-testid={`chords-quality-${q.id}`}
      >
        <span className="quality-chip-name">{q.nameZh}</span>
        <span className="quality-chip-sym">{qualitySubtitle(q, active, root)}</span>
      </button>
    )
  }

  return (
    <div className="tool-panel chords-tool">
      <div className="explorer-controls">
        <div className="control-group control-group-grow">
          <span className="control-label">根音</span>
          <div className="chip-row" role="group" aria-label="选择根音">
            {ROOT_CHOICES.map((r) => (
              <button
                key={r}
                type="button"
                className={`note-choice ${r === root ? 'is-active' : ''}`}
                aria-pressed={r === root}
                onClick={() => applyPatch({ root: r })}
                data-testid={`chords-root-${r}`}
              >
                {prettyNote(r)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="quality-picker">
        <div className="quality-group">
          <span className="control-label">三和弦</span>
          <div className="quality-grid" role="group" aria-label="三和弦性质">
            {triadQualities.map(renderQualityButton)}
          </div>
        </div>
        <div className="quality-group">
          <span className="control-label">七和弦</span>
          <div className="quality-grid" role="group" aria-label="七和弦性质">
            {seventhQualities.map(renderQualityButton)}
          </div>
        </div>
      </div>

      <div className="tool-toolbar tool-toolbar-col">
        <div className="control-group control-group-grow">
          <span className="control-label">低音位置（转位）</span>
          <div className="inversion-picker inversion-picker-compact" role="group" aria-label="选择低音位置">
            {Array.from({ length: maxInversion + 1 }, (_, inv) => {
              const active = inv === inversion
              const role = def.roles[inv]
              return (
                <button
                  key={inv}
                  type="button"
                  className={`inversion-option ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => applyPatch({ inversion: inv })}
                  data-testid={`chords-inversion-${inv}`}
                >
                  <span className="inversion-option-name">{INVERSION_LABELS[inv]}</span>
                  <span className="inversion-option-hint">
                    {inv === 0 ? '根音在最低音' : `${ROLE_META[role].label}音在最低音`}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="seventh-head chord-explorer-head">
        <div>
          <span className="eyebrow">{def.group === 'triad' ? '三和弦' : '七和弦'} · {INVERSION_LABELS[inversion]}</span>
          <h3 className="seventh-title">
            <span className="seventh-symbol" data-testid="chords-symbol">{selection.slashSymbol ?? selection.symbol}</span>
            <span className="seventh-name" data-testid="chords-label">{selection.label}</span>
          </h3>
          <p className="seventh-summary">{def.summary}</p>
        </div>
        <ListenButton example={example} label="听这个和弦" size="sm" showDescription={false} />
      </div>

      <div className="chord-notes-row" aria-label="和弦构成音">
        {selection.notes.map((note, i) => (
          <PressButton
            key={note.name}
            type="button"
            className="chord-note-card"
            style={{ '--chip-color': note.color, '--chip-soft': note.soft, '--chip-on': note.onColor } as CSSProperties}
            onPress={() => {
              const midi = voicing[i]?.midi
              if (midi === undefined) return
              audioEngine.resume()
              audioEngine.playNote(midi, { duration: 1, timbre: 'piano' })
            }}
            aria-label={`${note.roleLabel} ${note.pretty}，${note.intervalLabel}，点击播放`}
          >
            <span className="tone-role" style={{ background: note.color, color: note.onColor }}>
              {note.roleLabel}
            </span>
            <strong className="tone-note">{note.pretty}</strong>
            <span className="tone-detail">
              {note.intervalLabel} · {note.solfege}
            </span>
          </PressButton>
        ))}
      </div>

      {bass && (
        <div className="chord-meta-row">
          <div className="chord-meta-pill">
            <span className="control-label">根音（决定名称）</span>
            <strong>{baseChord.rootPretty}</strong>
          </div>
          <div className="chord-meta-pill">
            <span className="control-label">低音（决定转位）</span>
            <strong>
              {bass.pretty} <small>{INVERSION_LABELS[inversion]}</small>
            </strong>
          </div>
          <div className="chord-meta-pill chord-meta-grow">
            <span className="control-label">从低到高的排列</span>
            <div className="voicing-chips voicing-chips-compact">
              {voicing.map((v, i) => (
                <PressButton
                  key={`${v.withOctave}-${i}`}
                  type="button"
                  className={`voicing-chip ${i === 0 ? 'is-bass' : ''}`}
                  style={{ '--chip-color': v.color, '--chip-soft': v.soft } as CSSProperties}
                  onPress={() => {
                    audioEngine.resume()
                    audioEngine.playNote(v.midi, { duration: 1, timbre: 'piano' })
                  }}
                  aria-label={`${i === 0 ? '最低音，' : ''}${v.prettyOctave}，${v.roleLabel}，点击播放`}
                >
                  {i === 0 && <span className="bass-flag">低音</span>}
                  <strong>{v.prettyOctave}</strong>
                  <span>{v.roleLabel}</span>
                </PressButton>
              ))}
            </div>
          </div>
        </div>
      )}

      <p className="formula-line">
        <span className="formula-tag">叠法</span>
        {def.formula}
        <span className="formula-sep">·</span>
        {selection.notes.map((n) => n.pretty).join(' – ')}
      </p>

      <HarmonyBoard
        selection={selection}
        pianoRange={['C3', 'C6']}
        pianoLabels="name"
        fretLabelMode="degree"
        pianoTestId="chords-piano"
        fretTestId="chords-fretboard"
      />
    </div>
  )
}
