import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { useSearchParams } from 'react-router-dom'
import { audioEngine } from '../../audio/engine'
import type { AudioExample } from '../../audio/playExample'
import { usePersistentState } from '../../lib/hooks'
import { CIRCLE_MAJORS, keyInfo, neighborKeys } from '../../music/circle'
import { buildDiatonicChords, buildMinorDiatonicChords } from '../../music/diatonic'
import type { DiatonicChord } from '../../music/model'
import { pcOf } from '../../music/pitch'
import { buildScale, scalePlayback } from '../../music/scales'
import { CircleWheel } from '../CircleWheel'
import { ListenButton } from '../ListenButton'
import { OpenInToolButton } from '../OpenInToolButton'
import { PressButton } from '../PressButton'

export type CircleView = 'major' | 'minor'

interface CircleState {
  major: string
  view: CircleView
}

export interface CircleExplorerProps {
  /** 是否把选择同步到 URL 查询参数（?major=G&view=major），工具页使用 */
  syncUrl?: boolean
  /** 课程内使用 sessionStorage 保留选择 */
  persistKey?: string
  defaultMajor?: string
  defaultView?: CircleView
  fromLessonId?: string
  showToolLink?: boolean
  className?: string
}

function isValidMajor(value: string | null | undefined): value is string {
  if (!value) return false
  return (CIRCLE_MAJORS as readonly string[]).includes(value) || value === 'Gb'
}

function sanitize(value: Partial<CircleState> | undefined): CircleState {
  const major = isValidMajor(value?.major) ? (value?.major as string) : 'C'
  const view: CircleView = value?.view === 'minor' ? 'minor' : 'major'
  return { major, view }
}

/**
 * 五度圈探索器（第 7 课交互与工具箱共用）：
 * 点击圆盘切换调，调号、关系大小调、音阶与七个调内和弦同步更新。
 */
