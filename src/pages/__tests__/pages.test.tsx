import { afterEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppRoutes } from '../../App'
import { Quiz } from '../../components/Quiz'
import { TOTAL_QUIZ_QUESTIONS, lessons, modules } from '../../content'
import { STORAGE_KEY, getProgress, recordMistake, recordQuizAttempt, resetProgress } from '../../progress/store'
import { HomePage } from '../HomePage'
import { LessonPage } from '../LessonPage'
import { MePage } from '../MePage'

afterEach(() => {
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true })
})

function renderLesson(lessonId: string) {
  return render(
    <MemoryRouter initialEntries={[`/lesson/${lessonId}`]}>
      <Routes>
        <Route path="/lesson/:lessonId" element={<LessonPage />} />
        <Route path="/" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('课程小练习', () => {
  it('即时反馈给出具体原因；通过 60% 后记录成绩、写入本地并标记完成', () => {
    render(
      <MemoryRouter>
        <Quiz lesson={lessons[0]} nextLesson={{ id: 'lesson-2', number: 2, title: '半音、全音与吉他指板' }} />
      </MemoryRouter>,
    )

    expect(screen.getByText(/答对至少 3 题即可通过并标记完成/)).toBeInTheDocument()

    // 第 1 题故意答错（正确选项为 A）
    fireEvent.click(screen.getByTestId('quiz-option-1'))
    const feedback = screen.getByTestId('quiz-feedback')
    expect(feedback).toHaveTextContent('回答错误')
    expect(feedback).toHaveTextContent('正确答案是')
    expect(feedback).toHaveTextContent('两枚黑键左边的白键是 C（Do）')
    expect(screen.getByTestId('quiz-option-0')).toHaveClass('is-correct')
    expect(screen.getByTestId('quiz-option-1')).toHaveClass('is-wrong')
    expect(getProgress().mistakes[0]).toMatchObject({
      source: 'lesson',
      lessonId: 'lesson-1',
      questionId: 'l1-q1',
      chosen: 'D（Re）',
      correct: 'C（Do）',
    })

    // 第 2 题答对
    fireEvent.click(screen.getByTestId('quiz-next'))
    expect(screen.getByText(/第 2 \/ 5 题/)).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('quiz-option-1'))
    expect(screen.getByTestId('quiz-feedback')).toHaveTextContent('回答正确')

    // 第 3 题答对
    fireEvent.click(screen.getByTestId('quiz-next'))
    fireEvent.click(screen.getByTestId('quiz-option-2'))
    expect(screen.getByTestId('quiz-feedback')).toHaveTextContent('回答正确')

    // 第 4 题：在钢琴上点击 C
    fireEvent.click(screen.getByTestId('quiz-next'))
    fireEvent.click(within(screen.getByTestId('quiz-piano')).getByTestId('piano-key-60'))
    expect(screen.getByTestId('quiz-feedback')).toHaveTextContent('回答正确')

    // 第 5 题：在钢琴上点击 E
    fireEvent.click(screen.getByTestId('quiz-next'))
    fireEvent.click(within(screen.getByTestId('quiz-piano')).getByTestId('piano-key-64'))
    expect(screen.getByTestId('quiz-feedback')).toHaveTextContent('回答正确')

    // 查看结果
    fireEvent.click(screen.getByTestId('quiz-next'))
    expect(screen.getByTestId('quiz-result')).toBeInTheDocument()
    expect(screen.getByTestId('quiz-result')).toHaveTextContent('练习通过')
    expect(screen.getByTestId('result-heading')).toHaveTextContent('通过啦')
    expect(screen.getByTestId('quiz-result')).toHaveTextContent('答对 4 / 5')
    expect(screen.getByTestId('quiz-result')).not.toHaveTextContent('解锁')
    expect(screen.getByTestId('quiz-result')).toHaveTextContent('下一课是 第 2 课')
    expect(screen.getByRole('link', { name: /进入第 2 课/ })).toHaveAttribute('href', '/lesson/lesson-2')

    // 进度写入 store 与 localStorage
    expect(getProgress().lessons['lesson-1']).toMatchObject({
      completed: true,
      bestScore: 80,
      lastScore: 80,
      attempts: 1,
      totalQuestions: 5,
    })
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) as string) as {
      lessons: Record<string, { completed: boolean; bestScore: number }>
    }
    expect(saved.lessons['lesson-1'].completed).toBe(true)
    expect(saved.lessons['lesson-1'].bestScore).toBe(80)

    // 结果页逐题回顾，错题有你的答案、正确答案与具体解析
    const reviewItems = document.querySelectorAll('.review-item')
    expect(reviewItems).toHaveLength(5)
    expect(reviewItems[0]).toHaveTextContent('回答错误')
    expect(reviewItems[0]).toHaveTextContent('你的答案：D（Re）')
    expect(reviewItems[0]).toHaveTextContent('正确答案：C（Do）')
    expect(reviewItems[0]).toHaveTextContent('解析：')
    expect(reviewItems[4]).toHaveTextContent('回答正确')
  })

  it('答错钢琴题会标出正确答案与错误原因；未达通过线可以再试一次', () => {
    const shortLesson = { ...lessons[0], id: 'test-short', quiz: [lessons[0].quiz[3]] }
    render(
      <MemoryRouter>
        <Quiz lesson={shortLesson} />
      </MemoryRouter>,
    )
    fireEvent.click(within(screen.getByTestId('quiz-piano')).getByTestId('piano-key-62')) // D 而不是 C
    const feedback = screen.getByTestId('quiz-feedback')
    expect(feedback).toHaveTextContent('回答错误')
    expect(feedback).toHaveTextContent('正确答案是 C（Do）')
    expect(feedback).toHaveTextContent('无论点在哪个八度，只要音名是 C 就正确')
    expect(screen.getByTestId('quiz-piano').querySelector('[data-note="C"][data-role="root"]')).not.toBeNull()

    fireEvent.click(screen.getByTestId('quiz-next'))
    expect(screen.getByTestId('result-heading')).toHaveTextContent('至少需要 1 题')
    expect(getProgress().lessons['test-short'].completed).toBeFalsy()
    expect(screen.queryByRole('link', { name: /进入第/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /再试一次/ }))
    expect(screen.getByTestId('quiz')).toBeInTheDocument()
    expect(screen.getByTestId('quiz-piano')).toBeInTheDocument()
    expect(screen.queryByTestId('quiz-feedback')).not.toBeInTheDocument()
    expect(document.querySelectorAll('.review-item')).toHaveLength(0)
  })
})

