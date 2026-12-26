import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MeterLab } from '../interactive/MeterLab'
import { RhythmBarBuilder } from '../interactive/RhythmBarBuilder'
import { RhythmPatternLab } from '../interactive/RhythmPatternLab'
import { Quiz } from '../Quiz'
import { lessons } from '../../content'
import { audioEngine } from '../../audio/engine'
import { getProgress } from '../../progress/store'

function pulseElements(): Element[] {
  return Array.from(document.querySelectorAll('[data-testid^="meter-pulse-"]'))
}

function blockValues(): Array<string | null> {
  return Array.from(document.querySelectorAll('.rhythm-bar-blocks .rhythm-block')).map((el) => el.getAttribute('data-value'))
}

describe('节奏篇交互 · 音符时值搭建台', () => {
  it('默认放满 4 个四分音符；已满时再添加会给出具体提示', () => {
    render(<RhythmBarBuilder />)
    expect(screen.getByTestId('rhythm-bar-total')).toHaveTextContent('已放 4 拍 / 4 拍')
    expect(screen.getByTestId('rhythm-bar-total')).toHaveTextContent('刚好填满')
    expect(blockValues()).toEqual(['quarter', 'quarter', 'quarter', 'quarter'])

    fireEvent.click(screen.getByTestId('rhythm-add-quarter'))
    expect(screen.getByTestId('rhythm-notice')).toHaveTextContent('这一小节已经满了（4 拍），放不下四分音符了')
    expect(blockValues()).toHaveLength(4)
  })

  it('清空后用附点节奏搭建：放不下时提示剩余拍数，可以撤销', () => {
    render(<RhythmBarBuilder />)
    fireEvent.click(screen.getByTestId('rhythm-clear'))
    expect(screen.getByTestId('rhythm-bar-blocks')).toHaveTextContent('这一小节还是空的')
    expect(screen.getByTestId('rhythm-play')).toBeDisabled()

    fireEvent.click(screen.getByTestId('rhythm-add-dottedQuarter'))
    fireEvent.click(screen.getByTestId('rhythm-add-dottedQuarter'))
    fireEvent.click(screen.getByTestId('rhythm-add-eighth'))
    expect(screen.getByTestId('rhythm-bar-total')).toHaveTextContent('已放 3½ 拍 / 4 拍')
    expect(screen.getByTestId('rhythm-bar-total')).toHaveTextContent('还差 ½ 拍')

    fireEvent.click(screen.getByTestId('rhythm-add-quarter'))
    expect(screen.getByTestId('rhythm-notice')).toHaveTextContent('这一小节只剩 ½ 拍，放不下四分音符（1 拍）了')

    fireEvent.click(screen.getByTestId('rhythm-add-eighth'))
    expect(screen.getByTestId('rhythm-bar-total')).toHaveTextContent('已放 4 拍 / 4 拍')
    expect(screen.getByTestId('rhythm-bar-total')).toHaveTextContent('刚好填满')
    expect(blockValues()).toEqual(['dottedQuarter', 'dottedQuarter', 'eighth', 'eighth'])

    fireEvent.click(screen.getByTestId('rhythm-undo'))
    expect(screen.getByTestId('rhythm-bar-total')).toHaveTextContent('已放 3½ 拍 / 4 拍')
  })

  it('快速填入、调节 BPM 与播放：播放一小节时按拍发出点击音，再点一次停止', () => {
    const playClick = vi.spyOn(audioEngine, 'playClick').mockImplementation(() => undefined)
    render(<RhythmBarBuilder />)

    fireEvent.click(screen.getByTestId('rhythm-preset-eighths'))
    expect(blockValues()).toEqual(Array(8).fill('eighth'))
    expect(screen.getByTestId('rhythm-bar-total')).toHaveTextContent('已放 4 拍 / 4 拍')

    fireEvent.change(screen.getByTestId('rhythm-bpm'), { target: { value: '120' } })
    expect(screen.getByText(/速度：120 BPM/)).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('rhythm-play'))
    expect(screen.getByTestId('rhythm-play')).toHaveTextContent('停止播放')
    expect(playClick).toHaveBeenCalledWith(expect.objectContaining({ accent: 'strong' }))
    fireEvent.click(screen.getByTestId('rhythm-play'))
    expect(screen.getByTestId('rhythm-play')).toHaveTextContent('播放这一小节')
  })
})

describe('节奏篇交互 · 拍号实验室', () => {
  it('默认 4/4 拍；切换拍号会更新拍点数量、强弱与说明', () => {
    render(<MeterLab />)
    expect(screen.getByTestId('meter-name')).toHaveTextContent('四四拍')
    expect(pulseElements()).toHaveLength(4)
    expect(pulseElements().map((el) => el.getAttribute('data-accent'))).toEqual(['strong', 'weak', 'medium', 'weak'])
    expect(screen.getByTestId('meter-accent-text')).toHaveTextContent('强 · 弱 · 次强 · 弱')

    fireEvent.click(screen.getByTestId('meter-choice-3/4'))
    expect(screen.getByTestId('meter-name')).toHaveTextContent('三四拍')
    expect(pulseElements()).toHaveLength(3)
    expect(pulseElements().map((el) => el.getAttribute('data-accent'))).toEqual(['strong', 'weak', 'weak'])
    expect(screen.getByTestId('meter-accent-text')).toHaveTextContent('强 · 弱 · 弱')

    fireEvent.click(screen.getByTestId('meter-choice-2/4'))
    expect(pulseElements()).toHaveLength(2)

    fireEvent.click(screen.getByTestId('meter-choice-6/8'))
    expect(pulseElements()).toHaveLength(6)
    expect(pulseElements().map((el) => el.getAttribute('data-accent'))).toEqual([
      'strong',
      'weak',
      'weak',
      'medium',
      'weak',
      'weak',
    ])
    expect(document.querySelectorAll('.meter-group.is-multi')).toHaveLength(2)
    expect(screen.getByTestId('meter-accent-text')).toHaveTextContent('2 大拍 · 每大拍 3 个八分音符')
  })

  it('点“听两小节”开始播放并发出带重音的点击音，再点一次停止', () => {
    const playClick = vi.spyOn(audioEngine, 'playClick').mockImplementation(() => undefined)
    render(<MeterLab />)
    fireEvent.click(screen.getByTestId('meter-choice-3/4'))
    playClick.mockClear()

    fireEvent.click(screen.getByTestId('meter-play'))
    expect(screen.getByTestId('meter-play')).toHaveTextContent('停止播放')
    expect(playClick).toHaveBeenCalledWith(expect.objectContaining({ accent: 'strong' }))

    fireEvent.click(screen.getByTestId('meter-play'))
    expect(screen.getByTestId('meter-play')).toHaveTextContent('听两小节')
  })
})

