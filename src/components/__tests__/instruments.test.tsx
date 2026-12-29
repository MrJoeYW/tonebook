import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Fretboard } from '../Fretboard'
import { Piano } from '../Piano'
import { TriadBuilder } from '../interactive/TriadBuilder'
import { SemitoneLab } from '../interactive/SemitoneLab'
import { CircleExplorer } from '../interactive/CircleExplorer'
import { ProgressionPlayer } from '../interactive/ProgressionPlayer'
import { ScaleExplorer } from '../interactive/ScaleExplorer'
import { AdvancedLab } from '../interactive/AdvancedLab'
import { audioEngine } from '../../audio/engine'
import { buildChord } from '../../music'

function withRouter(node: ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>)
}

function qsa(selector: string): Element[] {
  return Array.from(document.querySelectorAll(selector))
}

describe('钢琴与指板 · 基础交互', () => {
  it('点击钢琴键会显示音名与唱名，并回调正确的 MIDI 与音级信息', () => {
    const onKeyClick = vi.fn()
    render(<Piano range={['C4', 'C5']} labels="both" onKeyClick={onKeyClick} />)

    const c4 = screen.getByTestId('piano-key-60')
    fireEvent.click(c4)
    expect(onKeyClick).toHaveBeenCalledWith(
      expect.objectContaining({ midi: 60, pc: 0, pretty: 'C', solfege: 'Do', isBlack: false }),
    )
    expect(c4).toHaveTextContent('C')
    expect(c4).toHaveTextContent('Do')

    fireEvent.click(screen.getByTestId('piano-key-61'))
    expect(onKeyClick).toHaveBeenLastCalledWith(
      expect.objectContaining({ midi: 61, pc: 1, pretty: 'C♯', isBlack: true }),
    )

    // 键盘 Enter 同样可以触发
    onKeyClick.mockClear()
    fireEvent.keyDown(c4, { key: 'Enter' })
    expect(onKeyClick).toHaveBeenCalledTimes(1)
    expect(onKeyClick).toHaveBeenLastCalledWith(expect.objectContaining({ midi: 60 }))
  })

  it('钢琴与指板在 pointerdown 立即触发，随后的 click 不重复触发；多指与键盘仍可用', () => {
    const onKeyClick = vi.fn()
    const first = render(<Piano range={['C4', 'C5']} onKeyClick={onKeyClick} />)
    const c4 = screen.getByTestId('piano-key-60')
    fireEvent.pointerDown(c4, { pointerId: 1, pointerType: 'touch', button: 0 })
    expect(onKeyClick).toHaveBeenCalledTimes(1)
    fireEvent.pointerUp(c4, { pointerId: 1, pointerType: 'touch' })
    fireEvent.click(c4)
    expect(onKeyClick).toHaveBeenCalledTimes(1)

    // 多指同时按另一个键独立触发
    fireEvent.pointerDown(screen.getByTestId('piano-key-64'), { pointerId: 2, pointerType: 'touch', button: 0 })
    expect(onKeyClick).toHaveBeenCalledTimes(2)
    expect(onKeyClick).toHaveBeenLastCalledWith(expect.objectContaining({ midi: 64 }))

    // 鼠标右键不触发
    fireEvent.pointerDown(c4, { pointerId: 3, pointerType: 'mouse', button: 2 })
    expect(onKeyClick).toHaveBeenCalledTimes(2)
    first.unmount()

    const onPositionClick = vi.fn()
    render(<Fretboard onPositionClick={onPositionClick} />)
    const cell = screen.getByTestId('fret-5-3')
    fireEvent.pointerDown(cell, { pointerId: 4, pointerType: 'mouse', button: 0 })
    expect(onPositionClick).toHaveBeenCalledTimes(1)
    fireEvent.click(cell)
    expect(onPositionClick).toHaveBeenCalledTimes(1)

    fireEvent.pointerDown(screen.getByTestId('fret-5-4'), { pointerId: 5, pointerType: 'mouse', button: 2 })
    expect(onPositionClick).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(cell, { key: 'Enter' })
    expect(onPositionClick).toHaveBeenCalledTimes(2)
  })

  it('长按琴键超过 1 秒后抬起不会再响一次', () => {
    vi.useFakeTimers()
    try {
      const onKeyClick = vi.fn()
      render(<Piano range={['C4', 'C5']} onKeyClick={onKeyClick} />)
      const key = screen.getByTestId('piano-key-60')
      fireEvent.pointerDown(key, { pointerId: 1, pointerType: 'touch', button: 0 })
      expect(onKeyClick).toHaveBeenCalledTimes(1)
      act(() => {
        vi.advanceTimersByTime(3000)
      })
      fireEvent.pointerUp(key, { pointerId: 1, pointerType: 'touch', button: 0 })
      fireEvent.click(key)
      expect(onKeyClick).toHaveBeenCalledTimes(1)
      // 在上一次抬起的清理定时器触发前再次按下并长按跨过它，抬起仍只响一次
      fireEvent.pointerDown(key, { pointerId: 1, pointerType: 'touch', button: 0 })
      expect(onKeyClick).toHaveBeenCalledTimes(2)
      act(() => {
        vi.advanceTimersByTime(2000)
      })
      fireEvent.pointerUp(key, { pointerId: 1, pointerType: 'touch', button: 0 })
      fireEvent.click(key)
      expect(onKeyClick).toHaveBeenCalledTimes(2)
      act(() => {
        vi.advanceTimersByTime(2000)
      })
      // 宽限期结束后，普通 click（键盘 / 读屏）仍可正常触发
      fireEvent.click(key)
      expect(onKeyClick).toHaveBeenCalledTimes(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('钢琴按统一模型上色：根音 / 三度 / 五度各有对应颜色与标签', () => {
    const chord = buildChord('C', 'major')
    render(<Piano range={['C4', 'C6']} marks={chord.notes} labels="name" />)
    const roots = qsa('[data-testid="piano"] [data-role="root"]')
    const thirds = qsa('[data-testid="piano"] [data-role="third"]')
    const fifths = qsa('[data-testid="piano"] [data-role="fifth"]')
    expect(roots).toHaveLength(3) // C4 C5 C6
    expect(thirds).toHaveLength(2) // E4 E5
    expect(fifths).toHaveLength(2) // G4 G5
    roots.forEach((el) => expect(el.getAttribute('data-note')).toBe('C'))
    thirds.forEach((el) => expect(el.getAttribute('data-note')).toBe('E'))
    fifths.forEach((el) => expect(el.getAttribute('data-note')).toBe('G'))
  })

  it('点击吉他品位会返回弦号、品位与音名，指板上的圆点按音级同步显示', () => {
    const onPositionClick = vi.fn()
    const chord = buildChord('C', 'major')
    render(<Fretboard marks={chord.notes} labelMode="name" onPositionClick={onPositionClick} />)

    const cell = screen.getByTestId('fret-5-3')
    expect(cell).toHaveAttribute('data-note', 'C3')
    expect(cell).toHaveAttribute('data-role', 'root')
    fireEvent.click(cell)
    expect(onPositionClick).toHaveBeenCalledTimes(1)
    const [pos, mark] = onPositionClick.mock.calls[0]
    expect(pos).toMatchObject({ string: 5, fret: 3, midi: 48, name: 'C3' })
    expect(mark).toMatchObject({ role: 'root', name: 'C' })

    // C 大三和弦在 0–12 品的所有位置：C×6、E×8、G×7
    const rootDots = qsa('[data-testid="fretboard"] .fret-dot[data-role="root"]')
    const thirdDots = qsa('[data-testid="fretboard"] .fret-dot[data-role="third"]')
    const fifthDots = qsa('[data-testid="fretboard"] .fret-dot[data-role="fifth"]')
    expect(rootDots).toHaveLength(6)
    expect(thirdDots).toHaveLength(8)
    expect(fifthDots).toHaveLength(7)
    expect(rootDots.every((d) => d.textContent === 'C')).toBe(true)
    expect(thirdDots.every((d) => d.textContent === 'E')).toBe(true)
    expect(fifthDots.every((d) => d.textContent === 'G')).toBe(true)

    // 键盘 Enter 也可以触发
    onPositionClick.mockClear()
    fireEvent.keyDown(cell, { key: 'Enter' })
    expect(onPositionClick).toHaveBeenCalledTimes(1)
  })

  it('琴弦从第 1 弦到第 6 弦逐级变粗（第 1 弦最细、第 6 弦最粗）', () => {
    render(<Fretboard />)
    const widths = qsa('[data-testid="fretboard"] .fret-string').map((group) => ({
      string: Number(group.getAttribute('data-string')),
      width: Number(group.querySelector('.fret-string-line')!.getAttribute('stroke-width')),
    }))
    expect(widths.map((w) => w.string)).toEqual([1, 2, 3, 4, 5, 6])
    expect(widths[0].width).toBeLessThan(widths[5].width)
    for (let i = 1; i < widths.length; i += 1) {
      expect(widths[i].width).toBeGreaterThan(widths[i - 1].width)
    }
  })
})

describe('半音与全音试验台', () => {
  it('只高亮具体的起始键与终点键，并在钢琴与吉他同一根弦上同步距离', () => {
    withRouter(<SemitoneLab />)
    expect(screen.getByTestId('semitone-start')).toHaveTextContent('C4')

    fireEvent.click(screen.getByRole('button', { name: /1 半音/ }))
    const rootKeys = qsa('[data-testid="semitone-piano"] [data-role="root"]')
    expect(rootKeys).toHaveLength(1)
    expect(rootKeys[0]).toHaveAttribute('data-midi', '60')
    const fifthKeys = qsa('[data-testid="semitone-piano"] [data-role="fifth"]')
    expect(fifthKeys).toHaveLength(1)
    expect(fifthKeys[0]).toHaveAttribute('data-note', 'C♯')
    expect(fifthKeys[0]).toHaveAttribute('data-midi', '61')
    expect(screen.getByText(/C4 → C♯4/)).toBeInTheDocument()
    expect(screen.getByText(/第 2 弦（B 弦）：第 1 品 → 第 2 品/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /2 全音/ }))
    const wholeKeys = qsa('[data-testid="semitone-piano"] [data-role="fifth"]')
    expect(wholeKeys).toHaveLength(1)
    expect(wholeKeys[0]).toHaveAttribute('data-note', 'D')
    expect(screen.getByText(/C4 → D4/)).toBeInTheDocument()
    expect(screen.getByText(/第 2 弦（B 弦）：第 1 品 → 第 3 品/)).toBeInTheDocument()
  })
})

describe('三和弦搭建台：钢琴与指板同步', () => {
  it('切换和弦后，钢琴的音名与指板的音级同时更新', () => {
    withRouter(<TriadBuilder />)

    // 初始为 C 大三和弦
    let rootKeys = qsa('[data-testid="triad-piano"] [data-role="root"]')
    expect(rootKeys).toHaveLength(3)
    expect(rootKeys.every((k) => k.getAttribute('data-note') === 'C')).toBe(true)
    let fretRoots = qsa('[data-testid="triad-fretboard"] .fret-dot[data-role="root"]')
    expect(fretRoots).toHaveLength(6)
    expect(fretRoots.every((d) => d.textContent === 'R')).toBe(true)
    expect(qsa('[data-testid="triad-fretboard"] .fret-dot[data-role="third"]').every((d) => d.textContent === '3')).toBe(true)
    expect(qsa('[data-testid="triad-fretboard"] .fret-dot[data-role="fifth"]').every((d) => d.textContent === '5')).toBe(true)

    // 切换到 Am
    fireEvent.click(screen.getByTestId('triad-preset-Am'))
    expect(screen.getByRole('heading', { name: 'A 小三和弦' })).toBeInTheDocument()
    expect(screen.getByTestId('triad-piano')).toBeInTheDocument()

    rootKeys = qsa('[data-testid="triad-piano"] [data-role="root"]')
    const thirdKeys = qsa('[data-testid="triad-piano"] [data-role="third"]')
    const fifthKeys = qsa('[data-testid="triad-piano"] [data-role="fifth"]')
    expect(rootKeys).toHaveLength(2) // A4 A5
    expect(rootKeys.every((k) => k.getAttribute('data-note') === 'A')).toBe(true)
    expect(thirdKeys).toHaveLength(3) // C4 C5 C6
    expect(thirdKeys.every((k) => k.getAttribute('data-note') === 'C')).toBe(true)
    expect(fifthKeys).toHaveLength(2) // E4 E5
    expect(fifthKeys.every((k) => k.getAttribute('data-note') === 'E')).toBe(true)

    // 指板同步显示 A 小三和弦的音级
    fretRoots = qsa('[data-testid="triad-fretboard"] .fret-dot[data-role="root"]')
    const fretThirds = qsa('[data-testid="triad-fretboard"] .fret-dot[data-role="third"]')
    const fretFifths = qsa('[data-testid="triad-fretboard"] .fret-dot[data-role="fifth"]')
    expect(fretRoots).toHaveLength(7)
    expect(fretThirds).toHaveLength(6)
    expect(fretFifths).toHaveLength(8)
    expect(fretRoots.every((d) => d.textContent === 'R')).toBe(true)
    expect(fretThirds.every((d) => d.textContent === '3')).toBe(true)
    expect(fretFifths.every((d) => d.textContent === '5')).toBe(true)

    // 切换根音与性质
    fireEvent.click(screen.getByTestId('triad-root-G'))
    expect(screen.getByRole('heading', { name: 'G 小三和弦' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '大三和弦' }))
    expect(screen.getByRole('heading', { name: 'G 大三和弦' })).toBeInTheDocument()
  })
})

describe('和弦进行播放台', () => {
  it('切换调后和弦卡片、指板与标题同步更新', () => {
    const playChord = vi.spyOn(audioEngine, 'playChord').mockImplementation(() => undefined)
    withRouter(<ProgressionPlayer />)

    expect(screen.getByTestId('prog-title')).toHaveTextContent('C 大调 · 流行四和弦 I–V–vi–IV')
    const cardSymbols = () =>
      Array.from(document.querySelectorAll('[data-testid^="prog-card-"]')).map((el) => el.getAttribute('data-symbol'))
    expect(cardSymbols()).toEqual(['C', 'G', 'Am', 'F'])

    fireEvent.click(screen.getByTestId('prog-key-G'))
    expect(screen.getByTestId('prog-title')).toHaveTextContent('G 大调')
    expect(cardSymbols()).toEqual(['G', 'D', 'Em', 'C'])
    expect(screen.getByTestId('prog-current')).toHaveTextContent('G 大三和弦')

    // 点击第三张卡片（Em）
    fireEvent.click(screen.getByTestId('prog-card-2'))
    expect(screen.getByTestId('prog-current')).toHaveTextContent('E 小三和弦')
    const rootKeys = qsa('[data-testid="prog-piano"] [data-role="root"]')
    expect(rootKeys.length).toBeGreaterThan(0)
    expect(rootKeys.every((k) => k.getAttribute('data-note') === 'E')).toBe(true)
    const fretRoots = qsa('[data-testid="prog-fretboard"] .fret-dot[data-role="root"]')
    expect(fretRoots).toHaveLength(8) // E 在 0–12 品共 8 个位置

    // 换一个进行
    fireEvent.click(screen.getByTestId('prog-option-classic'))
    expect(cardSymbols()).toEqual(['G', 'C', 'D', 'G'])
    expect(screen.getByTestId('prog-current')).toHaveTextContent('G 大三和弦')

    // 播放进行会为每个和弦排程一次
    playChord.mockClear()
    fireEvent.click(screen.getByTestId('prog-play'))
    expect(playChord).toHaveBeenCalledTimes(4)
    expect(screen.getByTestId('prog-play')).toHaveTextContent('停止播放')
    fireEvent.click(screen.getByTestId('prog-play'))
    expect(screen.getByTestId('prog-play')).toHaveTextContent('播放进行')
  })
})

describe('五度圈探索器', () => {
  it('切换调后调号、音阶与和弦列表同步更新；关系小调与邻居调正确', () => {
    withRouter(<CircleExplorer />)

    const chordSymbols = () =>
      Array.from(document.querySelectorAll('[data-testid="circle-chord-list"] .circle-chord')).map((el) =>
        el.getAttribute('data-symbol'),
      )
    const scaleNotes = () =>
      Array.from(document.querySelectorAll('[data-testid="circle-scale-notes"] [data-note]')).map((el) =>
        el.getAttribute('data-note'),
      )

    expect(screen.getByTestId('circle-title')).toHaveTextContent('C 大调')
    expect(screen.getByTestId('circle-signature')).toHaveTextContent('无升降号')
    expect(scaleNotes()).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B'])
    expect(chordSymbols()).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'])

    // 点击 G 大调
    fireEvent.click(screen.getByTestId('circle-key-G'))
    expect(screen.getByTestId('circle-title')).toHaveTextContent('G 大调')
    expect(screen.getByTestId('circle-signature')).toHaveTextContent('1 个升号（F♯）')
    expect(scaleNotes()).toEqual(['G', 'A', 'B', 'C', 'D', 'E', 'F#'])
    expect(chordSymbols()).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F♯dim'])

    // 顺时针邻居：D 大调，2 个升号
    fireEvent.click(screen.getByTestId('circle-neighbor-right'))
    expect(screen.getByTestId('circle-title')).toHaveTextContent('D 大调')
    expect(screen.getByTestId('circle-signature')).toHaveTextContent('2 个升号（F♯、C♯）')
    expect(scaleNotes()).toEqual(['D', 'E', 'F#', 'G', 'A', 'B', 'C#'])
    expect(chordSymbols()).toEqual(['D', 'Em', 'F♯m', 'G', 'A', 'Bm', 'C♯dim'])

    // 逆时针邻居：D → G → C
    fireEvent.click(screen.getByTestId('circle-neighbor-left'))
    expect(screen.getByTestId('circle-title')).toHaveTextContent('G 大调')
    fireEvent.click(screen.getByTestId('circle-neighbor-left'))
    expect(screen.getByTestId('circle-title')).toHaveTextContent('C 大调')
    expect(screen.getByTestId('circle-signature')).toHaveTextContent('无升降号')

    // 切换到关系小调：A 小调与 C 大调共用一组音
    fireEvent.click(screen.getByRole('button', { name: '关系小调' }))
    expect(screen.getByTestId('circle-title')).toHaveTextContent('A 小调')
    expect(screen.getByTestId('circle-relation')).toHaveTextContent('关系大调：C 大调')
    expect(scaleNotes()).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
    expect(chordSymbols()).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G'])
    expect(screen.getByTestId('circle-signature')).toHaveTextContent('无升降号')

    // 点击降号区的调：3 个降号
    fireEvent.click(screen.getByTestId('circle-key-Eb'))
    expect(screen.getByTestId('circle-title')).toHaveTextContent('C 小调')
    expect(screen.getByTestId('circle-signature')).toHaveTextContent('3 个降号（B♭、E♭、A♭）')
  })

  it('F♯ / G♭ 等音调可以互相切换', () => {
    withRouter(<CircleExplorer />)
    fireEvent.click(screen.getByTestId('circle-key-F#'))
    expect(screen.getByTestId('circle-title')).toHaveTextContent('F♯ 大调')
    expect(screen.getByTestId('circle-signature')).toHaveTextContent('6 个升号')
    fireEvent.click(screen.getByRole('button', { name: 'G♭ 大调（6♭）' }))
    expect(screen.getByTestId('circle-title')).toHaveTextContent('G♭ 大调')
    expect(screen.getByTestId('circle-signature')).toHaveTextContent('6 个降号')
  })
})

describe('音阶探索器与进阶实验室', () => {
  it('音阶探索器切换自然小调后同步更新钢琴、指板与公式', () => {
    withRouter(<ScaleExplorer />)
    expect(screen.getByTestId('scale-formula')).toHaveTextContent('全 · 全 · 半 · 全 · 全 · 全 · 半')
    let rootKeys = qsa('[data-testid="scale-piano"] [data-role="root"]')
    expect(rootKeys.every((k) => k.getAttribute('data-note') === 'C')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: '自然小调' }))
    // C 在关系小调列表里，因此切换为 C 小调
    expect(screen.getByRole('heading', { name: 'C 自然小调' })).toBeInTheDocument()
    expect(screen.getByTestId('scale-formula')).toHaveTextContent('全 · 半 · 全 · 全 · 半 · 全 · 全')
    rootKeys = qsa('[data-testid="scale-piano"] [data-role="root"]')
    expect(rootKeys.every((k) => k.getAttribute('data-note') === 'C')).toBe(true)
    expect(qsa('[data-testid="scale-piano"] [data-role="third"]').every((k) => k.getAttribute('data-note') === 'E♭')).toBe(true)
    // 指板同步包含降 E
    const fretDots = qsa('[data-testid="scale-fretboard"] .fret-dot')
    expect(fretDots.some((d) => d.getAttribute('data-note') === 'Eb3' || d.textContent === 'E♭')).toBe(true)

    // 选择 A 小调
    fireEvent.click(screen.getByTestId('scale-root-A'))
    expect(screen.getByRole('heading', { name: 'A 自然小调' })).toBeInTheDocument()
  })

  it('进阶实验室：转位改变低音但根音不变；切换调式更新标题与特征音', () => {
    withRouter(<AdvancedLab />)
    expect(screen.getByTestId('lab-chord-symbol')).toHaveTextContent('Cmaj7')
    expect(screen.getByTestId('lab-root-bass')).toHaveTextContent('根音')
    expect(screen.getByTestId('lab-root-bass')).toHaveTextContent('原位')

    fireEvent.click(screen.getByTestId('lab-inversion-1'))
    expect(screen.getByTestId('lab-chord-symbol')).toHaveTextContent('Cmaj7/E')
    expect(screen.getByTestId('lab-root-bass')).toHaveTextContent('第一转位')
    expect(screen.getByTestId('lab-voicing-0')).toHaveTextContent('E4')
    expect(screen.getByTestId('lab-voicing-0')).toHaveTextContent('低音')
    // 音级圆点仍是同一组音
    expect(qsa('[data-testid="advanced-fretboard"] .fret-dot[data-role="root"]')).toHaveLength(6)

    fireEvent.click(screen.getByTestId('lab-quality-dom7'))
    expect(screen.getByTestId('lab-chord-symbol')).toHaveTextContent('C7')
    expect(qsa('[data-testid="advanced-piano"] [data-role="seventh"]').every((k) => k.getAttribute('data-note') === 'B♭')).toBe(true)

    fireEvent.click(screen.getByTestId('lab-tab-modes'))
    expect(screen.getByTestId('lab-mode-title')).toHaveTextContent('D 多利亚调式')
    expect(screen.getByTestId('mode-degree-6')).toHaveTextContent('特征音')
    fireEvent.click(screen.getByTestId('lab-mode-4'))
    expect(screen.getByTestId('lab-mode-title')).toHaveTextContent('G 混合利底亚调式')
    expect(screen.getByTestId('mode-degree-7')).toHaveTextContent('特征音')
    expect(qsa('[data-testid="mode-fretboard"] .fret-dot')).not.toHaveLength(0)
  })
})
