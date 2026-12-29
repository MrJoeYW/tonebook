import { describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ToolPage } from '../../../pages/ToolPage'
import { ToolCard } from '../../ToolCard'
import { TOOLS_BY_ID } from '../../../content/tools'
import { EarTrainer } from '../EarTrainer'
import { audioEngine } from '../../../audio/engine'
import { getProgress } from '../../../progress/store'

function renderTool(toolId: string, search = '') {
  return render(
    <MemoryRouter initialEntries={[`/tools/${toolId}${search}`]}>
      <Routes>
        <Route path="/tools/:toolId" element={<ToolPage />} />
        <Route path="/" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

function qsa(selector: string): Element[] {
  return Array.from(document.querySelectorAll(selector))
}

describe('工具 01 · 虚拟钢琴', () => {
  it('点击琴键与使用电脑键盘都会发声并显示音名、唱名', () => {
    const playNote = vi.spyOn(audioEngine, 'playNote').mockImplementation(() => undefined)
    renderTool('piano')

    expect(screen.getByRole('heading', { name: '虚拟钢琴' })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('piano-key-60'))
    expect(playNote).toHaveBeenCalledWith(60, expect.objectContaining({ timbre: 'piano' }))
    expect(screen.getByTestId('piano-last-note')).toHaveTextContent('C4')
    expect(screen.getByTestId('piano-last-note')).toHaveTextContent('Do')

    // 电脑键盘 A 对应当前八度的 C4
    playNote.mockClear()
    fireEvent.keyDown(window, { key: 'a' })
    expect(playNote).toHaveBeenLastCalledWith(60, expect.objectContaining({ timbre: 'piano' }))
    expect(screen.getByTestId('piano-last-note')).toHaveTextContent('C4')
    fireEvent.keyUp(window, { key: 'a' })

    // W 对应 C♯4
    fireEvent.keyDown(window, { key: 'w' })
    expect(playNote).toHaveBeenLastCalledWith(61, expect.objectContaining({ timbre: 'piano' }))
    expect(screen.getByTestId('piano-last-note')).toHaveTextContent('C♯4')
    fireEvent.keyUp(window, { key: 'w' })

    // X 升高电脑键盘的八度：A 变成 C5
    fireEvent.keyDown(window, { key: 'x' })
    playNote.mockClear()
    fireEvent.keyDown(window, { key: 'a' })
    expect(playNote).toHaveBeenLastCalledWith(72, expect.objectContaining({ timbre: 'piano' }))
    expect(screen.getByTestId('piano-last-note')).toHaveTextContent('C5')
  })

  it('虚拟钢琴与吉他指板按下（pointerdown）立即发声，随后的 click 不重复播放', () => {
    const playNote = vi.spyOn(audioEngine, 'playNote').mockImplementation(() => undefined)
    const first = renderTool('piano')
    const key = screen.getByTestId('piano-key-60')
    fireEvent.pointerDown(key, { pointerId: 1, pointerType: 'touch', button: 0 })
    expect(playNote).toHaveBeenCalledTimes(1)
    expect(playNote).toHaveBeenCalledWith(60, expect.objectContaining({ timbre: 'piano' }))
    expect(screen.getByTestId('piano-last-note')).toHaveTextContent('C4')
    fireEvent.click(key)
    expect(playNote).toHaveBeenCalledTimes(1)
    first.unmount()

    playNote.mockClear()
    renderTool('fretboard')
    const cell = screen.getByTestId('fret-5-3')
    fireEvent.pointerDown(cell, { pointerId: 2, pointerType: 'mouse', button: 0 })
    expect(playNote).toHaveBeenCalledTimes(1)
    expect(playNote).toHaveBeenCalledWith(48, expect.objectContaining({ timbre: 'guitar' }))
    fireEvent.click(cell)
    expect(playNote).toHaveBeenCalledTimes(1)
  })

  it('从课程带着和弦跳转过来时保留高亮，并且可以清除', () => {
    renderTool('piano', '?kind=chord&root=A&quality=minor')
    const banner = screen.getByTestId('piano-handoff')
    expect(banner).toHaveTextContent('A 小三和弦')
    expect(banner).toHaveTextContent('根音')
    expect(banner).toHaveTextContent('三度')
    expect(banner).toHaveTextContent('五度')

    const rootKeys = qsa('[data-testid="piano-tool"] [data-role="root"]')
    expect(rootKeys).toHaveLength(3) // A3 A4 A5
    expect(rootKeys.every((k) => k.getAttribute('data-note') === 'A')).toBe(true)
    expect(qsa('[data-testid="piano-tool"] [data-role="third"]').every((k) => k.getAttribute('data-note') === 'C')).toBe(true)
    expect(qsa('[data-testid="piano-tool"] [data-role="fifth"]').every((k) => k.getAttribute('data-note') === 'E')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: '清除高亮' }))
    expect(screen.queryByTestId('piano-handoff')).not.toBeInTheDocument()
    expect(qsa('[data-testid="piano-tool"] [data-role]')).toHaveLength(0)
  })
})

