import { useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { AnimationType } from '../content/types'
import { usePrefersReducedMotion, useStepCycle } from '../lib/hooks'
import {
  CIRCLE_MAJORS,
  CIRCLE_SLOTS,
  buildChord,
  buildChordInversion,
  buildDiatonicChords,
  buildScale,
  intervalFromSemitones,
  keyInfo,
  makeNoteRole,
  prettyNote,
} from '../music'
import type { NoteRole, VoicingNote } from '../music'
import {
  RHYTHM_PATTERNS,
  accentLabel,
  formatBeats,
  layoutEvents,
  timeSignature,
} from '../music/rhythm'
import type { NoteValueId, TimeSignatureId } from '../music/rhythm'
import { Icon } from './Icon'
import { CircleWheel } from './CircleWheel'
import { NoteGlyph, noteTone } from './NoteGlyph'
import { Piano } from './Piano'

/* ------------------------------------------------------------------ */
/* 基础控件                                                            */
/* ------------------------------------------------------------------ */

function useAnimControl(length: number, intervalMs: number) {
  const reduced = usePrefersReducedMotion()
  const [playing, setPlaying] = useState(true)
  useEffect(() => {
    if (reduced) setPlaying(false)
  }, [reduced])
  const [step, setStep] = useStepCycle(length, intervalMs, playing && !reduced)
  return {
    step,
    setStep,
    playing: playing && !reduced,
    reduced,
    toggle: () => setPlaying((p) => !p),
  }
}

interface AnimShellProps {
  step: number
  total: number
  onSelect: (index: number) => void
  caption: string
  playing: boolean
  onToggle: () => void
  reduced: boolean
  children: ReactNode
  stageClass?: string
}

function AnimShell({ step, total, onSelect, caption, playing, onToggle, reduced, children, stageClass }: AnimShellProps) {
  return (
    <div className="anim-shot">
      <div className={`anim-stage ${stageClass ?? ''}`}>{children}</div>
      <div className="anim-bar">
        <p className="anim-caption" aria-live="polite">
          {caption}
        </p>
        <div className="anim-toolbar">
          {reduced ? (
            <span className="anim-reduced">已按系统“减少动态效果”设置暂停自动播放</span>
          ) : (
            <button type="button" className="anim-play" onClick={onToggle} aria-label={playing ? '暂停动画' : '播放动画'}>
              <Icon name={playing ? 'pause' : 'play'} size={14} />
            </button>
          )}
          <div className="anim-dots" role="group" aria-label="动画步骤">
            {Array.from({ length: total }, (_, i) => (
              <button
                key={i}
                type="button"
                className={`anim-dot ${i === step ? 'is-active' : ''}`}
                aria-label={`跳到第 ${i + 1} 步`}
                aria-current={i === step ? 'step' : undefined}
                onClick={() => onSelect(i)}
              />
            ))}
          </div>
          <span className="anim-counter">
            {step + 1} / {total}
          </span>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 1. 音名与钢琴键盘                                                   */
/* ------------------------------------------------------------------ */

const NOTE_SEQ = [
  { name: 'C', solfege: 'Do' },
  { name: 'D', solfege: 'Re' },
  { name: 'E', solfege: 'Mi' },
  { name: 'F', solfege: 'Fa' },
  { name: 'G', solfege: 'Sol' },
  { name: 'A', solfege: 'La' },
  { name: 'B', solfege: 'Si' },
]

function NoteNamesAnimation() {
  const { step, setStep, playing, toggle, reduced } = useAnimControl(NOTE_SEQ.length, 1550)
  const active = NOTE_SEQ[step]
  const marks: NoteRole[] = [makeNoteRole({ name: active.name, role: 'root', degree: String(step + 1), intervalLabel: '音名' })]
  const caption =
    step === 0
      ? '第 1 个音：C（Do）。它住在两枚黑键的左边，是每组白键的起点。'
      : step === 6
        ? '第 7 个音：B（Si）。再往右一个白键又是 C（高八度），七个音名开始循环。'
        : `第 ${step + 1} 个音：${active.name}（${active.solfege}）。顺着白键继续往右数。`
  return (
    <AnimShell step={step} total={NOTE_SEQ.length} onSelect={setStep} caption={caption} playing={playing} onToggle={toggle} reduced={reduced}>
      <div className="anim-notenames">
        <div className="anim-name-row">
          {NOTE_SEQ.map((n, i) => (
            <div key={n.name} className={`anim-name-tile ${i === step ? 'is-active' : ''}`}>
              <strong>{n.name}</strong>
              <span>{n.solfege}</span>
            </div>
          ))}
        </div>
        <Piano range={['C4', 'C5']} marks={marks} labels="both" size="sm" ariaLabel="音名动画键盘" />
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 2. 半音与全音                                                       */
/* ------------------------------------------------------------------ */

const SEMITONE_STEPS = [
  {
    from: 'E',
    to: 'F',
    semitones: 1,
    title: '半音',
    caption: '半音：E → F。钢琴上紧挨着的两个键，中间没有黑键；吉他同一根弦上相邻两品。',
  },
  {
    from: 'C',
    to: 'D',
    semitones: 2,
    title: '全音',
    caption: '全音：C → D。两个半音合成一个全音：钢琴上隔着一个黑键，吉他同一根弦上相隔两品。',
  },
]

function SemitoneAnimation() {
  const { step, setStep, playing, toggle, reduced } = useAnimControl(SEMITONE_STEPS.length, 2300)
  const item = SEMITONE_STEPS[step]
  const marks: NoteRole[] = [
    makeNoteRole({ name: item.from, role: 'root', degree: '起', intervalLabel: '起点', roleLabel: '起点' }),
    makeNoteRole({ name: item.to, role: 'fifth', degree: '终', intervalLabel: '终点', roleLabel: '终点' }),
  ]
  return (
    <AnimShell step={step} total={SEMITONE_STEPS.length} onSelect={setStep} caption={item.caption} playing={playing} onToggle={toggle} reduced={reduced}>
      <div className="anim-semitone">
        <div className="anim-distance">
          <span className="anim-distance-note anim-distance-from">{item.from}</span>
          <span className="anim-distance-arrow" aria-hidden="true">→</span>
          <span className="anim-distance-note anim-distance-to">{item.to}</span>
          <span className="anim-distance-badge">
            {item.title} · {item.semitones} 个半音
          </span>
        </div>
        <Piano range={['C4', 'C5']} marks={marks} labels="name" size="sm" ariaLabel="半音全音动画键盘" />
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 3. 音程                                                             */
/* ------------------------------------------------------------------ */

const INTERVAL_TARGETS = [
  { to: 'D', octave: 4, semitones: 2 },
  { to: 'Eb', octave: 4, semitones: 3 },
  { to: 'E', octave: 4, semitones: 4 },
  { to: 'F', octave: 4, semitones: 5 },
  { to: 'G', octave: 4, semitones: 7 },
  { to: 'C', octave: 5, semitones: 12 },
]

function IntervalAnimation() {
  const { step, setStep, playing, toggle, reduced } = useAnimControl(INTERVAL_TARGETS.length, 1950)
  const target = INTERVAL_TARGETS[step]
  const info = intervalFromSemitones(target.semitones)!
  const marks: NoteRole[] = [
    makeNoteRole({ name: 'C', role: 'root', degree: '1', intervalLabel: '下方音', roleLabel: '下方音' }),
    makeNoteRole({
      name: target.to,
      role: 'fifth',
      degree: String(info.number),
      intervalLabel: info.nameZh,
      roleLabel: info.nameZh,
      color: info.color,
      soft: info.soft,
      onColor: info.onColor,
    }),
  ]
  const caption = `C → ${prettyNote(target.to)}：${info.nameZh}，相距 ${target.semitones} 个半音。${step === 5 ? '音名相同，音高翻倍，这是纯八度。' : ''}`
  return (
    <AnimShell step={step} total={INTERVAL_TARGETS.length} onSelect={setStep} caption={caption} playing={playing} onToggle={toggle} reduced={reduced}>
      <div className="anim-interval">
        <div className="anim-interval-readout" style={{ '--readout-color': info.color, '--readout-soft': info.soft } as CSSProperties}>
          <span className="anim-interval-name">{info.nameZh}</span>
          <strong>{target.semitones} 个半音</strong>
          <small>
            C → {prettyNote(target.to)}
          </small>
        </div>
        <Piano range={['C4', 'C5']} marks={marks} labels="name" size="sm" ariaLabel="音程动画键盘" />
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 4. 大调、小调与级数                                                 */
/* ------------------------------------------------------------------ */

function rawSteps(notes: NoteRole[]): number[] {
  const rootPc = notes[0].pc
  const semis = notes.map((n) => (n.pc - rootPc + 12) % 12)
  return semis.map((s, i) => (i + 1 < semis.length ? semis[i + 1] : 12) - s)
}

function stepLabel(delta: number): string {
  return delta === 2 ? '全' : delta === 1 ? '半' : `${delta}半音`
}

function ScaleAnimation() {
  const total = 8
  const { step, setStep, playing, toggle, reduced } = useAnimControl(total, 1750)
  const major = buildScale('C', 'major')
  const minor = buildScale('A', 'minor')
  const isMinorStep = step === 7
  const selection = isMinorStep ? minor : major
  const deltas = rawSteps(selection.notes)
  const highlightToken = isMinorStep ? -1 : step
  const caption = isMinorStep
    ? '把同一组音从 A 开始，就得到 A 小调：全 半 全 全 半 全 全。A 小调与 C 大调共用同一组音，互为关系大小调。'
    : step === 6
      ? '第 7 级是 B（Si）。继续往上到高八度的 C 是“半”，一个八度走完：全 全 半 全 全 全 半。'
      : `C 大调第 ${step + 1} 级：${selection.notes[step].pretty}（${selection.notes[step].solfege}）。从 ${selection.notes[step].pretty} 到 ${selection.notes[step + 1].pretty} 的距离是“${stepLabel(deltas[step])}”。`
  return (
    <AnimShell step={step} total={total} onSelect={setStep} caption={caption} playing={playing} onToggle={toggle} reduced={reduced}>
      <div className="anim-scale">
        <div className="anim-scale-head">
          <span className={`anim-scale-tag ${isMinorStep ? 'is-minor' : 'is-major'}`}>{selection.symbol}</span>
          <span>{isMinorStep ? '自然小调 · 全 半 全 全 半 全 全' : '大调 · 全 全 半 全 全 全 半'}</span>
        </div>
        <div className="anim-scale-cards">
          {selection.notes.map((note, i) => (
            <div
              key={note.name}
              className={`anim-scale-card ${i === step && !isMinorStep ? 'is-active' : ''} ${isMinorStep ? 'is-all-active' : ''}`}
              style={{ '--card-color': note.color, '--card-soft': note.soft } as CSSProperties}
            >
              <span className="anim-scale-num" style={{ background: note.color, color: note.onColor }}>
                {i + 1}
              </span>
              <strong>{note.pretty}</strong>
              <span className="anim-scale-solfege">{note.solfege}</span>
            </div>
          ))}
        </div>
        <div className="anim-steps-row" aria-label="相邻两音的距离">
          {deltas.map((delta, i) => (
            <div key={i} className={`anim-step-token ${i === highlightToken ? 'is-active' : ''}`}>
              <small>
                {i + 1}→{i + 2}
              </small>
              <strong>{stepLabel(delta)}</strong>
            </div>
          ))}
        </div>
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 5. 三和弦                                                           */
/* ------------------------------------------------------------------ */

const TRIAD_CAPTIONS = [
  '先放根音 C：它是整个和弦的起点，也是和弦名字的来源。',
  '叠上三度音 E：C 到 E 相距 4 个半音，是大三度。',
  '再叠上五度音 G：E 到 G 相距 3 个半音（小三度）；C 到 G 是纯五度。',
  'C 大三和弦搭建完成：C–E–G。把三度音 E 换成 E♭，就变成小三和弦 Cm。',
]

function TriadAnimation() {
  const { step, setStep, playing, toggle, reduced } = useAnimControl(TRIAD_CAPTIONS.length, 2000)
  const chord = buildChord('C', 'major')
  const visibleCount = Math.min(3, step + 1)
  const marks = chord.notes.slice(0, visibleCount)
  const slotMeta = [
    { role: '根音', index: 0 },
    { role: '三度音', index: 1 },
    { role: '五度音', index: 2 },
  ]
  const renderSlot = (index: number) => {
    const note = chord.notes[index]
    const visible = index < visibleCount
    const meta = slotMeta[index]
    if (!visible) {
      return (
        <div key={index} className="anim-stack-slot is-empty">
          <span className="anim-stack-role">{meta.role}</span>
          <span>等待叠上…</span>
        </div>
      )
    }
    const isActive = index === step && step < 3
    return (
      <div
        key={index}
        className={`anim-stack-slot ${isActive ? 'is-active' : ''} ${step === 3 ? 'is-complete' : ''}`}
        style={{ '--slot-color': note.color, '--slot-soft': note.soft, '--slot-on': note.onColor } as CSSProperties}
      >
        <span className="anim-stack-role" style={{ background: note.color, color: note.onColor }}>
          {meta.role}
        </span>
        <strong>{note.pretty}</strong>
        <span className="anim-stack-detail">{note.intervalLabel}</span>
      </div>
    )
  }
  return (
    <AnimShell step={step} total={TRIAD_CAPTIONS.length} onSelect={setStep} caption={TRIAD_CAPTIONS[step]} playing={playing} onToggle={toggle} reduced={reduced}>
      <div className="anim-triad">
        <div className="anim-stack">
          {renderSlot(2)}
          {step >= 2 ? <div className="anim-gap">↑ 3 个半音 · 小三度</div> : <div className="anim-gap is-empty" aria-hidden="true" />}
          {renderSlot(1)}
          {step >= 1 ? <div className="anim-gap">↑ 4 个半音 · 大三度</div> : <div className="anim-gap is-empty" aria-hidden="true" />}
          {renderSlot(0)}
        </div>
        <div className="anim-triad-piano">
          <Piano range={['C4', 'C5']} marks={marks} labels="name" size="sm" ariaLabel="三和弦动画键盘" />
        </div>
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 6. 和弦进行                                                         */
/* ------------------------------------------------------------------ */

const PROGRESSION_CAPTIONS = [
  'I 级 C（C–E–G）：稳定的主和弦，像故事的起点。',
  'V 级 G（G–B–D）：属和弦带来一点张力，让人想回到 C。',
  'vi 级 Am（A–C–E）：关系小调的色彩，和明亮的 C 形成对比。',
  'IV 级 F（F–A–C）：温和地把你送回开头，I–V–vi–IV 可以重新循环。',
]

function ProgressionAnimation() {
  const { step, setStep, playing, toggle, reduced } = useAnimControl(PROGRESSION_CAPTIONS.length, 2000)
  const diatonic = buildDiatonicChords('C')
  const sequence = [1, 5, 6, 4].map((d) => diatonic[d - 1])
  const current = sequence[step]
  return (
    <AnimShell step={step} total={PROGRESSION_CAPTIONS.length} onSelect={setStep} caption={PROGRESSION_CAPTIONS[step]} playing={playing} onToggle={toggle} reduced={reduced}>
      <div className="anim-prog">
        <div className="anim-prog-tiles">
          {sequence.map((chord, i) => (
            <div key={chord.symbol} className={`anim-prog-tile ${i === step ? 'is-active' : ''}`}>
              <span className="anim-prog-roman">{chord.roman}</span>
              <strong>{chord.symbol}</strong>
              <span className="anim-prog-notes">{chord.selection.notes.map((n) => n.pretty).join(' – ')}</span>
            </div>
          ))}
        </div>
        <Piano range={['C4', 'C6']} marks={current.selection.notes} labels="name" size="sm" ariaLabel="和弦进行动画键盘" />
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 7. 五度圈                                                           */
/* ------------------------------------------------------------------ */

const CIRCLE_ANIM_STEPS: Array<{ slotIndex: number; dir: 'start' | 'cw' | 'ccw'; caption: string }> = [
  { slotIndex: 0, dir: 'start', caption: '从 C 大调出发：调号里没有升号，也没有降号。' },
  { slotIndex: 1, dir: 'cw', caption: '顺时针走一步到 G：上行纯五度，多了一个升号 F♯。' },
  { slotIndex: 2, dir: 'cw', caption: '再顺时针一步到 D：又多一个升号 C♯，现在有 F♯、C♯。' },
  { slotIndex: 3, dir: 'cw', caption: '继续顺时针到 A：3 个升号 F♯、C♯、G♯。' },
  { slotIndex: 4, dir: 'cw', caption: '到 E：4 个升号 F♯、C♯、G♯、D♯。' },
  { slotIndex: 5, dir: 'cw', caption: '到 B：5 个升号，升号总按 F、C、G、D、A 的顺序出现。' },
  { slotIndex: 11, dir: 'ccw', caption: '回到 C，这次逆时针走一步到 F：上行纯四度，多了一个降号 B♭。' },
  { slotIndex: 10, dir: 'ccw', caption: '再逆时针一步到 B♭：2 个降号 B♭、E♭。' },
  { slotIndex: 9, dir: 'ccw', caption: '到 E♭：3 个降号 B♭、E♭、A♭。降号的顺序正好与升号相反。' },
]

function CircleAnimation() {
  const { step, setStep, playing, toggle, reduced } = useAnimControl(CIRCLE_ANIM_STEPS.length, 2300)
  const item = CIRCLE_ANIM_STEPS[step]
  const info = keyInfo(CIRCLE_MAJORS[item.slotIndex])
  const dirLabel = item.dir === 'start' ? '起点' : item.dir === 'cw' ? '顺时针 +1 步 · 上行纯五度' : '逆时针 +1 步 · 上行纯四度'
  return (
    <AnimShell
      step={step}
      total={CIRCLE_ANIM_STEPS.length}
      onSelect={setStep}
      caption={item.caption}
      playing={playing}
      onToggle={toggle}
      reduced={reduced}
      stageClass="anim-stage-circle"
    >
      <div className="anim-circle">
        <CircleWheel
          selectedIndex={info.index}
          centerLabel={{
            root: info.majorPretty,
            sub: '大调',
            signature: info.accidentalCount === 0 ? '无升降号' : `${info.shortSignature} 调号`,
          }}
          ariaLabel="五度圈动画"
        />
        <div className="anim-circle-side">
          <span className={`anim-dir-badge anim-dir-${item.dir}`}>{dirLabel}</span>
          <h4>{info.majorPretty} 大调</h4>
          <p className="anim-circle-sig">{info.signatureZh}</p>
          <div className="anim-acc-list" aria-label="当前调号中的升降号">
            {info.accidentals.length === 0 ? (
              <span className="anim-acc-chip anim-acc-none">无升降号</span>
            ) : (
              info.accidentals.map((a) => (
                <span key={a} className={`anim-acc-chip ${info.accidentalType === 'sharp' ? 'is-sharp' : 'is-flat'}`}>
                  {prettyNote(a)}
                </span>
              ))
            )}
          </div>
          <p className="anim-circle-hint">
            {item.dir === 'ccw'
              ? `内圈关系小调：${CIRCLE_SLOTS[item.slotIndex].minorLabel}`
              : `相邻调只差一个调号；外圈 ${CIRCLE_SLOTS[item.slotIndex].majorLabel} 的内圈是 ${CIRCLE_SLOTS[item.slotIndex].minorLabel}。`}
          </p>
        </div>
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 8. 七和弦与转位                                                     */
/* ------------------------------------------------------------------ */

const SEVENTH_CAPTIONS = [
  '先放根音 C。',
  '叠上三度音 E：C 到 E 是大三度（4 个半音）。',
  '叠上五度音 G：C 到 G 是纯五度（7 个半音）。',
  '再叠上七度音 B：C 到 B 是大七度（11 个半音），Cmaj7 搭建完成。',
  '第一转位：把 E 放在最低音（E–G–B–C）。低音变了，但根音仍是 C，所以还是 Cmaj7，也可写作 Cmaj7/E。',
  '第二转位：低音换成五度音 G，排列是 G–B–C–E。根音依然是 C。',
  '第三转位：低音换成七度音 B，排列是 B–C–E–G。七和弦一共有四种低音位置。',
]

const STACK_ROLE_HINT = ['根音', '三度音', '五度音', '七度音']

function SeventhAnimation() {
  const { step, setStep, playing, toggle, reduced } = useAnimControl(SEVENTH_CAPTIONS.length, 2400)
  const base = buildChord('C', 'maj7')
  const inversion = step >= 4 ? step - 3 : 0
  const selection = buildChordInversion('C', 'maj7', inversion)
  const voicing = (selection.voicing ?? []) as VoicingNote[]
  const visibleCount = step >= 4 ? 4 : step + 1

  interface StackItem {
    key: string
    note: NoteRole | VoicingNote
    hidden: boolean
    isBass: boolean
    isActive: boolean
  }

  const items: StackItem[] = []
  if (step < 4) {
    for (let i = 3; i >= 0; i -= 1) {
      const note = base.notes[i]
      items.push({
        key: `base-${i}`,
        note,
        hidden: i >= visibleCount,
        isBass: i === 0 && step === 3,
        isActive: i === step,
      })
    }
  } else {
    for (let i = 3; i >= 0; i -= 1) {
      items.push({
        key: `inv-${inversion}-${i}`,
        note: voicing[i],
        hidden: false,
        isBass: i === 0,
        isActive: i === 0,
      })
    }
  }

  const marks = step < 4 ? base.notes.slice(0, visibleCount) : base.notes

  return (
    <AnimShell step={step} total={SEVENTH_CAPTIONS.length} onSelect={setStep} caption={SEVENTH_CAPTIONS[step]} playing={playing} onToggle={toggle} reduced={reduced}>
      <div className="anim-seventh">
        <div className="anim-seventh-stack" aria-label="和弦从高到低的排列">
          {items.map((item, idx) => (
            <div key={item.key} className="anim-seventh-row">
              {item.hidden ? (
                <div className="anim-token is-empty">
                  <span>{STACK_ROLE_HINT[3 - idx]}</span>
                  <em>等待叠上…</em>
                </div>
              ) : (
                <div
                  className={`anim-token ${item.isBass ? 'is-bass' : ''} ${item.isActive ? 'is-active' : ''}`}
                  style={{ '--token-color': item.note.color, '--token-soft': item.note.soft } as CSSProperties}
                >
                  {item.isBass && <span className="anim-bass-flag">低音</span>}
                  <strong>{item.note.pretty}</strong>
                  <span className="anim-token-role">{item.note.roleLabel}</span>
                </div>
              )}
              {idx < items.length - 1 && <span className="anim-seventh-arrow" aria-hidden="true">↑</span>}
            </div>
          ))}
        </div>
        <div className="anim-seventh-piano">
          <Piano range={['C4', 'C5']} marks={marks} labels="name" size="sm" ariaLabel="七和弦动画键盘" />
          <p className="anim-seventh-note">
            {step < 4 ? (
              <>正在叠加：{base.voicing?.slice(0, visibleCount).map((v) => v.prettyOctave).join(' – ')}</>
            ) : (
              <>
                当前排列（低 → 高）：{voicing.map((v) => v.prettyOctave).join(' – ')}
                <br />
                根音仍是 <strong>C</strong>，低音是 <strong>{selection.bass?.pretty}</strong>。
              </>
            )}
          </p>
        </div>
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 9. 节奏：音符时值                                                   */
/* ------------------------------------------------------------------ */

const RHYTHM_VALUE_STEPS: Array<{ events: NoteValueId[]; caption: string }> = [
  {
    events: ['quarter', 'quarter', 'quarter', 'quarter'],
    caption: '四分音符 = 1 拍：4/4 拍的一小节有 4 拍，正好放下 4 个四分音符。',
  },
  {
    events: ['eighth', 'eighth', 'eighth', 'eighth', 'eighth', 'eighth', 'eighth', 'eighth'],
    caption: '八分音符 = ½ 拍：每一拍平均分成两份，一小节能放下 8 个八分音符。',
  },
  {
    events: ['sixteenth', 'sixteenth', 'sixteenth', 'sixteenth', 'quarter', 'quarter', 'quarter'],
    caption: '十六分音符 = ¼ 拍：第 1 拍平均分成四份，其余三拍各放一个四分音符。',
  },
  {
    events: ['half', 'half'],
    caption: '二分音符 = 2 拍：一小节正好放下 2 个二分音符。',
  },
  {
    events: ['whole'],
    caption: '全音符 = 4 拍：一个音就占满整小节 4/4 拍。',
  },
  {
    events: ['dottedQuarter', 'eighth', 'dottedQuarter', 'eighth'],
    caption: '附点让时值增加一半：1½ 拍 + ½ 拍 = 2 拍，重复两次刚好一小节。',
  },
]

function RhythmValuesAnimation() {
  const { step, setStep, playing, toggle, reduced } = useAnimControl(RHYTHM_VALUE_STEPS.length, 2500)
  const current = RHYTHM_VALUE_STEPS[step]
  const laidOut = layoutEvents(current.events)
  return (
    <AnimShell
      step={step}
      total={RHYTHM_VALUE_STEPS.length}
      onSelect={setStep}
      caption={current.caption}
      playing={playing}
      onToggle={toggle}
      reduced={reduced}
    >
      <div className="anim-rhythm">
        <div className="anim-rhythm-head">
          <span className="anim-rhythm-tag">4/4 拍 · 4 拍</span>
          <span className="anim-rhythm-count">
            {current.events.length} 个音符 = {formatBeats(4)}
          </span>
        </div>
        <div className="rhythm-beat-ruler rhythm-beat-ruler-anim" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => (
            <span key={n} className={`rhythm-beat-mark ${n === 1 ? 'is-strong' : ''}`}>
              {n}
            </span>
          ))}
        </div>
        <div className="rhythm-bar-blocks rhythm-bar-blocks-anim">
          {laidOut.map((item) => {
            const tone = noteTone(item.id)
            return (
              <div
                key={item.index}
                className="rhythm-block"
                style={
                  {
                    flexGrow: item.def.beats,
                    '--block-color': tone.color,
                    '--block-soft': tone.soft,
                    '--block-on': tone.onColor,
                  } as CSSProperties
                }
              >
                <NoteGlyph value={item.id} size={26} />
                <span className="rhythm-block-name">{item.def.short}</span>
                <span className="rhythm-block-beats">{formatBeats(item.def.beats)}</span>
              </div>
            )
          })}
        </div>
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 10. 拍号与强弱拍                                                    */
/* ------------------------------------------------------------------ */

const METER_ANIM_STEPS: Array<{ meter: TimeSignatureId; caption: string }> = [
  { meter: '4/4', caption: '4/4 拍：以四分音符为一拍，每小节 4 拍——强、弱、次强、弱。' },
  { meter: '3/4', caption: '3/4 拍：每小节 3 拍，强弱规律是“强、弱、弱”，像圆舞曲一样摆动。' },
  { meter: '2/4', caption: '2/4 拍：每小节 2 拍，“强、弱”交替，进行曲常用这种拍号。' },
  { meter: '6/8', caption: '6/8 拍：每小节 6 个八分音符，分成两大拍——强 弱 弱 | 次强 弱 弱。' },
]

function TimeSignatureAnimation() {
  const { step, setStep, playing, toggle, reduced } = useAnimControl(METER_ANIM_STEPS.length, 2600)
  const { meter, caption } = METER_ANIM_STEPS[step]
  const def = timeSignature(meter)
  let offset = 0
  const groups = def.groups.map((size, groupIndex) => {
    const pulses = Array.from({ length: size }, (_, i) => ({
      index: offset + i,
      accent: def.accents[offset + i],
    }))
    offset += size
    return { groupIndex, pulses }
  })
  const multi = def.groups.length > 1
  return (
    <AnimShell
      step={step}
      total={METER_ANIM_STEPS.length}
      onSelect={setStep}
      caption={caption}
      playing={playing}
      onToggle={toggle}
      reduced={reduced}
    >
      <div className="anim-meter">
        <div className="anim-meter-head">
          <span className="meter-frac anim-meter-frac" aria-hidden="true">
            <strong>{def.numerator}</strong>
            <i />
            <strong>{def.denominator}</strong>
          </span>
          <div>
            <strong>{def.name}</strong>
            <span>{def.accentText}</span>
          </div>
        </div>
        <div className={`meter-groups anim-meter-groups ${multi ? 'is-multi' : ''}`}>
          {groups.map((group) => (
            <div key={group.groupIndex} className={`meter-group ${multi ? 'is-multi' : ''}`}>
              <div className="meter-group-pulses">
                {group.pulses.map(({ index, accent }) => (
                  <div
                    key={index}
                    className={`meter-pulse anim-meter-pulse ${
                      accent === 'strong' ? 'is-strong' : accent === 'medium' ? 'is-medium' : 'is-weak'
                    }`}
                  >
                    <span className="meter-pulse-num">{index + 1}</span>
                    <span className="meter-pulse-accent">{accentLabel(accent)}</span>
                  </div>
                ))}
              </div>
              {multi && <span className="meter-group-label">第 {group.groupIndex + 1} 大拍</span>}
            </div>
          ))}
        </div>
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 11. 节奏型                                                          */
/* ------------------------------------------------------------------ */

function RhythmPatternsAnimation() {
  const total = RHYTHM_PATTERNS.length
  const { step, setStep, playing, toggle, reduced } = useAnimControl(total, 2600)
  const pattern = RHYTHM_PATTERNS[step]
  const laidOut = layoutEvents(pattern.events)
  const accents = new Set(pattern.accentIndexes ?? [])
  const caption = `${pattern.name}：${pattern.description}`
  return (
    <AnimShell
      step={step}
      total={total}
      onSelect={setStep}
      caption={caption}
      playing={playing}
      onToggle={toggle}
      reduced={reduced}
    >
      <div className="anim-rhythm">
        <div className="anim-rhythm-head">
          <span className="anim-rhythm-tag">4/4 拍</span>
          <span className="anim-rhythm-count">{pattern.name}</span>
        </div>
        <div className="rhythm-beat-ruler rhythm-beat-ruler-anim" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => (
            <span key={n} className={`rhythm-beat-mark ${n === 1 ? 'is-strong' : ''}`}>
              {n}
            </span>
          ))}
        </div>
        <div className="rhythm-bar-blocks rhythm-bar-blocks-anim">
          {laidOut.map((item) => {
            const tone = noteTone(item.id)
            return (
              <div
                key={item.index}
                className={`rhythm-block ${accents.has(item.index) ? 'is-accent' : ''}`}
                style={
                  {
                    flexGrow: item.def.beats,
                    '--block-color': tone.color,
                    '--block-soft': tone.soft,
                    '--block-on': tone.onColor,
                  } as CSSProperties
                }
              >
                <NoteGlyph value={item.id} size={24} />
                <span className="rhythm-block-name">{item.def.short}</span>
                {accents.has(item.index) && <span className="rhythm-block-accent">重音</span>}
              </div>
            )
          })}
        </div>
        <p className="anim-rhythm-tip">{pattern.tip}</p>
      </div>
    </AnimShell>
  )
}

/* ------------------------------------------------------------------ */
/* 导出                                                                */
/* ------------------------------------------------------------------ */

export function LessonAnimation({ type }: { type: AnimationType }) {
  switch (type) {
    case 'noteNames':
      return <NoteNamesAnimation />
    case 'semitone':
      return <SemitoneAnimation />
    case 'rhythmValues':
      return <RhythmValuesAnimation />
    case 'timeSignature':
      return <TimeSignatureAnimation />
    case 'rhythmPatterns':
      return <RhythmPatternsAnimation />
    case 'interval':
      return <IntervalAnimation />
    case 'scale':
      return <ScaleAnimation />
    case 'triad':
      return <TriadAnimation />
    case 'progression':
      return <ProgressionAnimation />
    case 'circle':
      return <CircleAnimation />
    case 'seventh':
      return <SeventhAnimation />
    default:
      return null
  }
}
