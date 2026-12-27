import { useState } from 'react'
import { Link } from 'react-router-dom'
import { lessons } from '../content'
import { countCompletedLessons } from '../progress/logic'
import { clearMistakes, exportProgress, importProgress } from '../progress/store'
import { useProgress } from '../progress/useProgress'
import { useDocumentTitle } from '../lib/hooks'
import { Icon } from '../components/Icon'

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
      </summary>
      <div className="backup-body">
        <div className="backup-col">
          <h4>导出当前进度</h4>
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
            placeholder="点击“生成备份”后显示 JSON"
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
          <textarea
            className="backup-text"
            value={importText}
            onChange={(event) => setImportText(event.target.value)}
            placeholder="粘贴进度 JSON"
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

export function MePage() {
  useDocumentTitle('我的')
  const progress = useProgress()
  const completedCount = countCompletedLessons(progress, lessons.map((l) => l.id))
  const percent = Math.round((completedCount / lessons.length) * 100)
  const allCompleted = completedCount === lessons.length
  const nextLesson = lessons.find((l) => !progress.lessons[l.id]?.completed) ?? lessons[lessons.length - 1]
  const ear = progress.earTraining
  const earAccuracy = ear.total > 0 ? Math.round((ear.correct / ear.total) * 100) : 0

  return (
    <div className="page me-page">
      <section className="page-hero">
        <div className="container">
          <span className="eyebrow">我的 · PROFILE</span>
          <h1>学习记录</h1>
        </div>
      </section>

      <div className="container">
        <section className="me-overview" aria-label="学习概览">
          <div className="me-stat-card me-stat-progress">
            <span className="control-label">课程进度</span>
            <strong data-testid="me-progress-count">
              {completedCount} <small>/ {lessons.length} 课</small>
            </strong>
            <span className="me-progress-track" aria-hidden="true">
              <i style={{ width: `${percent}%` }} />
            </span>
            {!allCompleted && <p>{`下一课：第 ${nextLesson.number} 课 · ${nextLesson.title}`}</p>}
            <Link className="btn btn-primary btn-sm" to={`/lesson/${nextLesson.id}`}>
              {allCompleted ? `复习第 ${nextLesson.number} 课` : `继续第 ${nextLesson.number} 课`}
              <Icon name="arrowRight" size={14} />
            </Link>
          </div>
          <div className="me-stat-card">
            <span className="control-label">错题本</span>
            <strong>
              {progress.mistakes.length} <small>题</small>
            </strong>
          </div>
          <div className="me-stat-card">
            <span className="control-label">听音练习</span>
            <strong>
              {earAccuracy}% <small>正确率</small>
            </strong>
            <p>
              累计作答 {ear.total} 题 · 最佳连对 {ear.bestStreak}
            </p>
            <Link to="/tools/ear-training?tab=practice" className="text-link">
              去练习 <Icon name="arrowRight" size={14} />
            </Link>
          </div>
        </section>

        <section className="records-section" aria-labelledby="records-heading">
          <div className="section-heading">
            <div>
              <span className="eyebrow">学习记录</span>
              <h2 id="records-heading">错题本与听音统计</h2>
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
                <p className="record-empty">还没有错题</p>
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
              <Link to="/tools/ear-training?tab=practice" className="btn btn-outline btn-sm">
                打开听音练习
              </Link>
            </div>
          </div>

          <ProgressBackup />
        </section>
      </div>
    </div>
  )
}