describe('课程页', () => {
  it('按固定流程呈现五个部分，并记录访问与课后任务', () => {
    renderLesson('lesson-1')
    expect(screen.getByRole('heading', { level: 1, name: '音名与钢琴键盘' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '先理解' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '看动画，听一听' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '动手试试' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '小练习' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '课后任务' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '听一听' })).toBeInTheDocument()
    expect(screen.getByTestId('notefinder-piano')).toBeInTheDocument()
    expect(getProgress().lessons['lesson-1'].visited).toBe(true)

    fireEvent.click(screen.getByTestId('task-toggle'))
    expect(getProgress().lessons['lesson-1'].taskDone).toBe(true)
    expect(screen.getByTestId('task-toggle')).toHaveTextContent('已完成这项练习')
  })

  it('所有课程默认开放，无需完成前置课程即可直接进入', () => {
    const lesson2 = renderLesson('lesson-2')
    expect(screen.queryByTestId('locked-panel')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: '半音、全音与吉他指板' })).toBeInTheDocument()
    expect(screen.getByTestId('next-lesson-link')).toHaveTextContent('第 3 课 · 拍子、速度与音符时值')
    lesson2.unmount()

    renderLesson('lesson-8')
    expect(screen.queryByTestId('locked-panel')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: '七和弦、转位和基础调式' })).toBeInTheDocument()
  })

  it('找不到的课程显示 404 面板', () => {
    renderLesson('not-a-lesson')
    expect(screen.getByRole('heading', { name: '这里没有可学习的内容' })).toBeInTheDocument()
  })

  it('通过第 1 课后直接路由进入下一课：小练习从头开始，不残留上一课结果与状态', () => {
    render(
      <MemoryRouter initialEntries={['/lesson/lesson-1']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    // 完成第 1 课小练习（全部答对）
    fireEvent.click(screen.getByTestId('quiz-option-0'))
    fireEvent.click(screen.getByTestId('quiz-next'))
    fireEvent.click(screen.getByTestId('quiz-option-1'))
    fireEvent.click(screen.getByTestId('quiz-next'))
    fireEvent.click(screen.getByTestId('quiz-option-2'))
    fireEvent.click(screen.getByTestId('quiz-next'))
    fireEvent.click(within(screen.getByTestId('quiz-piano')).getByTestId('piano-key-60'))
    fireEvent.click(screen.getByTestId('quiz-next'))
    fireEvent.click(within(screen.getByTestId('quiz-piano')).getByTestId('piano-key-64'))
    fireEvent.click(screen.getByTestId('quiz-next'))
    expect(screen.getByTestId('quiz-result')).toBeInTheDocument()
    expect(getProgress().lessons['lesson-1']).toMatchObject({ completed: true, attempts: 1, bestScore: 100 })

    // 从结果页进入第 2 课（SPA 路由切换，LessonPage 实例被复用）
    fireEvent.click(screen.getByRole('link', { name: /进入第 2 课/ }))
    expect(screen.getByRole('heading', { level: 1, name: '半音、全音与吉他指板' })).toBeInTheDocument()
    const lesson2 = lessons.find((l) => l.id === 'lesson-2')!
    expect(screen.getByTestId('quiz')).toBeInTheDocument()
    expect(screen.queryByTestId('quiz-result')).not.toBeInTheDocument()
    expect(screen.queryByTestId('quiz-feedback')).not.toBeInTheDocument()
    expect(screen.queryByText('练习通过')).not.toBeInTheDocument()
    expect(screen.getByText(/第 1 \/ /)).toBeInTheDocument()
    expect(screen.getByText(lesson2.quiz[0].prompt)).toBeInTheDocument()
    expect(getProgress().lessons['lesson-1'].attempts).toBe(1)
    expect(getProgress().lessons['lesson-2'].completed).toBe(false)
    expect(getProgress().lessons['lesson-2'].attempts).toBe(0)
    expect(screen.getByTestId('next-lesson-link')).toHaveTextContent('第 3 课 · 拍子、速度与音符时值')

    // 从底部“下一课”继续切到第 3 课（第 2 课此时已完成）也不残留第 2 课状态
    act(() => {
      recordQuizAttempt('lesson-2', { correct: 5, total: 5, passed: true })
    })
    fireEvent.click(screen.getByTestId('next-lesson-link'))
    const lesson9 = lessons.find((l) => l.id === 'lesson-9')!
    expect(screen.getByRole('heading', { level: 1, name: lesson9.title })).toBeInTheDocument()
    expect(screen.getByTestId('quiz')).toBeInTheDocument()
    expect(screen.queryByTestId('quiz-result')).not.toBeInTheDocument()
    expect(screen.getByText(lesson9.quiz[0].prompt)).toBeInTheDocument()
  })
})

