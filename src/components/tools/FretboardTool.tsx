import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { audioEngine } from '../../audio/engine'
import { parseSelectionQuery } from '../../lib/querySelection'
import { useToolSetting } from '../../progress/useToolSetting'
import { CHORD_QUALITIES, buildChord } from '../../music/chords'
import {
  FRET_COUNT,
  describeFretPosition,
  fretPosition,
} from '../../music/fretboard'
import type { FretPosition } from '../../music/fretboard'
import type { HarmonySelection } from '../../music/model'
import { ROOT_CHOICES, buildNoteSelection, buildScale, getScaleDef, isBlackKey } from '../../music'
import type { ScaleId } from '../../music/scales'
import { midiRange, midiOf, nameFromMidi, prettyMidiName, prettyNote, solfegeOf } from '../../music/pitch'
import type { NoteRole } from '../../music/roles'
import { Fretboard } from '../Fretboard'
import { RoleLegend } from '../RoleLegend'

type FretKind = 'scale' | 'chord' | 'note'
type LabelMode = 'name' | 'degree'

interface FretSettings {
  kind: FretKind
  root: string
  scale: ScaleId
  quality: string
  note: string
  labelMode: LabelMode
}

const DEFAULT_FRET_SETTINGS: FretSettings = {
  kind: 'scale',
  root: 'C',
  scale: 'major',
  quality: 'major',
  note: 'C4',
  labelMode: 'name',
}

const FRET_SCALE_OPTIONS: Array<{ id: ScaleId; label: string; group: string }> = [
  { id: 'major', label: '大调音阶', group: '常用' },
  { id: 'minor', label: '自然小调', group: '常用' },
  { id: 'majorPentatonic', label: '大调五声音阶', group: '五声与蓝调' },
  { id: 'minorPentatonic', label: '小调五声音阶', group: '五声与蓝调' },
  { id: 'blues', label: '蓝调音阶', group: '五声与蓝调' },
  { id: 'dorian', label: '多利亚调式', group: '教会调式' },
  { id: 'mixolydian', label: '混合利底亚调式', group: '教会调式' },
  { id: 'lydian', label: '利底亚调式', group: '教会调式' },
  { id: 'ionian', label: '伊奥尼亚调式', group: '教会调式' },
  { id: 'phrygian', label: '弗里几亚调式', group: '教会调式' },
  { id: 'aeolian', label: '爱奥利亚调式', group: '教会调式' },
  { id: 'locrian', label: '洛克里亚调式', group: '教会调式' },
]

const NOTE_MIDIS = midiRange(48, 84)
const VALID_ROOTS = new Set<string>(ROOT_CHOICES)

function isValidScaleId(value: string): value is ScaleId {
  try {
    getScaleDef(value)
    return true
  } catch {
    return false
  }
}

function isValidQuality(value: string): boolean {
  return CHORD_QUALITIES.some((q) => q.id === value)
}

function isValidRoot(value: string): boolean {
  return VALID_ROOTS.has(value)
}

