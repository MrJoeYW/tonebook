import { useEffect } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { describeUnlockRequirement, getLesson, getNextLesson, getPreviousLesson } from '../content'
import type { Lesson } from '../content/types'
import { Icon } from '../components/Icon'
import { LessonAnimation } from '../components/LessonAnimation'
import { LessonInteractive } from '../components/LessonInteractive'
import { ListenButton } from '../components/ListenButton'
import { Quiz } from '../components/Quiz'
import { getLessonStatus, isLessonUnlocked } from '../progress/logic'
import { getLessonProgress, passThreshold, recordLessonVisit, setTaskDone } from '../progress/store'
import { useProgress } from '../progress/useProgress'
import { useDocumentTitle } from '../lib/hooks'
import { NotFoundPage } from './NotFoundPage'

function Callout({ title, children }: { title?: ReactNode; children?: ReactNode }) {
  return (
    <aside className="callout">
      <div className="callout-title">
        <Icon name="sparkle" size={15} />
        <span>{title ?? '小提示'}</span>
      </div>
      <div className="callout-body">{children}</div>
    </aside>
  )
}

const MDX_COMPONENTS = { Callout } as unknown as Record<string, ComponentType<Record<string, unknown>>>

function SectionHeader({ num, title, kicker, id }: { num: string; title: string; kicker: string; id: string }) {
  return (
    <div className="section-header">
      <span className="section-num" aria-hidden="true">
        {num}
      </span>
      <div>
        <h2 id={id}>{title}</h2>
        <p>{kicker}</p>
      </div>
    </div>
  )
}

const SECTIONS = [
  { id: 'explain', num: '01', label: '先理解' },
  { id: 'demo', num: '02', label: '看动画，听一听' },
  { id: 'practice', num: '03', label: '动手试试' },
  { id: 'quiz', num: '04', label: '小练习' },
  { id: 'task', num: '05', label: '课后任务' },
]