describe('工具 02 · 吉他指板', () => {
  it('点击品位发声并显示弦、品和音名；和弦在钢琴与指板上同步音级', () => {
    const playNote = vi.spyOn(audioEngine, 'playNote').mockImplementation(() => undefined)
    renderTool('fretboard')

    expect(screen.getByRole('heading', { name: '吉他指板' })).toBeInTheDocument()
    expect(screen.getByTestId('fret-selection-title')).toHaveTextContent('C 大调音阶')

    // 切到 A 小三和弦
    fireEvent.click(screen.getByTestId('fret-kind-chord'))
    fireEvent.change(screen.getByTestId('fret-root'), { target: { value: 'A' } })
    fireEvent.change(screen.getByTestId('fret-quality'), { target: { value: 'minor' } })
    expect(screen.getByTestId('fret-selection-title')).toHaveTextContent('A 小三和弦')

    const rootDots = () => qsa('[data-testid="fretboard-tool"] .fret-dot[data-role="root"]')
    expect(rootDots()).toHaveLength(7)
    expect(rootDots().every((d) => d.textContent === 'A')).toBe(true)
    expect(qsa('[data-testid="fretboard-tool"] .fret-dot[data-role="third"]')).toHaveLength(6)
    expect(qsa('[data-testid="fretboard-tool"] .fret-dot[data-role="fifth"]')).toHaveLength(8)

    // 切换圆点文字为“角色”
    fireEvent.click(screen.getByRole('button', { name: '角色' }))
    expect(rootDots().every((d) => d.textContent === 'R')).toBe(true)
    expect(qsa('[data-testid="fretboard-tool"] .fret-dot[data-role="third"]').every((d) => d.textContent === '3')).toBe(true)

    // 点击第 5 弦第 3 品
    playNote.mockClear()
    fireEvent.click(screen.getByTestId('fret-5-3'))
    expect(playNote).toHaveBeenCalledWith(48, expect.objectContaining({ timbre: 'guitar' }))
    const info = screen.getByTestId('fret-info')
    expect(info).toHaveTextContent('第 5 弦 · 第 3 品 · C3')
    expect(info).toHaveTextContent('音级：三度 · 小三度')
  })

  it('从课程跳转时保留音阶、和弦或单音', async () => {
    const first = renderTool('fretboard', '?kind=chord&root=A&quality=minor')
    await waitFor(() => expect(screen.getByTestId('fret-selection-title')).toHaveTextContent('A 小三和弦'))
    expect(qsa('[data-testid="fretboard-tool"] .fret-dot[data-role="root"]')).toHaveLength(7)
    expect(getProgress().toolSettings.fretboard).toMatchObject({ kind: 'chord', root: 'A', quality: 'minor' })
    first.unmount()

    renderTool('fretboard', '?kind=note&note=C4')
    await waitFor(() => expect(screen.getByTestId('fret-selection-title')).toHaveTextContent('C（Do）'))
    expect(qsa('[data-testid="fretboard-tool"] .fret-dot')).toHaveLength(6)
  })
})

describe('工具 03 · 和弦探索器', () => {
  it('切换和弦性质与转位，钢琴与指板同步更新', () => {
    vi.spyOn(audioEngine, 'playChord').mockImplementation(() => undefined)
    renderTool('chords', '?root=C&quality=major')

    expect(screen.getByTestId('chords-symbol')).toHaveTextContent('C')
    expect(screen.getByTestId('chords-label')).toHaveTextContent('C 大三和弦')

    fireEvent.click(screen.getByTestId('chords-quality-maj7'))
    expect(screen.getByTestId('chords-symbol')).toHaveTextContent('Cmaj7')
    expect(screen.getByTestId('chords-label')).toHaveTextContent('C 大七和弦')

    // 第一转位
    fireEvent.click(screen.getByTestId('chords-inversion-1'))
    expect(screen.getByTestId('chords-symbol')).toHaveTextContent('Cmaj7/E')
    expect(screen.getByTestId('chords-label')).toHaveTextContent('第一转位')
    expect(screen.getByRole('button', { name: '最低音，E4，三度，点击播放' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'G4，五度，点击播放' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'B4，七度，点击播放' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'C5，根音，点击播放' })).toBeInTheDocument()

    // 钢琴：根音 C 在 C3–C6 共 4 个键
    const rootKeys = qsa('[data-testid="chords-piano"] [data-role="root"]')
    expect(rootKeys).toHaveLength(4)
    expect(rootKeys.every((k) => k.getAttribute('data-note') === 'C')).toBe(true)
    // 指板显示音级：R / 3 / 5 / 7
    expect(qsa('[data-testid="chords-fretboard"] .fret-dot[data-role="root"]')).toHaveLength(6)
    expect(qsa('[data-testid="chords-fretboard"] .fret-dot[data-role="third"]')).toHaveLength(8)
    expect(qsa('[data-testid="chords-fretboard"] .fret-dot[data-role="fifth"]')).toHaveLength(7)
    expect(qsa('[data-testid="chords-fretboard"] .fret-dot[data-role="seventh"]')).toHaveLength(7)
    expect(qsa('[data-testid="chords-fretboard"] .fret-dot[data-role="seventh"]').every((d) => d.textContent === '7')).toBe(true)

    // 换根音 B♭（降号拼写）
    fireEvent.click(screen.getByTestId('chords-root-Bb'))
    expect(screen.getByTestId('chords-symbol')).toHaveTextContent('B♭maj7')
    expect(qsa('[data-testid="chords-piano"] [data-role="root"]').every((k) => k.getAttribute('data-note') === 'B♭')).toBe(true)
  })
})

