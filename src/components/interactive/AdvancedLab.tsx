import type { CSSProperties } from 'react'
import { audioEngine } from '../../audio/engine'
import type { AudioExample } from '../../audio/playExample'
import { usePersistentState } from '../../lib/hooks'
import { CHORD_QUALITY_MAP, INVERSION_LABELS, buildChord, buildChordInversion } from '../../music/chords'
import type { BassInfo, ChordQualityId } from '../../music/model'
import { pcOf, prettyNote } from '../../music/pitch'
import { ROLE_META } from '../../music/roles'
import { MODE_DEFS, buildMode, scalePlayback } from '../../music/scales'
import { HarmonyBoard } from '../HarmonyBoard'
import { ListenButton } from '../ListenButton'
import { OpenInToolButton } from '../OpenInToolButton'
import { PressButton } from '../PressButton'

type SeventhId = 'maj7' | 'dom7' | 'm7' | 'm7b5'
type LabTab = 'chords' | 'modes'

interface LabState {
  tab: LabTab
  root: string
  quality: SeventhId
  inversion: number
  modeIndex: number
}

const CHORD_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const SEVENTH_OPTIONS: Array<{ id: SeventhId; label: string; suffix: string }> = [
  { id: 'maj7', label: '大七和弦', suffix: 'maj7' },
  { id: 'dom7', label: '属七和弦', suffix: '7' },
  { id: 'm7', label: '小七和弦', suffix: 'm7' },
  { id: 'm7b5', label: '半减七和弦', suffix: 'm7♭5' },
]

function sanitize(value: LabState): LabState {
  const tab: LabTab = value?.tab === 'modes' ? 'modes' : 'chords'
  const root = CHORD_ROOTS.includes(value?.root) ? value.root : 'C'
  const quality = SEVENTH_OPTIONS.some((q) => q.id === value?.quality) ? value.quality : 'maj7'
  const inversion = Number.isInteger(value?.inversion) ? Math.max(0, Math.min(3, value.inversion)) : 0
  const modeIndex = Number.isInteger(value?.modeIndex) ? Math.max(0, Math.min(6, value.modeIndex)) : 1
  return { tab, root, quality, inversion, modeIndex }
}

function bassHint(bass: BassInfo): string {
  if (bass.inversion === 0) return '根音在最低音'
  return `${bass.roleLabel}${bass.role === 'root' ? '' : '音'}在最低音`
}

/**
 * 第 8 课交互：两个标签页。
 * 1) 七和弦与转位：切换性质与低音位置，区分“根音”和“低音”
 * 2) 基础调式：以 C 大调为父调，探索七种教会调式
 */
