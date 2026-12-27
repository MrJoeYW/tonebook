import { useState } from 'react'
import { Link } from 'react-router-dom'
import { describeUnlockRequirement, TOTAL_QUIZ_QUESTIONS, lessonIds, lessons, lessonsById, modules } from '../content'
import { TOOLS } from '../content/tools'
import type { Lesson } from '../content/types'
import { getLessonStatus, countCompletedLessons } from '../progress/logic'
import { clearMistakes, exportProgress, getLessonProgress, importProgress } from '../progress/store'
import type { ProgressState } from '../progress/store'
import { useProgress } from '../progress/useProgress'
import { useDocumentTitle } from '../lib/hooks'
import { Icon } from '../components/Icon'
import { ToolCard } from '../components/ToolCard'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function HeroArt() {
  const whiteKeys = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C']
  const highlights: Record<number, { soft: string; color: string; on: string; solfege: string }> = {
    0: { soft: '#FFE4D1', color: '#C2410C', on: '#FFF8F1', solfege: 'Do' },
    2: { soft: '#FFE0EB', color: '#BE185D', on: '#FFF7FA', solfege: 'Mi' },
    4: { soft: '#DCE9FF', color: '#1D5FBF', on: '#F5F9FF', solfege: 'Sol' },
  }
  const blackAfter = [0, 1, 3, 4, 5]
  const rulerColors: Record<number, string> = { 0: '#C2410C', 4: '#BE185D', 7: '#1D5FBF' }
  const rulerLabels: Record<number, string> = { 0: 'C', 4: 'E', 7: 'G' }
  return (
    <div className="hero-art" aria-hidden="true">
      <span className="hero-blob hero-blob-a" />
      <span className="hero-blob hero-blob-b" />

      <div className="hero-card hero-card-chord">
        <div className="hero-card-head">
          <span>今日和弦</span>
          <span className="hero-chip">C 大三和弦</span>
        </div>
        <div className="hero-chord-symbol">C</div>
        <div className="hero-note-row">
          <div className="hero-note" style={{ background: '#FFE4D1', color: '#C2410C', borderColor: '#E9A27C' }}>
            <strong>C</strong>
            <span>根音 · Do</span>
          </div>
          <div className="hero-note" style={{ background: '#FFE0EB', color: '#BE185D', borderColor: '#E9A0BC' }}>
            <strong>E</strong>
            <span>三度 · Mi</span>
          </div>
          <div className="hero-note" style={{ background: '#DCE9FF', color: '#1D5FBF', borderColor: '#9BBEFA' }}>
            <strong>G</strong>
            <span>五度 · Sol</span>
          </div>
        </div>
        <div className="hero-ruler">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className={`hero-ruler-dot ${rulerColors[i] ? 'is-lit' : ''}`} style={rulerColors[i] ? { background: rulerColors[i] } : undefined}>
              {rulerLabels[i] ?? ''}
            </span>
          ))}
        </div>
        <div className="hero-card-foot">
          <span>根音 + 大三度 + 小三度</span>
          <span>12 个半音里取 3 个</span>
        </div>
      </div>

      <div className="hero-card hero-card-keys">
        <svg viewBox="0 0 300 130" className="hero-keys-svg">
          {whiteKeys.map((name, i) => {
            const hl = highlights[i]
            return (
              <g key={i}>
                <rect x={i * 37 + 2} y={2} width={35} height={118} rx={5} fill={hl ? hl.soft : '#FFFCF6'} stroke="#D8CCBA" strokeWidth={1.2} />
                {hl && <rect x={i * 37 + 8} y={108} width={23} height={5} rx={2.5} fill={hl.color} />}
                <text x={i * 37 + 19.5} y={hl ? 88 : 102} textAnchor="middle" fontSize={16} fontWeight={700} fill={hl ? hl.color : '#5B5046'}>
                  {name}
                </text>
                {hl && (
                  <text x={i * 37 + 19.5} y={102} textAnchor="middle" fontSize={9} fill={hl.color} opacity={0.9}>
                    {hl.solfege}
                  </text>
                )}
              </g>
            )
          })}
          {blackAfter.map((i) => (
            <rect key={i} x={(i + 1) * 37 - 9} y={2} width={21} height={72} rx={4} fill="#26201A" />
          ))}
        </svg>
        <div className="hero-keys-caption">
          <span className="hero-listen-pill">
            <Icon name="play" size={10} />
            听一听
          </span>
          <span>点一下，就会响</span>
        </div>
      </div>

      <div className="hero-stamp">
        <strong>{lessons.length}</strong>
        <span>节原创小课</span>
        <small>音名 · 节奏 · 和声</small>
      </div>
    </div>
  )
}

