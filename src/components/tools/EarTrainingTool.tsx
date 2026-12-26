import { useSearchParams } from 'react-router-dom'
import { useToolSetting } from '../../progress/useToolSetting'
import { IntervalBuilder } from '../interactive/IntervalBuilder'
import { EarTrainer } from './EarTrainer'

type EarTab = 'reference' | 'practice'

interface EarSettings {
  tab?: EarTab
}

/**
 * 工具 05：音程与听音练习。
 * 两个标签页：音程对照（可点击的钢琴音程探索器）与听音练习（播放两个音，辨认音程）。
 */
export function EarTrainingTool() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [settings, updateSettings] = useToolSetting<EarSettings>('ear-training', {})
  const urlTab = searchParams.get('tab')
  const tab: EarTab =
    urlTab === 'practice' || urlTab === 'reference'
      ? urlTab
      : settings.tab === 'practice'
        ? 'practice'
        : 'reference'

  const selectTab = (next: EarTab) => {
    updateSettings({ tab: next })
    const params = new URLSearchParams(searchParams)
    params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  return (
    <div className="tool-panel ear-tool">
      <div className="lab-tabs" role="tablist" aria-label="音程与听音练习内容">
        <button
          type="button"
          role="tab"
          id="ear-tab-reference"
          aria-selected={tab === 'reference'}
          aria-controls="ear-panel-reference"
          className={`lab-tab ${tab === 'reference' ? 'is-active' : ''}`}
          onClick={() => selectTab('reference')}
          data-testid="ear-tab-reference"
        >
          <span className="lab-tab-num">A</span>
          <span>
            <strong>音程对照</strong>
            <small>点两个音，看见也听见距离</small>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          id="ear-tab-practice"
          aria-selected={tab === 'practice'}
          aria-controls="ear-panel-practice"
          className={`lab-tab ${tab === 'practice' ? 'is-active' : ''}`}
          onClick={() => selectTab('practice')}
          data-testid="ear-tab-practice"
        >
          <span className="lab-tab-num">B</span>
          <span>
            <strong>听音练习</strong>
            <small>只听声音，辨认六种常用音程</small>
          </span>
        </button>
      </div>

      {tab === 'reference' ? (
        <div role="tabpanel" id="ear-panel-reference" aria-labelledby="ear-tab-reference">
          <div className="ear-intro">
            <h3>先认识音程，再听辨音程</h3>
            <p>
              在钢琴上点两个音，键盘会用颜色标出它们属于哪个音程家族：绿色是二度、玫红是三度、紫色是四度、蓝色是五度、橙色是八度。
              熟悉每种颜色的“宽度”之后，再到听音练习里不看键盘，只靠耳朵判断。
            </p>
          </div>
          <IntervalBuilder showToolLink={false} />
        </div>
      ) : (
        <div role="tabpanel" id="ear-panel-practice" aria-labelledby="ear-tab-practice">
          <EarTrainer />
        </div>
      )}
    </div>
  )
}