describe('节奏篇交互 · 节奏型练习场', () => {
  it('切换节奏型会更新小节积木、重音标记与提示', () => {
    render(<RhythmPatternLab />)
    expect(blockValues()).toEqual(['quarter', 'quarter', 'quarter', 'quarter'])
    expect(screen.getByTestId('pattern-tip')).toHaveTextContent('均匀四分')

    fireEvent.click(screen.getByTestId('pattern-dotted'))
    expect(blockValues()).toEqual(['dottedQuarter', 'eighth', 'dottedQuarter', 'eighth'])
    expect(screen.getByTestId('pattern-tip')).toHaveTextContent('长—短')

    fireEvent.click(screen.getByTestId('pattern-syncopation'))
    expect(blockValues()).toHaveLength(5)
    expect(document.querySelectorAll('.rhythm-block-accent')).toHaveLength(2)

    fireEvent.click(screen.getByTestId('pattern-triplet'))
    expect(document.querySelectorAll('[data-value="tripletEighth"]')).toHaveLength(3)
  })

  it('跟拍按钮会发出点击音并累计次数；播放会先进入预备拍', () => {
    const playClick = vi.spyOn(audioEngine, 'playClick').mockImplementation(() => undefined)
    render(<RhythmPatternLab />)

    fireEvent.click(screen.getByTestId('pattern-tap'))
    fireEvent.click(screen.getByTestId('pattern-tap'))
    expect(screen.getByTestId('pattern-tap')).toHaveTextContent('已拍 2 下')
    expect(playClick).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByTestId('pattern-tap-reset'))
    expect(screen.getByTestId('pattern-tap')).toHaveTextContent('已拍 0 下')

    playClick.mockClear()
    fireEvent.click(screen.getByTestId('pattern-play'))
    expect(screen.getByTestId('pattern-play')).toHaveTextContent('停止播放')
    expect(screen.getByTestId('pattern-status')).toHaveTextContent('预备拍')
    expect(playClick).toHaveBeenCalledWith(expect.objectContaining({ accent: 'strong' }))
    fireEvent.click(screen.getByTestId('pattern-play'))
    expect(screen.getByTestId('pattern-play')).toHaveTextContent('播放节奏型')
  })
})

describe('听辨题（listen 题型）', () => {
  const rhythmLesson = lessons.find((lesson) => lesson.id === 'lesson-11')!
  const firstListen = rhythmLesson.quiz.find((question) => question.type === 'listen')!
  const listenLesson = { ...rhythmLesson, quiz: [firstListen] }

  it('可以播放 / 停止听辨音频；答错会显示正确答案与解析并写入错题本', () => {
    const playClick = vi.spyOn(audioEngine, 'playClick').mockImplementation(() => undefined)
    render(
      <MemoryRouter>
        <Quiz lesson={listenLesson} />
      </MemoryRouter>,
    )

    expect(screen.getByText('听一听，选出答案')).toBeInTheDocument()
    const playBtn = screen.getByTestId('quiz-listen-play')
    fireEvent.click(playBtn)
    expect(playBtn).toHaveTextContent('停止播放')
    expect(playBtn).toHaveAttribute('aria-pressed', 'true')
    expect(playClick).toHaveBeenCalled()
    fireEvent.click(playBtn)
    expect(playBtn).toHaveTextContent('播放声音')

    // 正确选项是 B（下标 1），故意选 A
    fireEvent.click(screen.getByTestId('quiz-option-0'))
    const feedback = screen.getByTestId('quiz-feedback')
    expect(feedback).toHaveTextContent('回答错误')
    expect(feedback).toHaveTextContent('正确答案是 长—短 长—短（附点节奏）')
    expect(feedback).toHaveTextContent('长音占 1½ 拍')
    expect(getProgress().mistakes[0]).toMatchObject({
      source: 'lesson',
      lessonId: 'lesson-11',
      questionId: 'l11-q4',
      chosen: '四个均匀的四分音符',
      correct: '长—短 长—短（附点节奏）',
    })
  })

  it('听辨题答对后可以正常结算并通过', () => {
    render(
      <MemoryRouter>
        <Quiz lesson={listenLesson} />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByTestId('quiz-option-1'))
    expect(screen.getByTestId('quiz-feedback')).toHaveTextContent('回答正确')
    fireEvent.click(screen.getByTestId('quiz-next'))
    expect(screen.getByTestId('quiz-result')).toHaveTextContent('练习通过')
    expect(getProgress().lessons['lesson-11'].completed).toBe(true)
  })
})