describe('课程 ↔ 工具联动', () => {
  it('从课程打开工具会保留当前和弦，返回时恢复课程滚动位置', async () => {
    for (let i = 1; i <= 5; i += 1) {
      recordQuizAttempt(`lesson-${i}`, { correct: 5, total: 5, passed: true })
    }
    Object.defineProperty(window, 'scrollY', { value: 420, configurable: true, writable: true })

    render(
      <MemoryRouter initialEntries={['/lesson/lesson-6']}>
        <AppRoutes />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1, name: '和弦进行' })).toBeInTheDocument()

    // 切换为 G 大调，选择第三张卡片 Em，然后带着它去和弦探索器
    fireEvent.click(screen.getByTestId('prog-key-G'))
    fireEvent.click(screen.getByTestId('prog-card-2'))
    expect(screen.getByTestId('prog-current')).toHaveTextContent('E 小三和弦')
    fireEvent.click(screen.getByRole('button', { name: /在和弦探索器中打开当前和弦/ }))

    expect(await screen.findByRole('heading', { level: 1, name: '和弦探索器' })).toBeInTheDocument()
    expect(screen.getByTestId('chords-symbol')).toHaveTextContent('Em')
    expect(screen.getByTestId('chords-label')).toHaveTextContent('E 小三和弦')

    // 返回课程
    const back = screen.getByTestId('back-to-lesson')
    expect(back).toHaveTextContent('返回第 9 课')
    fireEvent.click(back)
    expect(await screen.findByRole('heading', { level: 1, name: '和弦进行' })).toBeInTheDocument()
    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith(0, 420))
  })
})

