import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Lesson, PianoKeyQuestion, QuizQuestion } from '../content/types'
import { audioEngine } from '../audio/engine'
import { usePrefersReducedMotion } from '../lib/hooks'
import { octaveOfMidi } from '../music/pitch'
import { makeNoteRole } from '../music/roles'
import { getLessonProgress, isQuizPassed, passThreshold, recordMistake, recordQuizAttempt } from '../progress/store'
import { useProgress } from '../progress/useProgress'
import { Icon } from './Icon'
import { Piano, PIANO_RANGE_QUIZ, pianoKeyInfo } from './Piano'
import type { PianoKeyInfo } from './Piano'
import { RhythmListenButton } from './RhythmListenButton'

interface AnswerRecord {
  questionId: string
  prompt: string
  correct: boolean
  chosen: string
  correctAnswer: string
  explanation: string
}

interface AnsweredState {
  choiceIndex: number | null
  pianoMidi: number | null
  correct: boolean
}

export interface QuizProps {
  lesson: Lesson
  nextLesson?: { id: string; number: number; title: string }
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

function chosenTextOfPiano(info: PianoKeyInfo): string {
  return `${info.pretty}${octaveOfMidi(info.midi)}（${info.solfege}）`
}

/**
 * 课程小练习：
 * 逐题作答、即时反馈与错误解释；全部完成后按 60% 通过线记录成绩、解锁下一课并列出错题回顾。
 */
export function Quiz({ lesson, nextLesson }: QuizProps) {
  const questions = lesson.quiz
  const total = questions.length
  const threshold = passThreshold(total)
  const progress = useProgress()
  const lessonProgress = getLessonProgress(progress, lesson.id)
  const reducedMotion = usePrefersReducedMotion()

  const [index, setIndex] = useState(0)
  const [answered, setAnswered] = useState<AnsweredState | null>(null)
  const [answers, setAnswers] = useState<AnswerRecord[]>([])
  const [finished, setFinished] = useState(false)
  const [result, setResult] = useState<{ correct: number; total: number; passed: boolean } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const previousFinished = useRef(false)

  const current: QuizQuestion = questions[Math.min(index, total - 1)]

  useEffect(() => {
    if (finished && !previousFinished.current) {
      previousFinished.current = true
      rootRef.current?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
    }
    if (!finished) previousFinished.current = false
  }, [finished, reducedMotion])

  const answerChoice = (optionIndex: number) => {
    if (answered || (current.type !== 'choice' && current.type !== 'listen')) return
    const isCorrect = optionIndex === current.answer
    const chosen = current.options[optionIndex]
    const correctAnswer = current.options[current.answer]
    if (!isCorrect) {
      recordMistake({
        source: 'lesson',
        lessonId: lesson.id,
        questionId: current.id,
        prompt: current.prompt,
        chosen,
        correct: correctAnswer,
        explanation: current.explanation,
      })
    }
    setAnswers((prev) => [
      ...prev,
      {
        questionId: current.id,
        prompt: current.prompt,
        correct: isCorrect,
        chosen,
        correctAnswer,
        explanation: current.explanation,
      },
    ])
    setAnswered({ choiceIndex: optionIndex, pianoMidi: null, correct: isCorrect })
  }

  const answerPiano = (q: PianoKeyQuestion, info: PianoKeyInfo) => {
    if (answered) return
    audioEngine.playNote(info.midi, { duration: 0.85, timbre: 'piano' })
    const isCorrect = info.pc === q.targetPc
    const chosen = chosenTextOfPiano(info)
    if (!isCorrect) {
      recordMistake({
        source: 'lesson',
        lessonId: lesson.id,
        questionId: q.id,
        prompt: q.prompt,
        chosen,
        correct: q.targetLabel,
        explanation: q.explanation,
      })
    }
    setAnswers((prev) => [
      ...prev,
      {
        questionId: q.id,
        prompt: q.prompt,
        correct: isCorrect,
        chosen,
        correctAnswer: q.targetLabel,
        explanation: q.explanation,
      },
    ])
    setAnswered({ choiceIndex: null, pianoMidi: info.midi, correct: isCorrect })
  }

  const goNext = () => {
    if (!answered) return
    if (index < total - 1) {
      setIndex(index + 1)
      setAnswered(null)
      return
    }
    // 最后一题：结算
    const correct = answers.filter((a) => a.correct).length
    const passed = isQuizPassed(correct, total)
    recordQuizAttempt(lesson.id, { correct, total, passed })
    setResult({ correct, total, passed })
    setFinished(true)
  }

  const restart = () => {
    setIndex(0)
    setAnswered(null)
    setAnswers([])
    setFinished(false)
    setResult(null)
  }

  /* ----------------------------- 结果页 ----------------------------- */
  if (finished && result) {
    const percent = Math.round((result.correct / result.total) * 100)
    const wrongAnswers = answers.filter((a) => !a.correct)
    const radius = 46
    const circumference = 2 * Math.PI * radius
    const dash = (percent / 100) * circumference
    return (
      <div className="quiz quiz-result" ref={rootRef} data-testid="quiz-result">
        <div className="result-top">
          <div className="score-ring" role="img" aria-label={`得分 ${percent}%`}>
            <svg viewBox="0 0 120 120" width="132" height="132">
              <circle cx="60" cy="60" r={radius} fill="none" stroke="#E7DDCD" strokeWidth="11" />
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={result.passed ? '#1F4D3F' : '#C2410C'}
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${circumference - dash}`}
                transform="rotate(-90 60 60)"
              />
            </svg>
            <div className="score-ring-text">
              <strong>{percent}%</strong>
              <span>
                答对 {result.correct} / {result.total}
              </span>
            </div>
          </div>

          <div className="result-copy">
            <span className={`result-badge ${result.passed ? 'is-pass' : 'is-fail'}`}>
              <Icon name={result.passed ? 'check' : 'refresh'} size={15} />
              {result.passed ? '练习通过' : '还差一点'}
            </span>
            <h3 data-testid="result-heading">
              {result.passed
                ? result.correct === result.total
                  ? '满分通过！这一课你已经拿下了。'
                  : '通过啦！这一课已经完成。'
                : `答对 ${result.correct} 题，至少需要 ${threshold} 题。`}
            </h3>
            <p>
              {result.passed ? (
                nextLesson ? (
                  <>
                    第 {lesson.number} 课已经标记为完成，下一课 <strong>第 {nextLesson.number} 课 · {nextLesson.title}</strong> 已解锁。
                  </>
                ) : (
                  '全部课程完成！你已从音名、节奏节拍一路走到了七和弦、转位与基础调式，可以用工具箱继续练习听音与指板。'
                )
              ) : (
                '别灰心，错题不是扣分，而是告诉你哪里需要再看一眼。读一读下面的解析，然后重新挑战。'
              )}
            </p>
            <div className="result-actions">
              {result.passed && nextLesson ? (
                <Link className="btn btn-primary" to={`/lesson/${nextLesson.id}`}>
                  进入第 {nextLesson.number} 课
                  <Icon name="arrowRight" size={16} />
                </Link>
              ) : null}
              <button type="button" className={`btn ${result.passed ? 'btn-outline' : 'btn-primary'}`} onClick={restart}>
                <Icon name="refresh" size={15} />
                {result.passed ? '再练一次' : '再试一次'}
              </button>
              <Link className="btn btn-ghost" to="/">
                返回学习路径
              </Link>
            </div>
          </div>
        </div>

        <div className="review-block">
          <h4>
            全部题目回顾
            {wrongAnswers.length > 0 ? <span>（{wrongAnswers.length} 道错题已记入错题本）</span> : <span>（全部答对）</span>}
          </h4>
          <ol className="review-list">
            {answers.map((a, i) => (
              <li key={a.questionId} className={`review-item ${a.correct ? 'is-correct' : 'is-wrong'}`}>
                <div className="review-head">
                  <span className="review-mark" aria-hidden="true">
                    {a.correct ? '✓' : '✗'}
                  </span>
                  <span className="review-index">第 {i + 1} 题</span>
                  <span className={`review-status ${a.correct ? 'is-ok' : 'is-err'}`}>{a.correct ? '回答正确' : '回答错误'}</span>
                </div>
                <p className="review-prompt">{a.prompt}</p>
                {!a.correct && (
                  <p className="review-compare">
                    <span>
                      你的答案：<strong>{a.chosen}</strong>
                    </span>
                    <span>
                      正确答案：<strong>{a.correctAnswer}</strong>
                    </span>
                  </p>
                )}
                <p className="review-explain">
                  <strong>解析：</strong>
                  {a.explanation}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    )
  }

  /* ----------------------------- 答题页 ----------------------------- */
  const isLast = index === total - 1
  const choiceQuestion = current.type === 'choice' ? current : null
  const listenQuestion = current.type === 'listen' ? current : null
  const optionQuestion = choiceQuestion ?? listenQuestion
  const pianoQuestion = current.type === 'piano' ? current : null

  return (
    <div className="quiz" ref={rootRef} data-testid="quiz">
      <div className="quiz-head">
        <div className="quiz-progress-text">
          <span className="quiz-kicker">第 {index + 1} / {total} 题</span>
          <span className="quiz-rule">答对至少 {threshold} 题即可通过并解锁下一课</span>
        </div>
        {lessonProgress.bestScore !== null && (
          <span className="quiz-best">历史最好 {lessonProgress.bestScore}%</span>
        )}
      </div>
      <div className="quiz-progress-bar" aria-hidden="true">
        <span style={{ width: `${((index + (answered ? 1 : 0)) / total) * 100}%` }} />
      </div>

      <div className="quiz-card">
        <div className="quiz-qtype">
          {choiceQuestion ? '单项选择' : listenQuestion ? '听一听，选出答案' : '在钢琴上点击作答'}
        </div>
        <h3 className="quiz-prompt">{current.prompt}</h3>

        {listenQuestion && (
          <div className="quiz-listen">
            <p className="quiz-listen-hint">先点播放听一听，可以反复播放；听完再选出答案。</p>
            <RhythmListenButton
              audio={listenQuestion.audio}
              label={listenQuestion.playLabel ?? '播放声音'}
              testId="quiz-listen-play"
            />
          </div>
        )}

        {optionQuestion && (
          <div className="quiz-options" role="group" aria-label="选项">
            {optionQuestion.options.map((option, i) => {
              const isChosen = answered?.choiceIndex === i
              const isCorrectOption = i === optionQuestion.answer
              const showCorrect = Boolean(answered) && isCorrectOption
              const showWrong = Boolean(answered) && isChosen && !answered?.correct
              return (
                <button
                  key={option}
                  type="button"
                  className={`quiz-option ${showCorrect ? 'is-correct' : ''} ${showWrong ? 'is-wrong' : ''} ${
                    answered && !showCorrect && !showWrong ? 'is-dim' : ''
                  }`}
                  onClick={() => answerChoice(i)}
                  disabled={Boolean(answered)}
                  data-testid={`quiz-option-${i}`}
                >
                  <span className="quiz-option-letter">{OPTION_LETTERS[i] ?? i + 1}</span>
                  <span className="quiz-option-text">{option}</span>
                  {showCorrect && <Icon name="check" size={17} />}
                  {showWrong && <Icon name="close" size={16} />}
                </button>
              )
            })}
          </div>
        )}

        {pianoQuestion && (
          <div className="quiz-piano">
            {!answered && <p className="quiz-piano-hint">点击对应音名的任意一个琴键。答错也没有关系，解析会告诉你为什么。</p>}
            <Piano
              key={pianoQuestion.id}
              range={PIANO_RANGE_QUIZ}
              labels="both"
              size="md"
              marks={answered ? [makeNoteRole({ name: pianoQuestion.targetName, role: 'root', degree: '✓', intervalLabel: '正确答案', roleLabel: '正确答案' })] : []}
              wrongMidis={answered && !answered.correct && answered.pianoMidi !== null ? [answered.pianoMidi] : []}
              onKeyClick={answered ? undefined : (info) => answerPiano(pianoQuestion, info)}
              ariaLabel="答题用钢琴键盘"
              testId="quiz-piano"
            />
            {answered && answered.pianoMidi !== null && !answered.correct && (
              <p className="quiz-piano-picked">
                你点的是 <strong>{chosenTextOfPiano(pianoKeyInfo(answered.pianoMidi))}</strong>，正确答案已用暖色标出。
              </p>
            )}
          </div>
        )}

        <div className="quiz-feedback-slot" aria-live="polite">
          {answered && (
            <div className={`feedback ${answered.correct ? 'feedback-ok' : 'feedback-err'} quiz-feedback`} data-testid="quiz-feedback">
              <strong>{answered.correct ? '回答正确！' : '回答错误。'}</strong>{' '}
              {!answered.correct && optionQuestion && (
                <span>
                  正确答案是 <strong>{optionQuestion.options[optionQuestion.answer]}</strong>。
                </span>
              )}
              {!answered.correct && pianoQuestion && (
                <span>
                  正确答案是 <strong>{pianoQuestion.targetLabel}</strong>。
                </span>
              )}{' '}
              {current.explanation}
            </div>
          )}
        </div>

        <div className="quiz-actions">
          {answered ? (
            <button type="button" className="btn btn-primary quiz-next" onClick={goNext} data-testid="quiz-next">
              {isLast ? '查看结果' : '下一题'}
              <Icon name="arrowRight" size={16} />
            </button>
          ) : (
            <span className="quiz-waiting">
              {optionQuestion ? '选择一个答案后立即看到解析。' : '点击琴键后立即看到解析。'}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
