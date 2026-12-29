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
 * 两个标签页：音程对照（可点击的钢琴音程探索器）与听音练习（随机辨认单音、音程与和弦性质）。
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
          </span>
        </button>
      </div>

      {tab === 'reference' ? (
        <div role="tabpanel" id="ear-panel-reference" aria-labelledby="ear-tab-reference">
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