function LessonCard({ lesson, progress }: { lesson: Lesson; progress: ProgressState }) {
  const status = getLessonStatus(progress, lesson)
  const lp = getLessonProgress(progress, lesson.id)
  const locked = status === 'locked'
  const requireText = describeUnlockRequirement(lesson)
  const body = (
    <>
      <div className="lesson-card-top">
        <span className="lesson-num">{pad2(lesson.number)}</span>
        <span className={`lesson-status lesson-status-${status}`}>
          {status === 'completed' ? (
            <>
              <Icon name="check" size={13} /> 已完成
              {lp.bestScore !== null ? ` · 最好 ${lp.bestScore}%` : ''}
            </>
          ) : status === 'available' ? (
            lp.visited ? '继续学习' : '可以开始'
          ) : (
            <>
              <Icon name="lock" size={13} /> 未解锁
            </>
          )}
        </span>
      </div>
      <div className="lesson-card-body">
        <h3>{lesson.title}</h3>
        <p className="lesson-subtitle">{lesson.subtitle}</p>
        <p className="lesson-summary">{lesson.summary}</p>
      </div>
      <div className="lesson-tags">
        {lesson.keywords.slice(0, 4).map((k) => (
          <span key={k}>{k}</span>
        ))}
      </div>
      <div className="lesson-card-foot">
        <span className="lesson-meta">
          <Icon name="clock" size={14} /> {lesson.durationMin} 分钟
        </span>
        <span className="lesson-meta">{lesson.difficulty}</span>
        <span className="lesson-meta">{lesson.quiz.length} 道练习</span>
        <span className="lesson-cta">
          {locked
            ? `完成${requireText}后解锁`
            : status === 'completed'
              ? '复习本课'
              : '开始学习'}
          {!locked && <Icon name="arrowRight" size={15} />}
        </span>
      </div>
    </>
  )

  if (locked) {
    return (
      <div className="lesson-card is-locked" aria-disabled="true" data-testid={`lesson-card-${lesson.number}`}>
        {body}
      </div>
    )
  }

  return (
    <Link to={`/lesson/${lesson.id}`} className={`lesson-card is-${status}`} data-testid={`lesson-card-${lesson.number}`}>
      {body}
    </Link>
  )
}

function ProgressBackup() {
  const [exportText, setExportText] = useState('')
  const [importText, setImportText] = useState('')
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const handleExport = () => {
    setExportText(exportProgress())
    setMessage(null)
  }

  const handleCopy = async () => {
    const text = exportText || exportProgress()
    setExportText(text)
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(text)
      setMessage({ kind: 'ok', text: '已复制到剪贴板。可以粘贴到备忘录或聊天窗口保存。' })
    } catch {
      setMessage({ kind: 'err', text: '复制失败：请长按或手动全选上面的文本框复制。' })
    }
  }

  const handleDownload = () => {
    const text = exportText || exportProgress()
    setExportText(text)
    try {
      const blob = new Blob([text], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'tonebook-progress.json'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setMessage({ kind: 'ok', text: '已生成 tonebook-progress.json。如果当前环境没有开始下载，请改用“复制”。' })
    } catch {
      setMessage({ kind: 'err', text: '当前环境不支持下载文件，请使用“复制”。' })
    }
  }

  const handleImport = () => {
    const result = importProgress(importText)
    if (result.ok) {
      setMessage({ kind: 'ok', text: '进度已导入，已替换为备份里的学习记录。' })
      setImportText('')
    } else {
      setMessage({ kind: 'err', text: result.error })
    }
  }

  return (
    <details className="backup-details" data-testid="progress-backup">
      <summary>
        <span>备份与恢复学习进度</span>
        <small>导出 / 导入 JSON；换设备或清除数据前先备份</small>
      </summary>
      <div className="backup-body">
        <div className="backup-col">
          <h4>导出当前进度</h4>
          <p>把学习进度、错题本、听音统计和工具设置打包成一段 JSON。手机端建议用“复制”保存到备忘录或聊天窗口。</p>
          <div className="backup-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={handleExport} data-testid="progress-export">
              生成备份
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleCopy} data-testid="progress-copy">
              复制
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleDownload} data-testid="progress-download">
              下载 .json
            </button>
          </div>
          <textarea
            className="backup-text"
            readOnly
            value={exportText}
            placeholder="点击“生成备份”后，这里会显示进度 JSON，再点“复制”或“下载 .json”。"
            aria-label="导出的进度 JSON"
            rows={4}
            onFocus={(event) => {
              if (!exportText) setExportText(exportProgress())
              event.currentTarget.select()
            }}
            data-testid="progress-export-text"
          />
        </div>
        <div className="backup-col">
          <h4>导入备份</h4>
          <p>把之前复制的 JSON 粘贴到下面。导入会整体替换这台设备上的当前进度，请确认内容正确。</p>
          <textarea
            className="backup-text"
            value={importText}
            onChange={(event) => setImportText(event.target.value)}
            placeholder="在这里粘贴进度 JSON"
            aria-label="要导入的进度 JSON"
            rows={4}
            data-testid="progress-import-text"
          />
          <div className="backup-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleImport}
              disabled={!importText.trim()}
              data-testid="progress-import"
            >
              导入并覆盖当前进度
            </button>
          </div>
        </div>
        <div className="feedback-row backup-feedback" aria-live="polite">
          {message && (
            <div
              className={`feedback ${message.kind === 'ok' ? 'feedback-ok' : 'feedback-err'}`}
              data-testid="progress-backup-message"
            >
              {message.text}
            </div>
          )}
        </div>
      </div>
    </details>
  )
}