function scrollToSection(id: string) {
  const node = document.getElementById(id)
  node?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

function LockedLesson({ lesson }: { lesson: Lesson }) {
  const target = getLesson(lesson.unlock.lessonIds?.[0])
  return (
    <div className="page container narrow-page">
      <div className="locked-panel" data-testid="locked-panel">
        <span className="locked-icon" aria-hidden="true">
          <Icon name="lock" size={28} />
        </span>
        <span className="eyebrow">
          第 {lesson.number} 课 · {lesson.title}
        </span>
        <h1>这一课还没有解锁</h1>
        <p>
          请先完成 <strong>{describeUnlockRequirement(lesson)}</strong> 的小练习，达到 60% 的通过线后，本课会自动解锁。
        </p>
        <div className="locked-actions">
          {target && (
            <Link className="btn btn-primary" to={`/lesson/${target.id}`}>
              去完成第 {target.number} 课
              <Icon name="arrowRight" size={16} />
            </Link>
          )}
          <Link className="btn btn-outline" to="/">
            返回学习路径
          </Link>
        </div>
      </div>
    </div>
  )
}

export function LessonPage() {
  const { lessonId } = useParams()
  const lesson = getLesson(lessonId)
  const progress = useProgress()
  const lessonKey = lesson?.id
  useDocumentTitle(lesson ? `${lesson.number}. ${lesson.title}` : '找不到页面')

  useEffect(() => {
    if (lessonKey) recordLessonVisit(lessonKey)
  }, [lessonKey])

  if (!lesson) return <NotFoundPage />

  const status = getLessonStatus(progress, lesson)
  if (status === 'locked') return <LockedLesson lesson={lesson} />

  const lp = getLessonProgress(progress, lesson.id)
  const prev = getPreviousLesson(lesson.id)
  const next = getNextLesson(lesson.id)
  const Content = lesson.Content
  const nextUnlocked = next ? isLessonUnlocked(progress, next.unlock) : false
  const threshold = passThreshold(lesson.quiz.length)

  return (
    <div className="page lesson-page">
      <div className="container">
        <nav className="breadcrumb" aria-label="面包屑">
          <Link to="/">学习路径</Link>
          <span aria-hidden="true">/</span>
          <span>第 {lesson.number} 课</span>
        </nav>

        <div className="lesson-layout">
          <div className="lesson-main">
            <header className="lesson-header">
              <div className="lesson-header-top">
                <span className="lesson-module-tag">
                  <span>{lesson.moduleEn}</span>
                  {lesson.module}
                </span>
                <span className="lesson-num-big" aria-hidden="true">
                  {String(lesson.number).padStart(2, '0')}
                </span>
              </div>
              <h1>{lesson.title}</h1>
              <p className="lesson-subtitle-lead">{lesson.subtitle}</p>
              <div className="lesson-meta-row">
                <span>
                  <Icon name="clock" size={15} /> 约 {lesson.durationMin} 分钟
                </span>
                <span>
                  <Icon name="book" size={15} /> {lesson.difficulty}
                </span>
                <span>
                  <Icon name="target" size={15} /> {lesson.quiz.length} 道小练习
                </span>
                {lp.completed && (
                  <span className="meta-done">
                    <Icon name="check" size={14} /> 已完成{lp.bestScore !== null ? ` · 最好 ${lp.bestScore}%` : ''}
                  </span>
                )}
              </div>
              <div className="objectives-card">
                <span className="objectives-title">本课你将学会</span>
                <ul>
                  {lesson.objectives.map((o) => (
                    <li key={o}>
                      <Icon name="check" size={14} />
                      <span>{o}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </header>

            <section className="lesson-section" id="explain" aria-labelledby="sec-explain">
              <SectionHeader num="01" title="先理解" kicker="一段简短的原创讲解，配上图表和公式" id="sec-explain" />
              <div className="prose">
                <Content components={MDX_COMPONENTS} />
              </div>
            </section>

            <section className="lesson-section" id="demo" aria-labelledby="sec-demo">
              <SectionHeader num="02" title="看动画，听一听" kicker="先看音怎样移动，再用耳朵确认" id="sec-demo" />
              <div className="demo-card">
                <div className="demo-block">
                  <span className="block-label">动画演示</span>
                  <p className="demo-caption-top">{lesson.animation.caption}</p>
                  <LessonAnimation key={lesson.id} type={lesson.animation.type} />
                </div>
                <div className="listen-strip">
                  <div className="listen-strip-copy">
                    <span className="block-label">听一听</span>
                    <p>{lesson.audioExample.description}</p>
                  </div>
                  <ListenButton example={lesson.audioExample} label="听一听" />
                </div>
              </div>
            </section>

            <section className="lesson-section" id="practice" aria-labelledby="sec-practice">
              <SectionHeader num="03" title="动手试试" kicker="点击、聆听，观察同一组音在钢琴与指板上的样子" id="sec-practice" />
              <div className="interactive-card">
                <div className="interactive-card-head">
                  <div>
                    <span className="eyebrow">{lesson.interactive.title}</span>
                    <p>{lesson.interactive.description}</p>
                  </div>
                </div>
                <LessonInteractive key={lesson.id} lesson={lesson} />
              </div>
            </section>

            <section className="lesson-section" id="quiz" aria-labelledby="sec-quiz">
              <SectionHeader
                num="04"
                title="小练习"
                kicker={`共 ${lesson.quiz.length} 题 · 答完立即看到解析 · 答对至少 ${threshold} 题即可通过并解锁下一课`}
                id="sec-quiz"
              />
              <div className="quiz-card-wrap">
                <Quiz
                  key={lesson.id}
                  lesson={lesson}
                  nextLesson={next ? { id: next.id, number: next.number, title: next.title } : undefined}
                />
              </div>
            </section>

            <section className="lesson-section" id="task" aria-labelledby="sec-task">
              <SectionHeader num="05" title="课后任务" kicker="把这一课弹进手指里" id="sec-task" />
              <div className={`task-card ${lp.taskDone ? 'is-done' : ''}`}>
                <div className="task-copy">
                  <span className="task-label">动手任务</span>
                  <h3>{lesson.task}</h3>
                  {lesson.taskHint && <p>{lesson.taskHint}</p>}
                </div>
                <button
                  type="button"
                  className={`task-check ${lp.taskDone ? 'is-done' : ''}`}
                  aria-pressed={lp.taskDone}
                  onClick={() => setTaskDone(lesson.id, !lp.taskDone)}
                  data-testid="task-toggle"
                >
                  <span className="task-check-box" aria-hidden="true">
                    {lp.taskDone && <Icon name="check" size={14} />}
                  </span>
                  <span>{lp.taskDone ? '已完成这项练习' : '标记为已完成'}</span>
                </button>
              </div>
            </section>

            <nav className="lesson-footer-nav" aria-label="课程导航">
              {prev ? (
                <Link to={`/lesson/${prev.id}`} className="lesson-nav-card is-prev">
                  <span>
                    <Icon name="arrowLeft" size={15} /> 上一课
                  </span>
                  <strong>
                    第 {prev.number} 课 · {prev.title}
                  </strong>
                </Link>
              ) : (
                <Link to="/" className="lesson-nav-card is-prev">
                  <span>
                    <Icon name="arrowLeft" size={15} /> 课程起点
                  </span>
                  <strong>返回学习路径</strong>
                </Link>
              )}
              {next ? (
                nextUnlocked ? (
                  <Link to={`/lesson/${next.id}`} className="lesson-nav-card is-next" data-testid="next-lesson-link">
                    <span>
                      下一课 <Icon name="arrowRight" size={15} />
                    </span>
                    <strong>
                      第 {next.number} 课 · {next.title}
                    </strong>
                  </Link>
                ) : (
                  <div className="lesson-nav-card is-next is-locked" data-testid="next-lesson-locked">
                    <span>
                      <Icon name="lock" size={13} /> 下一课
                    </span>
                    <strong>
                      第 {next.number} 课 · {next.title}
                    </strong>
                    <small>完成本课小练习后解锁</small>
                  </div>
                )
              ) : (
                <Link to="/" className="lesson-nav-card is-next">
                  <span>
                    全部完成 <Icon name="sparkle" size={15} />
                  </span>
                  <strong>返回学习路径</strong>
                </Link>
              )}
            </nav>
          </div>

          <aside className="lesson-aside" aria-label="本课导航">
            <div className="aside-card">
              <span className="aside-title">本课导航</span>
              <ol className="aside-nav">
                {SECTIONS.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => scrollToSection(s.id)}>
                      <span>{s.num}</span>
                      {s.label}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <div className="aside-card">
              <span className="aside-title">本课状态</span>
              <div className="aside-status-row">
                <span className={`status-dot ${lp.completed ? 'is-done' : ''}`} aria-hidden="true" />
                {lp.completed ? '已通过小练习' : '尚未通过小练习'}
              </div>
              <div className="aside-status-row">
                <span className={`status-dot ${lp.taskDone ? 'is-done' : ''}`} aria-hidden="true" />
                {lp.taskDone ? '课后任务已完成' : '课后任务未完成'}
              </div>
              {lp.bestScore !== null && (
                <p className="aside-best">
                  最好成绩：{lp.bestScore}%{lp.attempts > 0 ? ` · 已练习 ${lp.attempts} 次` : ''}
                </p>
              )}
              <p className="aside-note">进度与错题会自动保存在这台设备的浏览器里。</p>
            </div>
            {lesson.prerequisites.length > 0 && (
              <div className="aside-card">
                <span className="aside-title">前置课程</span>
                <ul className="aside-prereq">
                  {lesson.prerequisites.map((id) => {
                    const l = getLesson(id)
                    return l ? (
                      <li key={id}>
                        <Link to={`/lesson/${l.id}`}>
                          第 {l.number} 课 · {l.title}
                        </Link>
                      </li>
                    ) : null
                  })}
                </ul>
              </div>
            )}
            <div className="aside-card">
              <span className="aside-title">复习标签</span>
              <div className="aside-tags">
                {lesson.reviewTags.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