export function CircleExplorer({
  syncUrl = false,
  persistKey = 'lesson-7-circle-explorer',
  defaultMajor = 'C',
  defaultView = 'major',
  fromLessonId,
  showToolLink = false,
  className,
}: CircleExplorerProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const fallback: CircleState = sanitize({ major: defaultMajor, view: defaultView })
  const [stored, setStored] = usePersistentState<CircleState>(persistKey, fallback)
  const storedSafe = sanitize(stored)

  const urlMajor = searchParams.get('major')
  const urlView = searchParams.get('view')
  const state: CircleState = syncUrl
    ? sanitize({
        major: isValidMajor(urlMajor) ? urlMajor : storedSafe.major,
        view: urlView === 'minor' || urlView === 'major' ? urlView : storedSafe.view,
      })
    : storedSafe
  const { major, view } = state

  const [selectedChord, setSelectedChord] = useState<number | null>(null)

  const apply = (next: Partial<CircleState>) => {
    const merged: CircleState = { major: next.major ?? major, view: next.view ?? view }
    setSelectedChord(null)
    setStored(merged)
    if (syncUrl) {
      const params = new URLSearchParams(searchParams)
      params.set('major', merged.major)
      params.set('view', merged.view)
      setSearchParams(params, { replace: true })
    }
  }

  const info = keyInfo(major)
  const neighbors = neighborKeys(major)
  const altInfo = info.enharmonic ? keyInfo(info.enharmonic) : null

  const selection = useMemo(
    () => (view === 'major' ? buildScale(major, 'major') : buildScale(info.minorRoot, 'minor')),
    [major, view, info.minorRoot],
  )
  const chords: DiatonicChord[] = useMemo(
    () => (view === 'major' ? buildDiatonicChords(major) : buildMinorDiatonicChords(major)),
    [major, view],
  )
  const scaleRootPc = pcOf(selection.root)
  const baseMidi = 60 + scaleRootPc
  const playback = scalePlayback(selection)

  useEffect(() => {
    setSelectedChord(null)
  }, [major, view])

  const title = view === 'major' ? `${info.majorPretty} 大调` : `${info.minorRootPretty} 小调`
  const relation = view === 'major' ? `关系小调：${info.minorLabel}` : `关系大调：${info.majorPretty} 大调`

  const playChord = (chord: DiatonicChord, index: number) => {
    setSelectedChord(index)
    const midis = (chord.selection.voicing ?? []).map((v) => v.midi)
    audioEngine.resume()
    audioEngine.playChord(midis, { duration: 1.3, timbre: 'piano' })
  }

  const progressionChords = [chords[0], chords[3], chords[4], chords[0]]
  const example: AudioExample = {
    description: `先听${selection.label}，再听 ${progressionChords.map((c) => c?.roman).join('–')}`,
    groups: [
      { label: `${selection.symbol} · 音阶上行`, notes: playback.up.map((v) => v.withOctave), style: 'sequence', noteMs: 320 },
      ...progressionChords
        .filter((c): c is DiatonicChord => Boolean(c))
        .map((c, i) => ({
          label: `${c.roman} 级 · ${c.symbol}（${c.label}）`,
          notes: (c.selection.voicing ?? []).map((v) => v.withOctave),
          style: 'chord' as const,
          holdSeconds: i === 3 ? 1.3 : 0.95,
        })),
    ],
  }

  const centerLabel =
    view === 'major'
      ? {
          root: info.majorPretty,
          sub: '大调',
          signature: info.accidentalCount === 0 ? '无升降号' : `${info.shortSignature} 调号`,
        }
      : {
          root: info.minorRootPretty,
          sub: '小调',
          signature: `关系大调 ${info.majorPretty}`,
        }

  return (
    <div className={`circle-explorer ${className ?? ''}`} data-major={major} data-view={view}>
      <div className="circle-stage">
        <CircleWheel
          selectedIndex={info.index}
          onSelect={(index) => {
            const slotMajor = CIRCLE_MAJORS[index]
            apply({ major: slotMajor })
          }}
          highlightMinor={view === 'minor'}
          centerLabel={centerLabel}
          ariaLabel="五度圈：点击或使用方向键选择调"
          testId="circle-wheel"
        />
        <div className="circle-wheel-captions" aria-hidden="true">
          <span><i className="ring-dot ring-dot-outer" />外圈：大调</span>
          <span><i className="ring-dot ring-dot-inner" />内圈：关系小调</span>
          <span>顺时针 = 上行纯五度</span>
        </div>
      </div>

      <div className="circle-detail">
        <div className="circle-detail-head">
          <div>
            <span className="eyebrow">{view === 'major' ? '大调' : '关系小调'}</span>
            <h3 data-testid="circle-title">{title}</h3>
            <p className="circle-relation" data-testid="circle-relation">{relation}</p>
          </div>
          <div className="segmented segmented-sm" role="group" aria-label="切换大调或关系小调">
            <button
              type="button"
              className={`segment segment-sm ${view === 'major' ? 'is-active' : ''}`}
              aria-pressed={view === 'major'}
              onClick={() => apply({ view: 'major' })}
            >
              大调
            </button>
            <button
              type="button"
              className={`segment segment-sm ${view === 'minor' ? 'is-active' : ''}`}
              aria-pressed={view === 'minor'}
              onClick={() => apply({ view: 'minor' })}
            >
              关系小调
            </button>
          </div>
        </div>

        <div className="signature-card" data-testid="circle-signature">
          <div className="signature-main">
            <span className="control-label">调号</span>
            <strong>{info.signatureZh}</strong>
          </div>
          {altInfo && (
            <div className="enharmonic-toggle" role="group" aria-label="选择等音调写法">
              <button
                type="button"
                className={`note-choice ${major === info.major ? 'is-active' : ''}`}
                aria-pressed={major === info.major}
                onClick={() => apply({ major: info.major })}
              >
                {info.majorPretty} 大调（{info.shortSignature}）
              </button>
              <button
                type="button"
                className={`note-choice ${major === altInfo.major ? 'is-active' : ''}`}
                aria-pressed={major === altInfo.major}
                onClick={() => apply({ major: altInfo.major })}
              >
                {altInfo.majorPretty} 大调（{altInfo.shortSignature}）
              </button>
            </div>
          )}
        </div>

        <div className="neighbor-row">
          <button
            type="button"
            className="neighbor-card"
            onClick={() => apply({ major: neighbors.counterClockwise.major })}
            data-testid="circle-neighbor-left"
          >
            <span className="neighbor-dir">← 逆时针 · 上行纯四度 · 下属调方向</span>
            <strong>{neighbors.counterClockwise.majorPretty} 大调</strong>
            <span className="neighbor-sig">{neighbors.counterClockwise.signatureZh}</span>
          </button>
          <button
            type="button"
            className="neighbor-card"
            onClick={() => apply({ major: neighbors.clockwise.major })}
            data-testid="circle-neighbor-right"
          >
            <span className="neighbor-dir">顺时针 · 上行纯五度 · 属调方向 →</span>
            <strong>{neighbors.clockwise.majorPretty} 大调</strong>
            <span className="neighbor-sig">{neighbors.clockwise.signatureZh}</span>
          </button>
        </div>

        <section className="circle-section" aria-label="音阶">
          <div className="circle-section-head">
            <h4>音阶 <span>{selection.label}</span></h4>
            <span className="circle-formula">{selection.formula}</span>
          </div>
          <div className="scale-note-row" data-testid="circle-scale-notes">
            {selection.notes.map((note, i) => {
              const semitone = (note.pc - scaleRootPc + 12) % 12
              return (
                <PressButton
                  key={`${note.name}-${i}`}
                  type="button"
                  className="scale-note-chip"
                  style={{ '--chip-color': note.color, '--chip-soft': note.soft } as CSSProperties}
                  onPress={() => {
                    audioEngine.resume()
                    audioEngine.playNote(baseMidi + semitone, { duration: 0.8, timbre: 'piano' })
                  }}
                  aria-label={`第 ${i + 1} 级 ${note.pretty}，${note.solfege}，点击播放`}
                  data-testid={`circle-scale-note-${i}`}
                  data-note={note.name}
                >
                  <span className="scale-note-degree">{i + 1}</span>
                  <strong>{note.pretty}</strong>
                  <span className="scale-note-solfege">{note.solfege}</span>
                </PressButton>
              )
            })}
          </div>
        </section>

        <section className="circle-section" aria-label="调内和弦">
          <div className="circle-section-head">
            <h4>调内三和弦 <span>{view === 'major' ? '每个音级上叠出的三和弦' : '自然小调的七个三和弦'}</span></h4>
          </div>
          <div className="circle-chord-grid" data-testid="circle-chord-list">
            {chords.map((chord, i) => (
              <PressButton
                key={`${chord.symbol}-${i}`}
                type="button"
                className={`circle-chord ${selectedChord === i ? 'is-active' : ''}`}
                aria-pressed={selectedChord === i}
                onPress={() => playChord(chord, i)}
                data-testid={`circle-chord-${i}`}
                data-symbol={chord.symbol}
              >
                <span className="circle-chord-roman">{chord.roman}</span>
                <strong>{chord.symbol}</strong>
                <span className="circle-chord-name">{chord.qualityId === 'major' ? '大三和弦' : chord.qualityId === 'minor' ? '小三和弦' : '减三和弦'}</span>
              </PressButton>
            ))}
          </div>
        </section>

        <div className="circle-actions">
          <ListenButton example={example} label="听这条调的音阶与进行" size="sm" showDescription={false} />
          {showToolLink && (
            <OpenInToolButton
              tool="circle"
              params={{ major, view }}
              fromLessonId={fromLessonId}
              label="在五度圈工具中打开"
            />
          )}
        </div>
      </div>
    </div>
  )
}