describe('首页', () => {
  it('展示总体进度、课程开放状态与错题本', () => {
    recordQuizAttempt('lesson-1', { correct: 5, total: 5, passed: true })
    recordMistake({
      source: 'lesson',
      lessonId: 'lesson-1',
      questionId: 'demo-q',
      prompt: '测试错题题干',
      chosen: 'B',
      correct: 'A',
      explanation: '具体解析文字',
    })

    const home = render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    )

    expect(screen.getByText(/已完成 1 \/ 11 课/)).toBeInTheDocument()

    const card1 = screen.getByTestId('lesson-card-1')
    expect(card1.tagName).toBe('A')
    expect(card1).toHaveTextContent('已完成')

    const card2 = screen.getByTestId('lesson-card-2')
    expect(card2.tagName).toBe('A')

    const card3 = screen.getByTestId('lesson-card-3')
    expect(card3.tagName).toBe('A')
    expect(card3).toHaveAttribute('href', '/lesson/lesson-9')
    expect(card3).toHaveTextContent('可以开始')
    // 学习路径页不再包含工具箱快捷模块与学习记录（后者移到「我的」）
    expect(screen.queryByRole('heading', { name: '六件随手可用的小乐器' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('mistake-list')).not.toBeInTheDocument()
    home.unmount()

    render(
      <MemoryRouter>
        <MePage />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('mistake-list')).toHaveTextContent('测试错题题干')
    expect(screen.getByTestId('mistake-list')).toHaveTextContent('具体解析文字')
    expect(screen.getByTestId('me-progress-count')).toHaveTextContent('1 / 11 课')
  })

  it('可以导出学习进度 JSON，并在清空后粘贴导入恢复', () => {
    recordQuizAttempt('lesson-1', { correct: 5, total: 5, passed: true })
    render(
      <MemoryRouter>
        <MePage />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByTestId('progress-export'))
    const exportBox = screen.getByTestId('progress-export-text') as HTMLTextAreaElement
    expect(exportBox.value).toContain('"version": 1')
    expect(exportBox.value).toContain('"lesson-1"')

    act(() => {
      resetProgress()
    })
    expect(getProgress().lessons['lesson-1']).toBeUndefined()

    fireEvent.change(screen.getByTestId('progress-import-text'), { target: { value: exportBox.value } })
    fireEvent.click(screen.getByTestId('progress-import'))
    expect(screen.getByTestId('progress-backup-message')).toHaveTextContent('进度已导入')
    expect(getProgress().lessons['lesson-1'].completed).toBe(true)

    fireEvent.change(screen.getByTestId('progress-import-text'), { target: { value: 'not json' } })
    fireEvent.click(screen.getByTestId('progress-import'))
    expect(screen.getByTestId('progress-backup-message')).toHaveTextContent('不是有效的 JSON 文本')
  })

  it('初始状态下所有课程都直接可进入，没有锁定卡片', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    )
    expect(screen.getByText('还没有开始？从第一课出发')).toBeInTheDocument()
    expect(screen.getByTestId('lesson-card-1').tagName).toBe('A')
    const card2 = screen.getByTestId('lesson-card-2')
    expect(card2.tagName).toBe('A')
    expect(card2).toHaveAttribute('href', '/lesson/lesson-2')
    expect(card2).toHaveTextContent('可以开始')
    expect(screen.getByTestId('lesson-card-11').tagName).toBe('A')
    expect(document.querySelector('.is-locked')).toBeNull()
    expect(document.body.textContent).not.toContain('后解锁')
    expect(screen.queryByTestId('mistake-list')).not.toBeInTheDocument()
  })

  it('底部浮动导航包含乐理 / 工具 / 我的，切页高亮正确；工具箱不再有说明卡片', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    const learn = screen.getByTestId('bottom-nav-learn')
    const tools = screen.getByTestId('bottom-nav-tools')
    const me = screen.getByTestId('bottom-nav-me')
    expect(learn).toHaveTextContent('乐理')
    expect(tools).toHaveTextContent('工具')
    expect(me).toHaveTextContent('我的')
    expect(learn).toHaveAttribute('aria-current', 'page')
    expect(tools).not.toHaveAttribute('aria-current')

    fireEvent.click(tools)
    expect(screen.getByRole('heading', { level: 1, name: '六件随手可用的小乐器' })).toBeInTheDocument()
    expect(screen.getByTestId('bottom-nav-tools')).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByText('从课程带着选择来')).not.toBeInTheDocument()
    expect(screen.queryByText('设置自动保存')).not.toBeInTheDocument()
    expect(screen.queryByText('进度只存在本机')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('bottom-nav-me'))
    expect(screen.getByRole('heading', { level: 1, name: '学习记录' })).toBeInTheDocument()
    expect(screen.getByTestId('bottom-nav-me')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('bottom-nav-tools')).not.toHaveAttribute('aria-current')
  })

  it('具体工具页底部导航切换为六个工具，并去掉顶部工具标签栏', () => {
    render(
      <MemoryRouter initialEntries={['/tools/fretboard']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    // 顶部旧的工具标签栏已移除
    expect(document.querySelector('.tool-tabs')).toBeNull()
    expect(screen.queryByRole('navigation', { name: '切换工具' })).not.toBeInTheDocument()

    // 底部导航换成六个工具
    const nav = screen.getByRole('navigation', { name: '工具切换' })
    expect(within(nav).getAllByRole('link').map((el) => el.getAttribute('aria-label'))).toEqual([
      '钢琴',
      '指板',
      '和弦',
      '五度圈',
      '听音',
      '节拍器',
    ])
    expect(screen.queryByTestId('bottom-nav-learn')).not.toBeInTheDocument()
    expect(screen.getByTestId('tool-nav-fretboard')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('tool-nav-piano')).not.toHaveAttribute('aria-current')

    fireEvent.click(screen.getByTestId('tool-nav-circle'))
    expect(screen.getByRole('heading', { level: 1, name: '五度圈' })).toBeInTheDocument()
    expect(screen.getByTestId('tool-nav-circle')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('tool-nav-fretboard')).not.toHaveAttribute('aria-current')
  })
})

