import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ToolPage } from '../../../pages/ToolPage'
import { audioEngine } from '../../../audio/engine'
import { MetronomePlayer } from '../../../audio/metronome'
import { getProgress } from '../../../progress/store'

function renderMetronome() {
  return render(
    <MemoryRouter initialEntries={['/tools/metronome']}>
      <Routes>
        <Route path="/tools/:toolId" element={<ToolPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

function beatCells(): Element[] {
  return Array.from(document.querySelectorAll('.metro-beat'))
}

function storedSettings(): Record<string, unknown> {
  return getProgress().toolSettings.metronome as Record<string, unknown>
}

/** 同时控制 performance.now 与定时器：假时钟下倒计时、Tap Tempo 与调度都保持同一时间轴 */
function controlClock(startMs = 10_000) {
  let now = startMs
  vi.useFakeTimers()
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  const advance = (ms: number) => {
    now += ms
    act(() => {
      vi.advanceTimersByTime(ms)
    })
  }
  return { advance }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('工具 06 · 节拍器：基础界面与播放', () => {
  it('默认 4/4、120 BPM，四个拍子格按“重音-弱拍-次强-弱拍”排列，并可开始 / 停止', () => {
    const clickSpy = vi.spyOn(audioEngine, 'playMetronomeClick').mockImplementation(() => undefined)
    const resumeSpy = vi.spyOn(audioEngine, 'resume').mockImplementation(() => undefined)
    renderMetronome()

    expect(screen.getByRole('heading', { name: '节拍器' })).toBeInTheDocument()
    expect(screen.getByText('工具箱 · 06')).toBeInTheDocument()
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('120')
    expect(screen.getByTestId('metro-tempo')).toHaveTextContent('Allegro · 快板')
    expect(screen.getByRole('slider', { name: '速度 BPM' })).toHaveAttribute('aria-valuenow', '120')
    expect(screen.getByTestId('metro-stage-meter')).toHaveTextContent('4/4')

    const cells = beatCells()
    expect(cells).toHaveLength(4)
    expect(cells.map((cell) => cell.getAttribute('data-type'))).toEqual(['accent', 'light', 'secondary', 'light'])
    expect(cells[0]).toHaveTextContent('1')
    expect(cells[0]).toHaveTextContent('重音')
    expect(cells[2]).toHaveTextContent('次强')

    // 五个设置页签
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['拍号', '音色', '调音器', '定时', '预设'])

    const playButton = screen.getByTestId('metro-play')
    expect(playButton).toHaveTextContent('开始')
    fireEvent.click(playButton)
    expect(resumeSpy).toHaveBeenCalled()
    expect(clickSpy).toHaveBeenCalledWith(
      expect.objectContaining({ timbre: 'accent', gain: 1 }),
    )
    expect(screen.getByTestId('metro-play')).toHaveTextContent('停止')
    expect(screen.getByTestId('metro-play')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('metro-stage-status')).toHaveTextContent('正在播放')

    fireEvent.click(screen.getByTestId('metro-play'))
    expect(screen.getByTestId('metro-play')).toHaveTextContent('开始')
    expect(screen.getByTestId('metro-stage-status')).toHaveTextContent('已停止')
    expect(screen.getByTestId('metro-stage-status')).toHaveTextContent('120 BPM')
  })

  it('± 按钮、方向键与圆盘滑块都能调整 BPM，并把新速度写入设置', () => {
    renderMetronome()
    fireEvent.click(screen.getByTestId('metro-bpm-up'))
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('121')
    expect(storedSettings().bpm).toBe(121)

    fireEvent.click(screen.getByTestId('metro-bpm-down'))
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('120')

    const slider = screen.getByRole('slider', { name: '速度 BPM' })
    fireEvent.keyDown(slider, { key: 'ArrowUp' })
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('121')
    fireEvent.keyDown(slider, { key: 'ArrowUp', shiftKey: true })
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('131')
    fireEvent.keyDown(slider, { key: 'PageDown' })
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('121')
    fireEvent.keyDown(slider, { key: 'End' })
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('300')
    expect(screen.getByTestId('metro-bpm-up')).toBeDisabled()
    fireEvent.keyDown(slider, { key: 'Home' })
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('10')
    expect(screen.getByTestId('metro-bpm-down')).toBeDisabled()
  })

  it('设置会持久化：离开后重新打开仍是上次的速度与拍号', () => {
    const first = renderMetronome()
    fireEvent.click(screen.getByTestId('metro-bpm-up'))
    fireEvent.click(screen.getByTestId('metro-bpm-up'))
    fireEvent.click(screen.getByTestId('metro-tab-meter'))
    fireEvent.click(screen.getByTestId('metro-quick-3-4'))
    first.unmount()

    renderMetronome()
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('122')
    expect(screen.getByTestId('metro-stage-meter')).toHaveTextContent('3/4')
    expect(beatCells().map((cell) => cell.getAttribute('data-type'))).toEqual(['accent', 'light', 'light'])
  })
})

describe('工具 06 · 节拍器：每拍强弱与节奏型', () => {
  it('点击拍子按“弱 → 次强 → 重音 → 休止 → 弱”循环，并保存', () => {
    renderMetronome()
    const cell = () => screen.getByTestId('metro-beat-0')
    const main = () => screen.getByTestId('metro-beat-main-0')

    expect(cell().getAttribute('data-type')).toBe('accent')
    fireEvent.click(main())
    expect(cell().getAttribute('data-type')).toBe('rest')
    expect(main().getAttribute('aria-label')).toContain('休止')
    fireEvent.click(main())
    expect(cell().getAttribute('data-type')).toBe('light')
    fireEvent.click(main())
    expect(cell().getAttribute('data-type')).toBe('secondary')
    fireEvent.click(main())
    expect(cell().getAttribute('data-type')).toBe('accent')

    // 再点一次设为休止并检查持久化
    fireEvent.click(main())
    expect(storedSettings().beatTypes).toEqual(['rest', 'light', 'secondary', 'light'])
  })

  it('点拍子下方的音符打开节奏型抽屉，选择后更新这一拍；Esc 关闭', () => {
    renderMetronome()
    const rhythmButton = () => screen.getByTestId('metro-beat-rhythm-1')
    expect(rhythmButton().getAttribute('aria-label')).toContain('四分音符')

    fireEvent.click(rhythmButton())
    const dialog = screen.getByTestId('metro-rhythm-sheet')
    expect(dialog).toHaveAttribute('role', 'dialog')
    expect(screen.getByRole('heading', { name: '选择这一拍的节奏型' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { pressed: false }).length).toBeGreaterThanOrEqual(10)

    fireEvent.click(screen.getByTestId('metro-rhythm-option-eighthTriplet'))
    expect(screen.queryByTestId('metro-rhythm-sheet')).not.toBeInTheDocument()
    expect(rhythmButton().getAttribute('aria-label')).toContain('八分三连音')
    expect(storedSettings().beatRhythms).toEqual(['quarter', 'eighthTriplet', 'quarter', 'quarter'])

    // Esc 关闭抽屉，不改变已有节奏型
    fireEvent.click(rhythmButton())
    expect(screen.getByTestId('metro-rhythm-sheet')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('metro-rhythm-sheet')).not.toBeInTheDocument()

    // 关闭按钮和遮罩也可以关闭
    fireEvent.click(rhythmButton())
    fireEvent.click(screen.getByTestId('metro-rhythm-close'))
    expect(screen.queryByTestId('metro-rhythm-sheet')).not.toBeInTheDocument()
  })

  it('长按拍子（520ms）也能打开节奏型抽屉，且不会误切换强弱', () => {
    vi.useFakeTimers()
    renderMetronome()
    const main = screen.getByTestId('metro-beat-main-2')
    expect(screen.getByTestId('metro-beat-2').getAttribute('data-type')).toBe('secondary')

    fireEvent.pointerDown(main, { button: 0 })
    act(() => {
      vi.advanceTimersByTime(540)
    })
    expect(screen.getByTestId('metro-rhythm-sheet')).toBeInTheDocument()
    fireEvent.pointerUp(main)
    fireEvent.click(main)
    // 长按后的 click 被抑制：强弱仍然是次强，也没有写入新的设置
    expect(getProgress().toolSettings.metronome).toBeUndefined()
    expect(screen.getByTestId('metro-beat-2').getAttribute('data-type')).toBe('secondary')
  })
})

describe('工具 06 · 节拍器：拍号、细分、音色、定时与预设面板', () => {
  it('快捷拍号套用常用强弱；自定义拍数保留编辑；全局细分与重置强弱可用', () => {
    renderMetronome()
    const frac = () => screen.getByTestId('metro-frac')
    expect(frac()).toHaveAttribute('aria-label', '当前拍号 4/4')

    fireEvent.click(screen.getByTestId('metro-quick-3-4'))
    expect(frac()).toHaveAttribute('aria-label', '当前拍号 3/4')
    expect(beatCells()).toHaveLength(3)
    expect(beatCells().map((cell) => cell.getAttribute('data-type'))).toEqual(['accent', 'light', 'light'])

    fireEvent.click(screen.getByTestId('metro-beats-inc'))
    expect(beatCells()).toHaveLength(4)
    expect(beatCells().map((cell) => cell.getAttribute('data-type'))).toEqual(['accent', 'light', 'light', 'light'])

    fireEvent.click(screen.getByTestId('metro-quick-6-8'))
    expect(frac()).toHaveAttribute('aria-label', '当前拍号 6/8')
    expect(beatCells()).toHaveLength(6)
    expect(beatCells().map((cell) => cell.getAttribute('data-type'))).toEqual([
      'accent',
      'light',
      'light',
      'secondary',
      'light',
      'light',
    ])
    expect(screen.getByTestId('metro-note-8')).toHaveAttribute('aria-pressed', 'true')

    // 改分母
    fireEvent.click(screen.getByTestId('metro-note-16'))
    expect(frac()).toHaveAttribute('aria-label', '当前拍号 6/16')

    // 重置为常用强弱（6/16 不是常用拍号 → 第一拍重音，其余弱拍）
    fireEvent.click(screen.getByTestId('metro-reset-pattern'))
    expect(beatCells().map((cell) => cell.getAttribute('data-type'))).toEqual([
      'accent',
      'light',
      'light',
      'light',
      'light',
      'light',
    ])

    // 全局细分切换
    expect(screen.getByTestId('metro-sub-quarter')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByTestId('metro-sub-triplet'))
    expect(screen.getByTestId('metro-sub-triplet')).toHaveAttribute('aria-pressed', 'true')
    expect(storedSettings().subdivision).toBe('triplet')
    // 新增的常用细分：十六分三连音、短长附点、切分与摇摆八分
    expect(screen.getByTestId('metro-sub-sixteenthTriplet')).toBeInTheDocument()
    expect(screen.getByTestId('metro-sub-sixteenthDottedEighth')).toBeInTheDocument()
    expect(screen.getByTestId('metro-sub-sixteenthEighthSixteenth')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('metro-sub-swingEighth'))
    expect(screen.getByTestId('metro-sub-swingEighth')).toHaveAttribute('aria-pressed', 'true')
    expect(storedSettings().subdivision).toBe('swingEighth')
  })

  it('重拍 / 次强 / 常规各自选择 8 种音色，选中立即试听并保存；重拍振动可切换', () => {
    const previewSpy = vi.spyOn(audioEngine, 'playMetronomeClick').mockImplementation(() => undefined)
    const resumeSpy = vi.spyOn(audioEngine, 'resume').mockImplementation(() => undefined)
    renderMetronome()
    fireEvent.click(screen.getByTestId('metro-tab-timbre'))
    expect(screen.getByTestId('metro-pane-timbre')).toBeInTheDocument()

    // 3 组 × 8 种 = 24 个单选项
    expect(screen.getAllByRole('radio')).toHaveLength(24)
    expect(screen.getByTestId('metro-accent-timbre-accent')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('metro-secondary-timbre-wood')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('metro-regular-timbre-wood')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('metro-accent-timbre-kick')).toHaveTextContent('底鼓')
    expect(screen.getByTestId('metro-accent-timbre-snare')).toHaveTextContent('军鼓')
    expect(screen.getByTestId('metro-accent-timbre-hihat')).toHaveTextContent('踩镲')
    expect(screen.getByTestId('metro-accent-timbre-ride')).toHaveTextContent('叮叮镲')

    // 常规音色改机械 → 以 0.64 力度试听
    fireEvent.click(screen.getByTestId('metro-regular-timbre-mechanical'))
    expect(resumeSpy).toHaveBeenCalled()
    expect(previewSpy).toHaveBeenLastCalledWith(expect.objectContaining({ timbre: 'mechanical', gain: 0.64 }))
    expect(screen.getByTestId('metro-regular-timbre-mechanical')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('metro-regular-timbre-wood')).toHaveAttribute('aria-checked', 'false')
    expect(storedSettings().regularSound).toBe('mechanical')

    // 次强音色改军鼓 → 以 0.82 力度试听，不影响常规音色
    fireEvent.click(screen.getByTestId('metro-secondary-timbre-snare'))
    expect(previewSpy).toHaveBeenLastCalledWith(expect.objectContaining({ timbre: 'snare', gain: 0.82 }))
    expect(screen.getByTestId('metro-secondary-timbre-snare')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('metro-regular-timbre-mechanical')).toHaveAttribute('aria-checked', 'true')
    expect(storedSettings().secondarySound).toBe('snare')

    // 重拍音色改底鼓 → 以 1 力度试听
    fireEvent.click(screen.getByTestId('metro-accent-timbre-kick'))
    expect(previewSpy).toHaveBeenLastCalledWith(expect.objectContaining({ timbre: 'kick', gain: 1 }))
    expect(screen.getByTestId('metro-accent-timbre-kick')).toHaveAttribute('aria-checked', 'true')
    expect(storedSettings().accentSound).toBe('kick')

    // 试听按钮按当前选择与对应力度试听
    fireEvent.click(screen.getByTestId('metro-preview-accent'))
    expect(previewSpy).toHaveBeenLastCalledWith(expect.objectContaining({ timbre: 'kick', gain: 1 }))
    fireEvent.click(screen.getByTestId('metro-preview-secondary'))
    expect(previewSpy).toHaveBeenLastCalledWith(expect.objectContaining({ timbre: 'snare', gain: 0.82 }))
    fireEvent.click(screen.getByTestId('metro-preview-regular'))
    expect(previewSpy).toHaveBeenLastCalledWith(expect.objectContaining({ timbre: 'mechanical', gain: 0.64 }))

    const vibrate = screen.getByTestId('metro-vibrate')
    expect(vibrate).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(vibrate)
    expect(vibrate).toHaveAttribute('aria-checked', 'false')
    expect(storedSettings().accentVibrate).toBe(false)
  })

  it('定时：快捷时长会启用定时，播放时显示剩余时间，到点自动停止', () => {
    const clock = controlClock()
    vi.spyOn(audioEngine, 'playMetronomeClick').mockImplementation(() => undefined)
    vi.spyOn(audioEngine, 'resume').mockImplementation(() => undefined)
    renderMetronome()
    fireEvent.click(screen.getByTestId('metro-tab-timer'))
    expect(screen.getByTestId('metro-timer-toggle')).toHaveAttribute('aria-checked', 'false')

    fireEvent.click(screen.getByTestId('metro-timer-toggle'))
    expect(screen.getByTestId('metro-timer-toggle')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('metro-timer-minutes')).toHaveTextContent('5 分钟')
    fireEvent.click(screen.getByTestId('metro-timer-dec'))
    expect(screen.getByTestId('metro-timer-minutes')).toHaveTextContent('4 分钟')
    fireEvent.click(screen.getByTestId('metro-timer-quick-5'))
    expect(screen.getByTestId('metro-timer-minutes')).toHaveTextContent('5 分钟')

    // 用快捷按钮选 5 分钟太长，直接手动减到 1 分钟
    for (let i = 0; i < 4; i += 1) fireEvent.click(screen.getByTestId('metro-timer-dec'))
    expect(screen.getByTestId('metro-timer-minutes')).toHaveTextContent('1 分钟')
    expect(storedSettings()).toMatchObject({ timerEnabled: true, timerMinutes: 1 })

    fireEvent.click(screen.getByTestId('metro-play'))
    expect(screen.getByTestId('metro-timer-remaining')).toHaveTextContent('定时剩余 01:00')

    clock.advance(1000)
    expect(screen.getByTestId('metro-timer-remaining')).toHaveTextContent('00:59')

    clock.advance(60_000)
    expect(screen.getByTestId('metro-play')).toHaveTextContent('开始')
    expect(screen.getByTestId('metro-stage-status')).toHaveTextContent('已停止')
    expect(screen.getByTestId('metro-notice')).toHaveTextContent('定时结束，已自动停止')
    expect(screen.queryByTestId('metro-timer-remaining')).not.toBeInTheDocument()
  })

  it('预设：保存当前配置、修改后载入恢复、同名覆盖、删除与空名称回退', () => {
    renderMetronome()
    fireEvent.click(screen.getByTestId('metro-tab-presets'))
    expect(screen.getByText(/还没有保存的方案/)).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('metro-preset-name'), { target: { value: '慢速分解和弦' } })
    fireEvent.click(screen.getByTestId('metro-preset-save'))
    expect(screen.getByTestId('metro-preset-feedback')).toHaveTextContent('已保存方案「慢速分解和弦」')
    expect(screen.getByTestId('metro-preset-list')).toHaveTextContent('4/4 · 120 BPM · 清脆 / 木质')
    expect(screen.getByTestId('metro-preset-name')).toHaveValue('')

    // 改速度与拍号后再载入方案
    fireEvent.click(screen.getByTestId('metro-bpm-up'))
    fireEvent.click(screen.getByTestId('metro-tab-meter'))
    fireEvent.click(screen.getByTestId('metro-quick-3-4'))
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('121')

    fireEvent.click(screen.getByTestId('metro-tab-presets'))
    fireEvent.click(screen.getByTestId('metro-preset-load-0'))
    expect(screen.getByTestId('metro-preset-feedback')).toHaveTextContent('已载入方案「慢速分解和弦」')
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('120')
    expect(beatCells()).toHaveLength(4)

    // 同名保存会覆盖而不是新增
    fireEvent.change(screen.getByTestId('metro-preset-name'), { target: { value: '慢速分解和弦' } })
    fireEvent.click(screen.getByTestId('metro-preset-save'))
    expect(screen.getByTestId('metro-preset-feedback')).toHaveTextContent('已更新方案「慢速分解和弦」')
    expect(document.querySelectorAll('.metro-preset-item')).toHaveLength(1)

    // 空名称自动命名
    fireEvent.click(screen.getByTestId('metro-preset-save'))
    expect(screen.getByTestId('metro-preset-feedback')).toHaveTextContent('已保存方案「4/4 · 120 BPM」')
    expect(document.querySelectorAll('.metro-preset-item')).toHaveLength(2)

    fireEvent.click(screen.getByTestId('metro-preset-delete-0'))
    expect(screen.getByTestId('metro-preset-feedback')).toHaveTextContent('已删除方案「4/4 · 120 BPM」')
    expect(document.querySelectorAll('.metro-preset-item')).toHaveLength(1)
  })
})

describe('工具 06 · 节拍器：Tap Tempo 与跟歌对齐', () => {
  it('Tap Tempo 按间隔计算速度并限制在 10–300 BPM', () => {
    const clock = controlClock()
    renderMetronome()
    const tap = () => screen.getByTestId('metro-tap')

    fireEvent.click(tap())
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('120') // 第一次只预备
    clock.advance(600)
    fireEvent.click(tap())
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('100')
    expect(screen.getByTestId('metro-tempo')).toHaveTextContent('Andante · 行板')
    clock.advance(600)
    fireEvent.click(tap())
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('100')
    expect(storedSettings().bpm).toBe(100)
  })

  it('跟歌对齐：切换开关、点拍对齐、2 秒后失效；开始时传入锚点', () => {
    const clock = controlClock()
    vi.spyOn(audioEngine, 'resume').mockImplementation(() => undefined)
    vi.spyOn(audioEngine, 'playMetronomeClick').mockImplementation(() => undefined)
    const startSpy = vi.spyOn(MetronomePlayer.prototype, 'start')
    renderMetronome()

    const toggle = screen.getByTestId('metro-align-toggle')
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(screen.queryByTestId('metro-align-status')).not.toBeInTheDocument()
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('metro-tap')).toHaveAttribute('data-align-mode', 'true')
    expect(screen.getByTestId('metro-tap')).toHaveAccessibleName(/跟歌点拍/)
    expect(screen.getByTestId('metro-align-status')).toHaveTextContent('跟着歌曲点拍，再按开始')

    fireEvent.click(screen.getByTestId('metro-tap'))
    clock.advance(400)
    fireEvent.click(screen.getByTestId('metro-tap'))
    expect(screen.getByTestId('metro-bpm')).toHaveTextContent('150')
    expect(screen.getByTestId('metro-align-status')).toHaveTextContent('已对齐 · 150 BPM')
    expect(screen.getByTestId('metro-tap')).toHaveClass('is-ready')

    // 200ms 后按开始：传入约 200ms 的锚点年龄
    clock.advance(200)
    fireEvent.click(screen.getByTestId('metro-play'))
    expect(startSpy).toHaveBeenCalled()
    const passed = startSpy.mock.calls[0][1]
    expect(passed?.anchorAgeMs).toBeCloseTo(200, 0)
    fireEvent.click(screen.getByTestId('metro-play'))

    // 超过 2 秒不再显示“已对齐”
    clock.advance(2000)
    expect(screen.getByTestId('metro-align-status')).not.toHaveTextContent('已对齐')
    expect(screen.getByTestId('metro-tap')).not.toHaveClass('is-ready')

    // 退出跟歌对齐
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByTestId('metro-tap')).toHaveAccessibleName(/Tap Tempo/)
  })
})

describe('工具 06 · 节拍器：调音器面板', () => {
  it('没有麦克风环境时给出明确提示，切走页签会卸载调音器', async () => {
    renderMetronome()
    fireEvent.click(screen.getByTestId('metro-tab-tuner'))
    expect(screen.getByTestId('metro-tuner')).toHaveAttribute('data-status', 'idle')
    expect(screen.getByTestId('metro-tuner-note')).toHaveTextContent('—')
    expect(screen.getByTestId('metro-tuner-toggle')).toHaveTextContent('开始调音')

    fireEvent.click(screen.getByTestId('metro-tuner-toggle'))
    await waitFor(() => {
      expect(screen.getByTestId('metro-tuner')).toHaveAttribute('data-status', 'unavailable')
    })
    expect(screen.getByTestId('metro-tuner-status')).toHaveTextContent('当前页面无法使用麦克风')
    expect(screen.getByTestId('metro-tuner-toggle')).toHaveTextContent('重新尝试')

    fireEvent.click(screen.getByTestId('metro-tab-meter'))
    expect(screen.queryByTestId('metro-tuner')).not.toBeInTheDocument()
  })
})
