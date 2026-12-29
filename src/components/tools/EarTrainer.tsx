import { useRef, useState } from 'react'
import { audioEngine } from '../../audio/engine'
import {
  createEarQuestionGenerator,
  describeEarQuestion,
  EAR_PRACTICE_MODES,
  EAR_REFERENCE_MIDI,
  earMistakePrompt,
  earOptionLabel,
  isEarPracticeMode,
} from '../../music/earTraining'
import type { EarOption, EarPracticeMode, EarQuestion, EarQuestionGenerator } from '../../music/earTraining'
import { recordEarAnswer, recordMistake, resetEarTraining } from '../../progress/store'
import { useProgress } from '../../progress/useProgress'
import { useToolSetting } from '../../progress/useToolSetting'
import { Icon } from '../Icon'

interface Answered {
  chosenId: string
  correct: boolean
}

interface EarSettings {
  mode?: EarPracticeMode
}

function playHint(question: EarQuestion): string {
  if (question.kind === 'note') return '目标音来自 C 大调白键，可先听参考音 C4（Do）'
  if (question.kind === 'interval') return question.playMode === 'melodic' ? '两个音会先后响起' : '两个音会同时响起'
  return '整个和弦会同时响起'
}

function optionGroupLabel(question: EarQuestion): string {
  if (question.kind === 'note') return '选择你听到的单音'
  if (question.kind === 'interval') return '选择你听到的音程'
  return '选择你听到的和弦性质'
}

/**
 * 听音练习：
 * - 支持混合、单音、音程、和弦四种模式，单音附带 C4 参考音
 * - 题目与选项都来自洗牌牌堆，同轮不重复、跨轮不连出，混合模式随机抽题型
 * - 答错记入错题本，连对与正确率保存到本地
 */
export function EarTrainer() {
  const progress = useProgress()
  const stats = progress.earTraining
  const [settings, updateSettings] = useToolSetting<EarSettings>('ear-training', {})
  const mode: EarPracticeMode = isEarPracticeMode(settings.mode) ? settings.mode : 'mixed'
  const generatorRef = useRef<EarQuestionGenerator | null>(null)
  if (!generatorRef.current) generatorRef.current = createEarQuestionGenerator()

  const [question, setQuestion] = useState<EarQuestion>(() => generatorRef.current!.next(mode))
  const [answered, setAnswered] = useState<Answered | null>(null)
  const [hasPlayed, setHasPlayed] = useState(false)

  const accuracy = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0

  const playQuestion = (next: EarQuestion) => {
    audioEngine.resume()
    if (next.kind === 'note') {
      audioEngine.playNote(next.midi, { duration: 1.25, timbre: 'piano' })
    } else if (next.kind === 'interval') {
      if (next.playMode === 'melodic') {
        audioEngine.playSequence([next.low, next.high], { noteDuration: 0.72, gap: 0.08, timbre: 'piano' })
      } else {
        audioEngine.playChord([next.low, next.high], { duration: 1.6, timbre: 'piano' })
      }
    } else {
      audioEngine.playChord(next.voicing, { duration: 1.9, timbre: 'piano', stagger: 0.02 })
    }
    setHasPlayed(true)
  }

  const playReference = () => {
    audioEngine.resume()
    audioEngine.playNote(EAR_REFERENCE_MIDI, { duration: 0.95, timbre: 'piano' })
  }

  const loadQuestion = (nextMode: EarPracticeMode, autoplay: boolean) => {
    const next = generatorRef.current!.next(nextMode)
    setQuestion(next)
    setAnswered(null)
    setHasPlayed(false)
    if (autoplay) playQuestion(next)
  }

  const selectMode = (nextMode: EarPracticeMode) => {
    if (nextMode === mode) return
    updateSettings({ mode: nextMode })
    loadQuestion(nextMode, false)
  }

  const answer = (option: EarOption) => {
    if (answered || !hasPlayed) return
    const correct = option.id === question.correctOptionId
    if (!correct) {
      recordMistake({
        source: 'ear-training',
        questionId: question.id,
        prompt: earMistakePrompt(question),
        chosen: earOptionLabel(option),
        correct: question.correctLabel,
        explanation: describeEarQuestion(question),
      })
    }
    recordEarAnswer(correct)
    setAnswered({ chosenId: option.id, correct })
  }

  const nextQuestion = () => {
    loadQuestion(mode, true)
  }

  return (
    <div className="ear-trainer">
      <div className="ear-modes" role="group" aria-label="选择题型">
        {EAR_PRACTICE_MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`ear-mode-btn ${mode === item.id ? 'is-active' : ''}`}
            aria-pressed={mode === item.id}
            onClick={() => selectMode(item.id)}
            data-testid={`ear-mode-${item.id}`}
          >
            {item.label}
          </button>
        ))}
      </div>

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
          <span className="ear-mode-badge" data-testid="ear-badge">{question.badge}</span>
          <h3 data-testid="ear-prompt">{question.prompt}</h3>
        </div>

        <div className="ear-play-row">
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
              <small>{playHint(question)}</small>
            </span>
          </button>

          {question.kind === 'note' && (
            <button
              type="button"
              className="ear-reference-btn"
              onClick={playReference}
              data-testid="ear-reference"
            >
              <span className="ear-reference-icon">
                <Icon name="volume" size={17} />
              </span>
              <span>
                <strong>参考音 C4</strong>
                <small>Do · 先建立基准</small>
              </span>
            </button>
          )}
        </div>

        <div
          className={`ear-options ${question.options.length > 6 ? 'is-quad' : ''}`}
          role="group"
          aria-label={optionGroupLabel(question)}
        >
          {question.options.map((option) => {
            const isChosen = answered?.chosenId === option.id
            const isCorrectOption = Boolean(answered) && option.id === question.correctOptionId
            const showWrong = Boolean(answered) && isChosen && !answered?.correct
            return (
              <button
                key={option.id}
                type="button"
                className={`ear-option ${isCorrectOption ? 'is-correct' : ''} ${showWrong ? 'is-wrong' : ''} ${
                  answered && !isCorrectOption && !showWrong ? 'is-dim' : ''
                }`}
                onClick={() => answer(option)}
                disabled={!hasPlayed || Boolean(answered)}
                data-testid={`ear-option-${option.id}`}
              >
                <span className="ear-option-dot" style={{ background: option.color }} />
                <span className="ear-option-label">{option.label}</span>
                {option.hint && <small className="ear-option-hint">{option.hint}</small>}
              </button>
            )
          })}
        </div>

        <div className="ear-feedback-slot" aria-live="polite">
          {answered && (
            <div className={`feedback ${answered.correct ? 'feedback-ok' : 'feedback-err'} ear-feedback`} data-testid="ear-feedback">
              <strong>{answered.correct ? '答对了！' : `正确答案是${question.correctLabel}。`}</strong>{' '}
              {describeEarQuestion(question)}
            </div>
          )}
        </div>

        {answered && (
          <div className="ear-actions">
            <button type="button" className="btn btn-primary" onClick={nextQuestion} data-testid="ear-next">
              下一题
              <Icon name="arrowRight" size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
