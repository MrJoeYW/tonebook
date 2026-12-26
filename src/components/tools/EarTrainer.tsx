import { useRef, useState } from 'react'
import { audioEngine } from '../../audio/engine'
import { intervalFromSemitones, LESSON_INTERVALS } from '../../music/intervals'
import { prettyMidiName } from '../../music/pitch'
import { recordEarAnswer, recordMistake, resetEarTraining } from '../../progress/store'
import { useProgress } from '../../progress/useProgress'
import { Icon } from '../Icon'

type PlayMode = 'melodic' | 'harmonic'

interface Question {
  id: number
  low: number
  high: number
  semitones: number
  mode: PlayMode
}

interface Answered {
  semitones: number
  correct: boolean
}

const ROOT_MIDIS = [60, 62, 64, 65, 67, 69, 71]
const POOL = LESSON_INTERVALS.map((s) => ({ semitones: s, info: intervalFromSemitones(s)! }))

function createQuestion(seq: number): Question {
  const semitones = LESSON_INTERVALS[Math.floor(Math.random() * LESSON_INTERVALS.length)]
  const low = ROOT_MIDIS[Math.floor(Math.random() * ROOT_MIDIS.length)]
  const mode: PlayMode = Math.random() < 0.5 ? 'melodic' : 'harmonic'
  return {
    id: Date.now() * 100 + seq,
    low,
    high: low + semitones,
    semitones,
    mode,
  }
}

function prettyWithOctave(midi: number): string {
  return prettyMidiName(midi)
}

function modeLabel(mode: PlayMode): string {
  return mode === 'melodic' ? '先后弹奏 · 旋律音程' : '同时弹奏 · 和声音程'
}

/**
 * 听音练习：随机播放两个音（先后或同时），从六个常用音程中选择答案。
 * 即时显示对错与音名解析，答错记入错题本，连对与正确率保存到本地。
 */
export function EarTrainer() {
  const progress = useProgress()
  const stats = progress.earTraining
  const seqRef = useRef(0)
  const [question, setQuestion] = useState<Question>(() => {
    seqRef.current += 1
    return createQuestion(seqRef.current)
  })
  const [answered, setAnswered] = useState<Answered | null>(null)
  const [hasPlayed, setHasPlayed] = useState(false)

  const accuracy = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0

  const playQuestion = (q: Question) => {
    audioEngine.resume()
    if (q.mode === 'melodic') {
      audioEngine.playSequence([q.low, q.high], { noteDuration: 0.72, gap: 0.08, timbre: 'piano' })
    } else {
      audioEngine.playChord([q.low, q.high], { duration: 1.6, timbre: 'piano' })
    }
    setHasPlayed(true)
  }

  const answer = (semitones: number, nameZh: string) => {
    if (answered || !hasPlayed) return
    const info = intervalFromSemitones(question.semitones)!
    const correct = semitones === question.semitones
    const explanation = `${prettyWithOctave(question.low)} → ${prettyWithOctave(question.high)}，相距 ${question.semitones} 个半音，是${info.nameZh}。`
    if (!correct) {
      recordMistake({
        source: 'ear-training',
        questionId: `ear-${question.id}`,
        prompt: `听辨音程（${question.mode === 'melodic' ? '先后弹奏' : '同时弹奏'}）：这两个音构成什么音程？`,
        chosen: nameZh,
        correct: info.nameZh,
        explanation,
      })
    }
    recordEarAnswer(correct)
    setAnswered({ semitones, correct })
  }

  const nextQuestion = () => {
    seqRef.current += 1
    const next = createQuestion(seqRef.current)
    setQuestion(next)
    setAnswered(null)
    setHasPlayed(false)
    playQuestion(next)
  }

  const qInfo = intervalFromSemitones(question.semitones)!

  return (
    <div className="ear-trainer">
      <div className="ear-stats" aria-label="听音练习统计">
        <div className="ear-stat">
          <span className="control-label">当前连对</span>
          <strong data-testid="ear-streak">{stats.streak}</strong>
        </div>
        <div className="ear-stat">
          <span className="control-label">历史最佳连对</span>
          <strong>{stats.bestStreak}</strong>
        </div>
        <div className="ear-stat">
          <span className="control-label">正确率</span>
          <strong>
            {accuracy}% <small>{stats.correct} / {stats.total}</small>
          </strong>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm ear-reset"
          onClick={() => resetEarTraining()}
          disabled={stats.total === 0}
        >
          重置统计
        </button>
      </div>

      <div className="ear-stage">
        <div className="ear-stage-head">
          <span className="ear-mode-badge">{modeLabel(question.mode)}</span>
          <h3>听一听，这两个音构成什么音程？</h3>
        </div>

        <button
          type="button"
          className="ear-play-btn"
          onClick={() => playQuestion(question)}
          data-testid="ear-play"
        >
          <span className="ear-play-icon">
            <Icon name="volume" size={26} />
          </span>
          <span>
            <strong>{answered ? '再听一次' : hasPlayed ? '再播放一遍' : '播放题目'}</strong>
            <small>
              {question.mode === 'melodic'
                ? '两个音会一先一后响起，注意它们之间的距离'
                : '两个音会同时响起，注意它们融合在一起的颜色'}
            </small>
          </span>
        </button>

        <div className="ear-options" role="group" aria-label="选择你听到的音程">
          {POOL.map((option) => {
            const isChosen = answered?.semitones === option.semitones
            const isCorrectOption = answered && option.semitones === question.semitones
            const showWrong = Boolean(answered) && isChosen && !answered?.correct
            return (
              <button
                key={option.semitones}
                type="button"
                className={`ear-option ${isCorrectOption ? 'is-correct' : ''} ${showWrong ? 'is-wrong' : ''} ${
                  answered && !isCorrectOption && !showWrong ? 'is-dim' : ''
                }`}
                onClick={() => answer(option.semitones, option.info.nameZh)}
                disabled={!hasPlayed || Boolean(answered)}
                data-testid={`ear-option-${option.semitones}`}
              >
                <span className="ear-option-dot" style={{ background: option.info.color }} />
                <span>{option.info.nameZh}</span>
              </button>
            )
          })}
        </div>

        {!hasPlayed && !answered && (
          <p className="ear-hint" role="status">
            先点击上面的“播放题目”。来不及？可以随时再播一遍。
          </p>
        )}

        <div className="ear-feedback-slot" aria-live="polite">
          {answered && (
            <div className={`feedback ${answered.correct ? 'feedback-ok' : 'feedback-err'} ear-feedback`} data-testid="ear-feedback">
              <strong>{answered.correct ? '答对了！' : `正确答案是${qInfo.nameZh}。`}</strong>{' '}
              {prettyWithOctave(question.low)} 到 {prettyWithOctave(question.high)} 相距 {question.semitones} 个半音，是{qInfo.nameZh}。
              {question.semitones === 7 && ' 它听起来空旷、稳定。'}
              {question.semitones === 12 && ' 音名相同、音高翻倍。'}
              {question.semitones === 4 && ' 比小三度宽一个半音，色彩明亮。'}
              {question.semitones === 3 && ' 比大三度窄一个半音，色彩柔和。'}
            </div>
          )}
        </div>

        <div className="ear-actions">
          {answered ? (
            <button type="button" className="btn btn-primary" onClick={nextQuestion} data-testid="ear-next">
              下一题
              <Icon name="arrowRight" size={16} />
            </button>
          ) : (
            <span className="ear-actions-hint">六个选项：大二度、小三度、大三度、纯四度、纯五度、纯八度。</span>
          )}
        </div>
      </div>
    </div>
  )
}