describe('工具 05 · 音程与听音练习', () => {
  it('两个标签页可以切换，查询参数 tab=practice 直接打开听音练习', () => {
    const first = renderTool('ear-training')
    expect(screen.getByTestId('interval-piano')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('ear-tab-practice'))
    expect(screen.getByTestId('ear-play')).toBeInTheDocument()
    expect(screen.queryByTestId('interval-piano')).not.toBeInTheDocument()
    first.unmount()

    renderTool('ear-training', '?tab=practice')
    expect(screen.getByTestId('ear-play')).toBeInTheDocument()
  })

  it('听音练习：先播放才能作答，单音和对错解析都会记入统计与错题本', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0) // 默认混合模式首题：单音 C4；下一题：C 大三和弦
    const playNote = vi.spyOn(audioEngine, 'playNote').mockImplementation(() => undefined)
    const playSequence = vi.spyOn(audioEngine, 'playSequence').mockImplementation(() => undefined)
    const playChord = vi.spyOn(audioEngine, 'playChord').mockImplementation(() => undefined)

    render(
      <MemoryRouter>
        <EarTrainer />
      </MemoryRouter>,
    )

    // 默认是混合练习，随机牌堆抽到的第一题是单音
    expect(screen.getByTestId('ear-mode-mixed')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('ear-prompt')).toHaveTextContent('这是哪一个音')
    expect(screen.getByTestId('ear-option-C')).toBeDisabled()
    fireEvent.click(screen.getByTestId('ear-play'))
    expect(playNote).toHaveBeenCalledWith(60, expect.objectContaining({ timbre: 'piano' }))
    expect(playSequence).not.toHaveBeenCalled()
    expect(playChord).not.toHaveBeenCalled()
    expect(screen.getByTestId('ear-option-C')).not.toBeDisabled()

    // 参考音只播放 C4，不消耗作答机会
    fireEvent.click(screen.getByTestId('ear-reference'))
    expect(playNote).toHaveBeenLastCalledWith(60, expect.objectContaining({ timbre: 'piano' }))
    expect(screen.getByTestId('ear-option-C')).not.toBeDisabled()

    // 答对单音 C
    fireEvent.click(screen.getByTestId('ear-option-C'))
    expect(screen.getByTestId('ear-feedback')).toHaveTextContent('答对了')
    expect(screen.getByTestId('ear-feedback')).toHaveTextContent('C4（Do）')
    expect(screen.getByTestId('ear-feedback')).toHaveTextContent('主音')
    expect(screen.getByTestId('ear-streak')).toHaveTextContent('1')
    expect(getProgress().earTraining).toMatchObject({ total: 1, correct: 1, streak: 1, bestStreak: 1 })

    // 下一题自动播放：牌堆抽到 C 大三和弦
    fireEvent.click(screen.getByTestId('ear-next'))
    expect(playChord).toHaveBeenCalledTimes(1)
    expect(playChord).toHaveBeenCalledWith([60, 64, 67], expect.objectContaining({ timbre: 'piano' }))
    expect(screen.getByTestId('ear-prompt')).toHaveTextContent('这是哪种和弦')
    expect(screen.queryByTestId('ear-reference')).not.toBeInTheDocument()
    expect(screen.getByTestId('ear-option-major')).not.toBeDisabled()

    // 这次选错：小三和弦
    fireEvent.click(screen.getByTestId('ear-option-minor'))
    expect(screen.getByTestId('ear-feedback')).toHaveTextContent('正确答案是大三和弦')
    expect(screen.getByTestId('ear-feedback')).toHaveTextContent('C4 · E4 · G4')
    expect(screen.getByTestId('ear-option-major')).toHaveClass('is-correct')
    expect(screen.getByTestId('ear-option-minor')).toHaveClass('is-wrong')
    expect(getProgress().earTraining).toMatchObject({ total: 2, correct: 1, streak: 0, bestStreak: 1 })
    expect(getProgress().mistakes[0]).toMatchObject({
      source: 'ear-training',
      chosen: '小三和弦',
      correct: '大三和弦',
    })
    expect(screen.getByTestId('ear-streak')).toHaveTextContent('0')
    expect(getProgress().mistakes[0].explanation).toContain('根音 + 大三度 + 小三度')
  })

  it('听音练习：可切换单音、音程、和弦模式，切换后重置作答状态并记住题型', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const playNote = vi.spyOn(audioEngine, 'playNote').mockImplementation(() => undefined)
    const playSequence = vi.spyOn(audioEngine, 'playSequence').mockImplementation(() => undefined)
    const playChord = vi.spyOn(audioEngine, 'playChord').mockImplementation(() => undefined)

    render(
      <MemoryRouter>
        <EarTrainer />
      </MemoryRouter>,
    )

    const optionCount = () => document.querySelectorAll('[data-testid^="ear-option-"]').length

    // 单音：7 个白键音名、C4 参考音
    fireEvent.click(screen.getByTestId('ear-mode-note'))
    expect(screen.getByTestId('ear-mode-note')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('ear-mode-mixed')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('ear-prompt')).toHaveTextContent('这是哪一个音')
    expect(screen.getByTestId('ear-reference')).toBeInTheDocument()
    expect(optionCount()).toBe(7)
    expect(screen.getByTestId('ear-option-C')).toBeDisabled()
    fireEvent.click(screen.getByTestId('ear-play'))
    expect(playNote).toHaveBeenCalledWith(expect.any(Number), expect.objectContaining({ timbre: 'piano', duration: 1.25 }))

    // 音程：6 个常用音程；RANDOM=0 时先后弹奏 C4→D4
    fireEvent.click(screen.getByTestId('ear-mode-interval'))
    expect(screen.getByTestId('ear-prompt')).toHaveTextContent('什么音程')
    expect(screen.getByTestId('ear-badge')).toHaveTextContent('先后弹奏')
    expect(screen.queryByTestId('ear-reference')).not.toBeInTheDocument()
    expect(optionCount()).toBe(6)
    expect(screen.getByTestId('ear-option-2')).toBeDisabled()
    fireEvent.click(screen.getByTestId('ear-play'))
    expect(playSequence).toHaveBeenCalledWith([60, 62], expect.objectContaining({ timbre: 'piano' }))
    fireEvent.click(screen.getByTestId('ear-option-2'))
    expect(screen.getByTestId('ear-feedback')).toHaveTextContent('大二度')

    // 和弦：8 种三 / 七和弦性质；切换模式后重新等待播放
    fireEvent.click(screen.getByTestId('ear-mode-chord'))
    expect(screen.getByTestId('ear-prompt')).toHaveTextContent('哪种和弦')
    expect(optionCount()).toBe(8)
    expect(screen.queryByTestId('ear-feedback')).not.toBeInTheDocument()
    expect(screen.getByTestId('ear-option-major')).toBeDisabled()
    fireEvent.click(screen.getByTestId('ear-play'))
    expect(playChord).toHaveBeenCalledWith([60, 64, 67], expect.objectContaining({ timbre: 'piano' }))
    expect(screen.getByTestId('ear-option-major')).not.toBeDisabled()
    expect(getProgress().toolSettings['ear-training']).toMatchObject({ mode: 'chord' })
  })
})

describe('工具卡片与工具箱', () => {
  it('六种工具都能在工具箱里找到入口', () => {
    const ids = Object.keys(TOOLS_BY_ID)
    expect(ids).toEqual(['piano', 'fretboard', 'chords', 'circle', 'ear-training', 'metronome'])
    render(
      <MemoryRouter>
        <ToolCard tool={TOOLS_BY_ID.chords} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: /和弦探索器/ })).toHaveAttribute('href', '/tools/chords')

    cleanup()
    render(
      <MemoryRouter>
        <ToolCard tool={TOOLS_BY_ID.metronome} />
      </MemoryRouter>,
    )
    const link = screen.getByRole('link', { name: /节拍器/ })
    expect(link).toHaveAttribute('href', '/tools/metronome')
    expect(link).toHaveTextContent('06')
    expect(link).toHaveTextContent('调音器')
  })
})