export function AdvancedLab({ lessonId }: { lessonId?: string }) {
  const [raw, setState] = usePersistentState<LabState>('lesson-8-advanced-lab', {
    tab: 'chords',
    root: 'C',
    quality: 'maj7',
    inversion: 0,
    modeIndex: 1,
  })
  const state = sanitize(raw)
  const { tab, root, quality, modeIndex } = state

  // 和弦标签页
  const baseChord = buildChord(root, quality)
  const maxInversion = baseChord.notes.length - 1
  const inversion = Math.min(state.inversion, maxInversion)
  const chordSelection = buildChordInversion(root, quality, inversion)
  const chordDef = CHORD_QUALITY_MAP[quality as ChordQualityId]
  const voicing = chordSelection.voicing ?? []
  const bass = chordSelection.bass
  const chordExample: AudioExample = {
    description: `${chordSelection.label}：先拆开弹，再同时弹`,
    groups: [
      { label: `拆开弹：${voicing.map((v) => v.prettyOctave).join(' – ')}`, notes: voicing.map((v) => v.withOctave), style: 'sequence', noteMs: 430 },
      { label: '同时弹：四个音一起响', notes: voicing.map((v) => v.withOctave), style: 'chord', holdSeconds: 1.6 },
    ],
  }

  // 调式标签页
  const modes = MODE_DEFS.map((m) => buildMode('C', m.index))
  const modeSelection = modes[modeIndex] ?? modes[1]
  const modeMeta = modeSelection.modeMeta
  const modePlayback = scalePlayback(modeSelection)
  const modeExample: AudioExample = {
    description: `${modeSelection.label}：上行一个八度，再下行回来`,
    groups: [
      { label: `${modeSelection.symbol} · 上行`, notes: modePlayback.up.map((v) => v.withOctave), style: 'sequence', noteMs: 330 },
      { label: `${modeSelection.symbol} · 下行`, notes: modePlayback.down.map((v) => v.withOctave), style: 'sequence', noteMs: 330 },
    ],
  }
  const modeRootPc = pcOf(modeSelection.root)
  const modeBaseMidi = 60 + modeRootPc
  const featureNote = modeMeta?.featureIndex !== null && modeMeta?.featureIndex !== undefined ? modeSelection.notes[modeMeta.featureIndex] : null

  return (
    <div className="interactive interactive-advanced">
      <div className="lab-tabs" role="tablist" aria-label="进阶实验室内容">
        <button
          type="button"
          role="tab"
          id="lab-tab-chords"
          aria-selected={tab === 'chords'}
          aria-controls="lab-panel-chords"
          className={`lab-tab ${tab === 'chords' ? 'is-active' : ''}`}
          onClick={() => setState({ ...state, tab: 'chords' })}
          data-testid="lab-tab-chords"
        >
          <span className="lab-tab-num">A</span>
          <span>
            <strong>七和弦与转位</strong>
            <small>根音不变，低音在换</small>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          id="lab-tab-modes"
          aria-selected={tab === 'modes'}
          aria-controls="lab-panel-modes"
          className={`lab-tab ${tab === 'modes' ? 'is-active' : ''}`}
          onClick={() => setState({ ...state, tab: 'modes' })}
          data-testid="lab-tab-modes"
        >
          <span className="lab-tab-num">B</span>
          <span>
            <strong>基础调式</strong>
            <small>同一组音，换一个家</small>
          </span>
        </button>
      </div>

      {tab === 'chords' ? (
        <div
          className="lab-panel"
          role="tabpanel"
          id="lab-panel-chords"
          aria-labelledby="lab-tab-chords"
        >
          <div className="explorer-controls">
            <div className="control-group">
              <span className="control-label">和弦性质</span>
              <div className="chip-row" role="group" aria-label="选择七和弦性质">
                {SEVENTH_OPTIONS.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className={`note-choice note-choice-wide ${quality === q.id ? 'is-active' : ''}`}
                    aria-pressed={quality === q.id}
                    onClick={() => setState({ ...state, tab: 'chords', quality: q.id, inversion: 0 })}
                    data-testid={`lab-quality-${q.id}`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="control-group control-group-grow">
              <span className="control-label">根音</span>
              <div className="chip-row" role="group" aria-label="选择根音">
                {CHORD_ROOTS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`note-choice ${root === r ? 'is-active' : ''}`}
                    aria-pressed={root === r}
                    onClick={() => setState({ ...state, tab: 'chords', root: r })}
                    data-testid={`lab-root-${r}`}
                  >
                    {prettyNote(r)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="seventh-head">
            <div>
              <span className="eyebrow">七和弦与转位</span>
              <h3 className="seventh-title">
                <span className="seventh-symbol" data-testid="lab-chord-symbol">{chordSelection.slashSymbol ?? chordSelection.symbol}</span>
                <span className="seventh-name">{chordSelection.label}</span>
              </h3>
              <p className="seventh-summary">{chordDef.summary}</p>
            </div>
            <ListenButton example={chordExample} label="听这个和弦" size="sm" showDescription={false} />
          </div>

          <div className="inversion-picker" role="group" aria-label="选择低音位置（转位）">
            {Array.from({ length: maxInversion + 1 }, (_, inv) => {
              const role = chordDef.roles[inv]
              const active = inv === inversion
              return (
                <button
                  key={inv}
                  type="button"
                  className={`inversion-option ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setState({ ...state, tab: 'chords', inversion: inv })}
                  data-testid={`lab-inversion-${inv}`}
                >
                  <span className="inversion-option-name">{INVERSION_LABELS[inv]}</span>
                  <span className="inversion-option-hint">
                    {inv === 0 ? '根音在最低音' : `${ROLE_META[role].label}音在最低音`}
                  </span>
                </button>
              )
            })}
          </div>

          {bass && (
            <div className="root-bass-pair" data-testid="lab-root-bass">
              <div className="root-bass-card root-bass-root">
                <span className="control-label">根音 · 决定和弦叫什么</span>
                <strong>{baseChord.rootPretty}</strong>
                <span>{chordDef.nameZh}</span>
              </div>
              <div className="root-bass-symbol" aria-hidden="true">
                {inversion === 0 ? '＝' : '≠'}
              </div>
              <div className="root-bass-card root-bass-bass">
                <span className="control-label">低音 · 决定在哪一转位</span>
                <strong>{bass.pretty}</strong>
                <span>
                  {INVERSION_LABELS[inversion]} · {bassHint(bass)}
                </span>
              </div>
              <p className="root-bass-note">
                {inversion === 0
                  ? `原位时根音与低音相同，都是 ${bass.pretty}。`
                  : `最低音换成了${bass.roleLabel === '根音' ? '根音' : `${bass.roleLabel}音`} ${bass.pretty}，但根音仍是 ${baseChord.rootPretty}，所以它依然叫 ${baseChord.symbol}。`}
              </p>
            </div>
          )}

          <div className="voicing-row" aria-label="当前从低到高的排列">
            <span className="control-label">从低到高</span>
            <div className="voicing-chips">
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
                  data-testid={`lab-voicing-${i}`}
                >
                  {i === 0 && <span className="bass-flag">低音</span>}
                  <strong>{v.prettyOctave}</strong>
                  <span>{v.roleLabel}</span>
                </PressButton>
              ))}
            </div>
          </div>
          <p className="formula-line">
            <span className="formula-tag">叠法</span>
            {chordDef.formula}
            <span className="formula-sep">·</span>
            {baseChord.notes.map((n) => n.pretty).join(' – ')}
          </p>

          <HarmonyBoard
            selection={chordSelection}
            pianoRange={['C3', 'C6']}
            pianoLabels="name"
            fretLabelMode="degree"
            pianoTestId="advanced-piano"
            fretTestId="advanced-fretboard"
          />

          <div className="interactive-footer">
            <p className="interactive-footnote">
              指板上的圆点始终是同一个和弦的音级（R / 3 / 5 / 7）；转位改变的是“谁在最低音”，不改变和弦身份。
            </p>
            <div className="interactive-actions">
              <OpenInToolButton
                tool="chords"
                params={{ root, quality, inversion }}
                fromLessonId={lessonId}
                label="在和弦探索器中打开当前和弦"
              />
            </div>
          </div>
        </div>
      ) : (
        <div
          className="lab-panel"
          role="tabpanel"
          id="lab-panel-modes"
          aria-labelledby="lab-tab-modes"
        >
          <div className="mode-options" role="group" aria-label="选择以 C 大调为父调的七种调式">
            {modes.map((m) => {
              const meta = m.modeMeta!
              const active = meta.index === modeIndex
              return (
                <button
                  key={meta.index}
                  type="button"
                  className={`mode-option ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setState({ ...state, tab: 'modes', modeIndex: meta.index })}
                  data-testid={`lab-mode-${meta.index}`}
                >
                  <span className="mode-option-degree">{meta.parentDegree}</span>
                  <strong>{m.rootPretty} {meta.nameZh}</strong>
                  <span>{meta.english}</span>
                </button>
              )
            })}
          </div>

          {modeMeta && (
            <>
              <div className="mode-head">
                <div>
                  <span className="eyebrow">以 C 大调为父调 · 第 {modeMeta.parentDegree} 级</span>
                  <h3 className="mode-title" data-testid="lab-mode-title">
                    {modeSelection.label} <span>{modeMeta.english}</span>
                  </h3>
                  <p className="mode-summary">{modeMeta.summary}</p>
                </div>
                <ListenButton example={modeExample} label="听这个调式" size="sm" showDescription={false} />
              </div>

              <div className="mode-meta-row">
                <div className="mode-meta-card">
                  <span className="control-label">与 C 大调的关系</span>
                  <strong>使用同一组音：{modeSelection.notes.map((n) => n.pretty).join(' ')}</strong>
                  <span>把 C 大调音阶的第 {modeMeta.parentDegree} 级 {modeSelection.rootPretty} 当作新的“家”。</span>
                </div>
                <div className={`mode-meta-card ${featureNote ? 'mode-meta-feature' : ''}`}>
                  <span className="control-label">特征音</span>
                  {featureNote ? (
                    <>
                      <strong>
                        {featureNote.pretty}（第 {modeMeta.featureIndex! + 1} 级 · {featureNote.intervalLabel}）
                      </strong>
                      <span>它是这个调式与普通大调 / 小调听感不同的关键。</span>
                    </>
                  ) : (
                    <>
                      <strong>{modeMeta.index === 0 ? '与大调完全相同' : '与自然小调完全相同'}</strong>
                      <span>没有额外的变化音，最适合当作理解其它调式的参照。</span>
                    </>
                  )}
                </div>
              </div>

              <div className="degree-list" aria-label={`${modeSelection.label}的音级`}>
                {modeSelection.notes.map((note, i) => {
                  const semitone = (note.pc - modeRootPc + 12) % 12
                  return (
                    <PressButton
                      key={note.name}
                      type="button"
                      className={`degree-card ${note.tag ? 'is-feature' : ''}`}
                      style={{ '--chip-color': note.color, '--chip-soft': note.soft } as CSSProperties}
                      onPress={() => {
                        audioEngine.resume()
                        audioEngine.playNote(modeBaseMidi + semitone, { duration: 0.85, timbre: 'piano' })
                      }}
                      aria-label={`第 ${i + 1} 级 ${note.pretty}，${note.solfege}，${note.intervalLabel}${note.tag ? `，${note.tag}` : ''}，点击播放`}
                      data-testid={`mode-degree-${i + 1}`}
                    >
                      <span className="degree-top">
                        <span className="degree-num" style={{ background: note.color, color: note.onColor }}>
                          {i + 1}
                        </span>
                        <span className="degree-role">{note.tag ?? note.roleLabel}</span>
                      </span>
                      <strong className="degree-note">{note.pretty}</strong>
                      <span className="degree-solfege">{note.solfege}</span>
                      <span className="degree-interval">{note.intervalLabel}</span>
                    </PressButton>
                  )
                })}
              </div>

              <HarmonyBoard
                selection={modeSelection}
                pianoRange={['C4', 'C6']}
                pianoLabels="name"
                fretLabelMode="name"
                pianoTestId="mode-piano"
                fretTestId="mode-fretboard"
              />

              <div className="interactive-footer">
                <p className="interactive-footnote">
                  调式与 C 大调使用相同的七个音；变化来自“起点”不同，于是半音出现的位置不同，色彩也就不同。
                </p>
                <div className="interactive-actions">
                  <OpenInToolButton
                    tool="fretboard"
                    params={{ kind: 'scale', root: modeSelection.root, scale: modeMeta.english.toLowerCase() }}
                    fromLessonId={lessonId}
                    label="在吉他指板上查看这个调式"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