function formatDay(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
  } catch {
    return ''
  }
}

export function HomePage() {
  useDocumentTitle('把乐理弹给你听')
  const progress = useProgress()
  const completedCount = countCompletedLessons(progress, lessonIds)
  const percent = Math.round((completedCount / lessons.length) * 100)
  const allCompleted = completedCount === lessons.length
  const nextLesson = lessons.find((l) => getLessonStatus(progress, l) === 'available') ?? (allCompleted ? lessons[lessons.length - 1] : lessons[0])
  const lastVisited = progress.lastLessonId ? lessonsById[progress.lastLessonId] : undefined
  const lastLesson = lessons[lessons.length - 1]
  const started = completedCount > 0 || Boolean(lastVisited)

  const ctaLabel =
    completedCount === 0
      ? `从第 1 课开始 · ${lessons[0].title}`
      : allCompleted
        ? `全部完成，复习第 ${lastLesson.number} 课`
        : `继续第 ${nextLesson.number} 课 · ${nextLesson.title}`

  const overviewTitle =
    completedCount === 0
      ? '还没有开始？从第一课出发'
      : allCompleted
        ? '全部课程完成，接下来交给工具箱'
        : `已完成 ${completedCount} / ${lessons.length} 课，按自己的节奏继续`
  const overviewText =
    completedCount === 0
      ? '每节课大约 12–22 分钟：读一小段、看一个动画、听一听、动手点一点，再做几道即时反馈的小练习。'
      : allCompleted
        ? '你已经走完从音名、节奏节拍到七和弦、转位与基础调式的路线。可以重做任意一课，或到听音练习里继续磨耳朵。'
        : `${lastVisited && lastVisited.id !== nextLesson.id ? `上次看到第 ${lastVisited.number} 课；` : ''}下一课是第 ${nextLesson.number} 课「${nextLesson.title}」，通过小练习后会自动解锁再下一课。`

  const ear = progress.earTraining
  const earAccuracy = ear.total > 0 ? Math.round((ear.correct / ear.total) * 100) : 0
  const radius = 26
  const circumference = 2 * Math.PI * radius
  const dash = (percent / 100) * circumference

  return (
    <div className="page home-page">
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="eyebrow hero-eyebrow">交互式中文乐理 · 零基础也能跟上</span>
            <h1>
              把乐理，
              <br />
              <span className="hero-em">弹</span>给你听。
            </h1>
            <p className="hero-lead">
              {lessons.length} 节原创小课，从七个音名、节奏节拍一路走到七和弦、转位与基础调式。每一课都能点一点、听一听，再顺手做几道题——让规则变成耳朵里的声音。
            </p>
            <div className="hero-actions">
              <Link className="btn btn-primary btn-lg" to={`/lesson/${nextLesson.id}`}>
                {ctaLabel}
                <Icon name="arrowRight" size={17} />
              </Link>
              <Link className="btn btn-outline btn-lg" to="/tools">
                打开工具箱
              </Link>
            </div>
            <ul className="hero-facts" aria-label="站内内容概览">
              <li><strong>{lessons.length}</strong> 节原创课程</li>
              <li><strong>{TOOLS.length}</strong> 个交互工具</li>
              <li><strong>{TOTAL_QUIZ_QUESTIONS}</strong> 道即时反馈练习</li>
              <li>无需登录</li>
            </ul>
          </div>
          <HeroArt />
        </div>
      </section>

      <section className="container continue-wrap" aria-label="学习进度">
        <div className="continue-card">
          <div className="continue-ring" role="img" aria-label={`学习进度 ${percent}%`}>
            <svg viewBox="0 0 64 64" width="68" height="68">
              <circle cx="32" cy="32" r={radius} fill="none" stroke="#E7DDCD" strokeWidth="7" />
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                stroke="#1F4D3F"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${circumference - dash}`}
                transform="rotate(-90 32 32)"
              />
            </svg>
            <span>{percent}%</span>
          </div>
          <div className="continue-copy">
            <span className="eyebrow">你的学习进度 · 已保存在本机</span>
            <h2>{overviewTitle}</h2>
            <p>{overviewText}</p>
          </div>
          <Link className="btn btn-primary continue-cta" to={`/lesson/${nextLesson.id}`}>
            {started ? (allCompleted ? `复习第 ${lastLesson.number} 课` : `继续第 ${nextLesson.number} 课`) : '开始第 1 课'}
            <Icon name="arrowRight" size={16} />
          </Link>
        </div>
      </section>

      <section className="container path-section" id="path" aria-labelledby="path-heading">
        <div className="section-heading">
          <div>
            <span className="eyebrow">学习路径</span>
            <h2 id="path-heading">{modules.length} 个模块，{lessons.length} 个小台阶</h2>
            <p>建议按顺序学习：每课的小练习达到 60% 即通过，并解锁下一课。每一课都包含讲解、动画、听一听、可点击的乐器、小练习和课后任务。</p>
          </div>
        </div>

        <div className="path-modules">
          {modules.map((mod, index) => (
            <section key={mod.name} className="module-block" aria-labelledby={`module-title-${index}`}>
              <div className="module-head">
                <span className="module-index">模块 {pad2(index + 1)}</span>
                <div className="module-title-wrap">
                  <h3 id={`module-title-${index}`}>
                    {mod.name}
                    <span>{mod.nameEn}</span>
                  </h3>
                  <p>{mod.description}</p>
                </div>
              </div>
              <div className="lesson-grid">
                {mod.lessons.map((lesson) => (
                  <LessonCard key={lesson.id} lesson={lesson} progress={progress} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>

      <section className="container home-tools" aria-labelledby="home-tools-heading">
        <div className="section-heading section-heading-row">
          <div>
            <span className="eyebrow">工具箱</span>
            <h2 id="home-tools-heading">六件随手可用的小乐器</h2>
            <p>不用按顺序，随时打开。课程里选中的音调、和弦或音阶会被带进工具里；节拍器和调音器随时可以单独使用。</p>
          </div>
          <Link to="/tools" className="btn btn-outline">
            查看全部工具
            <Icon name="arrowRight" size={15} />
          </Link>
        </div>
        <div className="tool-grid">
          {TOOLS.map((tool) => (
            <ToolCard key={tool.id} tool={tool} compact />
          ))}
        </div>
      </section>

      <section className="container records-section" aria-labelledby="records-heading">
        <div className="section-heading">
          <div>
            <span className="eyebrow">学习记录</span>
            <h2 id="records-heading">错题本与听音统计</h2>
            <p>练习中答错的题目会连同具体原因一起保存在浏览器本地，刷新页面也不会丢失。</p>
          </div>
        </div>
        <div className="records-grid">
          <div className="record-card mistakes-card">
            <div className="record-card-head">
              <h3>
                错题本 <span>{progress.mistakes.length} 题</span>
              </h3>
              {progress.mistakes.length > 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={clearMistakes}>
                  清空错题本
                </button>
              )}
            </div>
            {progress.mistakes.length === 0 ? (
              <p className="record-empty">还没有错题。做错的小练习与听音题会自动收进这里，并附上解析。</p>
            ) : (
              <ul className="mistake-list" data-testid="mistake-list">
                {progress.mistakes.slice(0, 4).map((m) => (
                  <li key={m.id} className="mistake-item">
                    <div className="mistake-top">
                      <span className="mistake-source">{m.source === 'lesson' ? '课程练习' : '听音练习'}</span>
                      <span className="mistake-date">{formatDay(m.createdAt)}</span>
                    </div>
                    <p className="mistake-prompt">{m.prompt}</p>
                    <p className="mistake-compare">
                      <span>你的答案：{m.chosen}</span>
                      <span>正确答案：{m.correct}</span>
                    </p>
                    <p className="mistake-explain">{m.explanation}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="record-card ear-summary-card">
            <div className="record-card-head">
              <h3>听音练习</h3>
              <Link to="/tools/ear-training?tab=practice" className="text-link">
                去练习 <Icon name="arrowRight" size={14} />
              </Link>
            </div>
            <div className="ear-summary-stats">
              <div>
                <span className="control-label">累计作答</span>
                <strong>{ear.total}</strong>
              </div>
              <div>
                <span className="control-label">正确率</span>
                <strong>{earAccuracy}%</strong>
              </div>
              <div>
                <span className="control-label">最佳连对</span>
                <strong>{ear.bestStreak}</strong>
              </div>
            </div>
            <p className="record-empty">听音练习可以反复尝试：先播放两个音，再从六个常用音程里选择答案，答错也会给出两个实际音名作为解析。</p>
            <Link to="/tools/ear-training?tab=practice" className="btn btn-outline btn-sm">
              打开听音练习
            </Link>
          </div>
        </div>

        <ProgressBackup />
      </section>
    </div>
  )
}