function safeNote(value: string): string {
  const match = /^([A-G][#b]?\d)$/.exec(value)
  if (!match) return 'C4'
  const midi = midiOf(value)
  if (midi < 48 || midi > 84) return 'C4'
  return nameFromMidi(midi)
}

function sanitize(value: FretSettings): FretSettings {
  return {
    kind: value.kind === 'chord' || value.kind === 'note' ? value.kind : 'scale',
    root: isValidRoot(value.root) ? value.root : 'C',
    scale: isValidScaleId(value.scale) ? value.scale : 'major',
    quality: isValidQuality(value.quality) ? value.quality : 'major',
    note: safeNote(value.note),
    labelMode: value.labelMode === 'degree' ? 'degree' : 'name',
  }
}

function buildSelection(settings: FretSettings): HarmonySelection {
  if (settings.kind === 'scale') return buildScale(settings.root, settings.scale)
  if (settings.kind === 'chord') return buildChord(settings.root, settings.quality)
  return buildNoteSelection(settings.note)
}

/**
 * 工具 02：吉他指板（标准调弦，0–12 品）。
 * 支持音阶 / 和弦 / 单音三种模式，点击任意弦品发声并显示弦号、品位与音名；
 * 从课程跳转过来时，查询参数里携带的音阶、和弦或单音会被保留。
 */
export function FretboardTool() {
  const [searchParams] = useSearchParams()
  const [stored, update] = useToolSetting<FretSettings>('fretboard', DEFAULT_FRET_SETTINGS)
  const settings = sanitize(stored)
  const [clicked, setClicked] = useState<{ pos: FretPosition; mark: NoteRole | null } | null>(null)
  const queryKey = searchParams.toString()

  // 应用课程跳转参数（仅在查询字符串变化时执行）
  useEffect(() => {
    const query = parseSelectionQuery(new URLSearchParams(queryKey))
    if (!query) return
    if (query.kind === 'scale') {
      update({
        kind: 'scale',
        root: isValidRoot(query.root) ? query.root : 'C',
        scale: isValidScaleId(query.scale) ? query.scale : 'major',
      })
    } else if (query.kind === 'chord') {
      update({
        kind: 'chord',
        root: isValidRoot(query.root) ? query.root : 'C',
        quality: isValidQuality(query.quality) ? query.quality : 'major',
      })
    } else {
      update({ kind: 'note', note: safeNote(query.note) })
    }
  }, [queryKey, update])

  const selection = buildSelection(settings)

  useEffect(() => {
    setClicked(null)
  }, [selection.id])

  const handlePositionClick = (pos: FretPosition, mark: NoteRole | null) => {
    setClicked({ pos, mark })
    audioEngine.resume()
    audioEngine.playNote(pos.midi, { duration: 1.15, timbre: 'guitar' })
  }

  const handleKind = (kind: FretKind) => {
    update({ kind })
    setClicked(null)
  }

  const roleNote = clicked?.mark
    ? clicked.mark.roleLabel === clicked.mark.intervalLabel
      ? `音级：${clicked.mark.roleLabel}`
      : `音级：${clicked.mark.roleLabel} · ${clicked.mark.intervalLabel}`
    : clicked
      ? `不属于 ${selection.label}，是当前选择之外的音`
      : ''

  const kindHint =
    settings.kind === 'scale'
      ? `指板上的圆点标出 ${selection.label} 的全部位置${settings.labelMode === 'name' ? '（圆点内为音名）' : '（圆点内为音级 1–7）'}。`
      : settings.kind === 'chord'
        ? `圆点标出 ${selection.label} 的全部和弦音；切换“音级”可以只看 R / 3 / 5 等角色。`
        : '选择任意一个音，指板上会标出它在 0–12 品之间的所有位置。'

  const scaleGroups = Array.from(new Set(FRET_SCALE_OPTIONS.map((o) => o.group)))

  return (
    <div className="tool-panel fretboard-tool">
      <div className="tool-toolbar tool-toolbar-col">
        <div className="tool-controls-row">
          <div className="control-group">
            <span className="control-label">显示内容</span>
            <div className="segmented segmented-sm" role="group" aria-label="选择指板显示内容">
              {(
                [
                  { value: 'scale', label: '音阶' },
                  { value: 'chord', label: '和弦' },
                  { value: 'note', label: '单音' },
                ] as Array<{ value: FretKind; label: string }>
              ).map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={`segment segment-sm ${settings.kind === item.value ? 'is-active' : ''}`}
                  aria-pressed={settings.kind === item.value}
                  onClick={() => handleKind(item.value)}
                  data-testid={`fret-kind-${item.value}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {settings.kind === 'scale' && (
            <>
              <label className="select-group">
                <span className="control-label">主音</span>
                <select
                  className="select"
                  value={settings.root}
                  onChange={(e) => update({ root: e.target.value })}
                  data-testid="fret-root"
                >
                  {ROOT_CHOICES.map((r) => (
                    <option key={r} value={r}>
                      {prettyNote(r)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="select-group select-group-grow">
                <span className="control-label">音阶类型</span>
                <select
                  className="select"
                  value={settings.scale}
                  onChange={(e) => update({ scale: e.target.value as ScaleId })}
                  data-testid="fret-scale"
                >
                  {scaleGroups.map((group) => (
                    <optgroup key={group} label={group}>
                      {FRET_SCALE_OPTIONS.filter((o) => o.group === group).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            </>
          )}

          {settings.kind === 'chord' && (
            <>
              <label className="select-group">
                <span className="control-label">根音</span>
                <select
                  className="select"
                  value={settings.root}
                  onChange={(e) => update({ root: e.target.value })}
                  data-testid="fret-root"
                >
                  {ROOT_CHOICES.map((r) => (
                    <option key={r} value={r}>
                      {prettyNote(r)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="select-group select-group-grow">
                <span className="control-label">和弦性质</span>
                <select
                  className="select"
                  value={settings.quality}
                  onChange={(e) => update({ quality: e.target.value })}
                  data-testid="fret-quality"
                >
                  {CHORD_QUALITIES.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.nameZh}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {settings.kind === 'note' && (
            <label className="select-group select-group-grow">
              <span className="control-label">选择单音</span>
              <select
                className="select"
                value={settings.note}
                onChange={(e) => update({ note: e.target.value })}
                data-testid="fret-note"
              >
                {NOTE_MIDIS.map((midi) => {
                  const name = nameFromMidi(midi)
                  const pitch = name.replace(/-?\d+$/, '')
                  return (
                    <option key={midi} value={name}>
                      {prettyMidiName(midi)}（{solfegeOf(pitch)}）{isBlackKey(midi) ? ' · 黑键' : ''}
                    </option>
                  )
                })}
              </select>
            </label>
          )}

          <div className="control-group">
            <span className="control-label">圆点文字</span>
            <div className="segmented segmented-sm" role="group" aria-label="选择圆点内的文字">
              <button
                type="button"
                className={`segment segment-sm ${settings.labelMode === 'name' ? 'is-active' : ''}`}
                aria-pressed={settings.labelMode === 'name'}
                onClick={() => update({ labelMode: 'name' })}
              >
                音名
              </button>
              <button
                type="button"
                className={`segment segment-sm ${settings.labelMode === 'degree' ? 'is-active' : ''}`}
                aria-pressed={settings.labelMode === 'degree'}
                onClick={() => update({ labelMode: 'degree' })}
              >
                {settings.kind === 'scale' ? '音级' : '角色'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="fret-selection-head">
        <div>
          <span className="eyebrow">当前显示</span>
          <h3 data-testid="fret-selection-title">{selection.label}</h3>
          <p>{kindHint}</p>
        </div>
        <RoleLegend notes={selection.notes} />
      </div>

      <Fretboard
        marks={selection.notes}
        labelMode={settings.labelMode}
        maxFret={FRET_COUNT}
        onPositionClick={handlePositionClick}
        selected={clicked ? { string: clicked.pos.string, fret: clicked.pos.fret } : null}
        ariaLabel={`${selection.label} 的指板，点击任意弦品`}
        testId="fretboard-tool"
      />

      <div className="fret-info-row">
        <div className="fret-info" data-testid="fret-info" aria-live="polite">
          {clicked ? (
            <>
              <span className="fret-info-kicker">已选择位置</span>
              <strong>{describeFretPosition(clicked.pos)}</strong>
              <span>
                {clicked.pos.pretty}（{solfegeOf(clicked.pos.pitch)}） · {roleNote}
              </span>
            </>
          ) : (
            <>
              <span className="fret-info-kicker">点击任意弦、品</span>
              <strong>听一听它在指板上的声音</strong>
              <span>这里会显示弦号、品位与音名。也可以用 Tab 聚焦后用方向键移动、Enter 试听。</span>
            </>
          )}
        </div>
        <div className="fret-tuning-card">
          <span className="last-note-kicker">标准调弦</span>
          <div className="tuning-strip">
            {[6, 5, 4, 3, 2, 1].map((s) => {
              const pos = fretPosition(s, 0)
              return (
                <span key={s} className="tuning-pill">
                  <small>第 {s} 弦</small>
                  <strong>{prettyNote(pos.pitch)}</strong>
                </span>
              )
            })}
          </div>
          <p>第 12 品是空弦的高八度；同一根弦每升一品升高一个半音。</p>
        </div>
      </div>
    </div>
  )
}