describe('节奏篇：顺序与页面', () => {
  it('课程顺序为 准备篇 → 节奏篇 → 旋律篇…，新增 3 节节奏课且旧课 id 不变', () => {
    expect(lessons.map((l) => l.id)).toEqual([
      'lesson-1',
      'lesson-2',
      'lesson-9',
      'lesson-10',
      'lesson-11',
      'lesson-3',
      'lesson-4',
      'lesson-5',
      'lesson-6',
      'lesson-7',
      'lesson-8',
    ])
    expect(lessons.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    expect(modules.map((m) => m.name)).toEqual(['准备篇', '节奏篇', '旋律篇', '和弦篇', '进阶篇'])
    const rhythmModule = modules.find((m) => m.name === '节奏篇')!
    expect(rhythmModule.lessons.map((l) => l.title)).toEqual(['拍子、速度与音符时值', '拍号、小节与强弱拍', '节奏型、附点与切分'])
    expect(TOTAL_QUIZ_QUESTIONS).toBe(56)
    expect(lessons.find((l) => l.id === 'lesson-3')!.title).toBe('音程')
    expect(lessons.find((l) => l.id === 'lesson-3')!.number).toBe(6)
    expect(lessons.find((l) => l.id === 'lesson-8')!.number).toBe(11)
    expect(lessons.some((l) => l.id === 'lesson-12')).toBe(false)
    expect(lessons.find((l) => l.id === 'lesson-4')!.quiz).toHaveLength(6)
    expect(lessons.find((l) => l.id === 'lesson-4')!.quiz.some((q) => q.id === 'l4-q6')).toBe(true)
    const quizIds = lessons.flatMap((lesson) => lesson.quiz.map((q) => q.id))
    expect(new Set(quizIds).size).toBe(quizIds.length)
    // 节奏篇的三课各有 1–2 道听辨题
    const listenCounts = ['lesson-10', 'lesson-11'].map(
      (id) => lessons.find((l) => l.id === id)!.quiz.filter((q) => q.type === 'listen').length,
    )
    expect(listenCounts).toEqual([2, 2])
  })

  it('节奏课与旧课程都无需前置即可直接进入，底部“下一课”始终可用', () => {
    const rhythm1 = renderLesson('lesson-9')
    expect(screen.queryByTestId('locked-panel')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: '拍子、速度与音符时值' })).toBeInTheDocument()
    expect(screen.getByTestId('rhythm-bar-builder')).toBeInTheDocument()
    expect(screen.getByText(/四分音符 = 1 拍/)).toBeInTheDocument()
    expect(screen.getByTestId('next-lesson-link')).toHaveTextContent('第 4 课 · 拍号、小节与强弱拍')
    rhythm1.unmount()

    const intervals = renderLesson('lesson-3')
    expect(screen.getByRole('heading', { level: 1, name: '音程' })).toBeInTheDocument()
    intervals.unmount()

    const rhythm2 = renderLesson('lesson-10')
    expect(screen.getByRole('heading', { level: 1, name: '拍号、小节与强弱拍' })).toBeInTheDocument()
    expect(screen.getByTestId('meter-lab')).toBeInTheDocument()
    rhythm2.unmount()

    const rhythm3 = renderLesson('lesson-11')
    expect(screen.getByRole('heading', { level: 1, name: '节奏型、附点与切分' })).toBeInTheDocument()
    expect(screen.getByTestId('rhythm-pattern-lab')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '听一听' })).toBeInTheDocument()
    expect(screen.getByTestId('next-lesson-link')).toHaveTextContent('第 6 课 · 音程')
    rhythm3.unmount()
  })

  it('完成前两课后，首页“下一课”指向第 3 课节奏课', () => {
    act(() => {
      recordQuizAttempt('lesson-1', { correct: 5, total: 5, passed: true })
      recordQuizAttempt('lesson-2', { correct: 5, total: 5, passed: true })
    })
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    )
    expect(screen.getByText(/已完成 2 \/ 11 课/)).toBeInTheDocument()
    const card3 = screen.getByTestId('lesson-card-3')
    expect(card3.tagName).toBe('A')
    expect(card3).toHaveAttribute('href', '/lesson/lesson-9')
    expect(card3).toHaveTextContent('拍子、速度与音符时值')
    expect(screen.getByRole('link', { name: /继续第 3 课 · 拍子、速度与音符时值/ })).toHaveAttribute('href', '/lesson/lesson-9')
    const card4 = screen.getByTestId('lesson-card-4')
    expect(card4.tagName).toBe('A')
    expect(card4).toHaveAttribute('href', '/lesson/lesson-10')
    expect(card4).not.toHaveTextContent('解锁')
    expect(screen.getByText('5 个模块，11 个小台阶')).toBeInTheDocument()
  })
})

describe('课程补充：和声小调衔接与小调级数进行', () => {
  it('第 7 课补上和声小调，第 9 课补上小调级数进行', () => {
    act(() => {
      recordQuizAttempt('lesson-3', { correct: 5, total: 5, passed: true })
    })
    const scales = renderLesson('lesson-4')
    expect(screen.getByRole('heading', { level: 1, name: '大调、小调与级数' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: /和声小调/ })).toBeInTheDocument()
    expect(document.body.textContent).toContain('A–B–C–D–E–F–G♯')
    expect(document.body.textContent).toContain('V → i')
    scales.unmount()

    act(() => {
      recordQuizAttempt('lesson-5', { correct: 5, total: 5, passed: true })
    })
    const progressions = renderLesson('lesson-6')
    expect(screen.getByRole('heading', { level: 1, name: '和弦进行' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '小调里的级数进行' })).toBeInTheDocument()
    expect(document.body.textContent).toContain('i–VI–III–VII')
    expect(document.body.textContent).toContain('V–i')
    progressions.unmount()
  })
})
