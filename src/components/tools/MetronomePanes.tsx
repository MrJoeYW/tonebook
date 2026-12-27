import { useState } from 'react'
import type { FormEvent } from 'react'
import type {
  MetronomeSettings,
  MetronomeTimbre,
  QuickMeter,
} from '../../music/metronome'
import {
  METRONOME_BEATS_MAX,
  METRONOME_BEATS_MIN,
  METRONOME_PRESET_LIMIT,
  METRONOME_TIMBRES,
  METRONOME_TIMER_MINUTES_MAX,
  METRONOME_TIMER_MINUTES_MIN,
  NOTE_VALUE_OPTIONS,
  QUICK_METERS,
  SUBDIVISIONS,
  clampBeats,
  configFromSettings,
  defaultBeatPattern,
  deletePreset,
  describeMeter,
  meterLabel,
  noteValueName,
  presetSummary,
  resizeBeatRhythms,
  resizeBeatTypes,
  upsertPreset,
} from '../../music/metronome'
import type { MeterNoteValue } from '../../music/metronome'
import { MetronomeGlyph } from './MetronomeGlyph'

export type MetronomePatch = (patch: Partial<MetronomeSettings>) => void

/* ------------------------------------------------------------------ */
/* 拍号与细分                                                           */
/* ------------------------------------------------------------------ */

export interface MeterPaneProps {
  settings: MetronomeSettings
  onChange: MetronomePatch
}

export function MeterPane({ settings, onChange }: MeterPaneProps) {
  const { beats, noteValue, beatTypes, beatRhythms, subdivision } = settings

  const changeBeats = (next: number) => {
    const count = clampBeats(next)
    if (count === beats) return
    onChange({
      beats: count,
      beatTypes: resizeBeatTypes(beatTypes, count),
      beatRhythms: resizeBeatRhythms(beatRhythms, count),
    })
  }

  const applyQuick = (meter: QuickMeter) => {
    onChange({
      beats: meter.beats,
      noteValue: meter.noteValue,
      beatTypes: defaultBeatPattern(meter.beats, meter.noteValue),
      beatRhythms: resizeBeatRhythms(beatRhythms, meter.beats),
    })
  }

  const changeNoteValue = (value: MeterNoteValue) => {
    if (value !== noteValue) onChange({ noteValue: value })
  }

  return (
    <div className="metro-pane-body" data-testid="metro-meter-pane">
      <div className="metro-meter-top">
        <div className="metro-frac" data-testid="metro-frac" aria-label={`当前拍号 ${meterLabel(beats, noteValue)}`}>
          <strong>{beats}</strong>
          <i aria-hidden="true" />
          <strong>{noteValue}</strong>
        </div>
        <div className="metro-meter-copy">
          <span className="control-label">当前拍号</span>
          <strong>{meterLabel(beats, noteValue)}</strong>
          <p>{describeMeter(beats, noteValue)}</p>
        </div>
      </div>

      <section className="metro-section" aria-label="快捷拍号">
        <span className="control-label">常用拍号</span>
        <div className="metro-chip-row">
          {QUICK_METERS.map((meter) => {
            const active = beats === meter.beats && noteValue === meter.noteValue
            return (
              <button
                key={meter.id}
                type="button"
                className={`metro-chip-btn ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => applyQuick(meter)}
                data-testid={`metro-quick-${meter.id}`}
              >
                {meter.label}
              </button>
            )
          })}
        </div>
      </section>

      <section className="metro-section" aria-label="自定义拍号">
        <div className="metro-stepper-row">
          <div className="metro-stepper-group">
            <span className="control-label" id="metro-beats-label">
              每小节拍数
            </span>
            <div className="metro-stepper" role="group" aria-labelledby="metro-beats-label">
              <button
                type="button"
                className="metro-step metro-step-sm"
                aria-label="每小节拍数减 1"
                disabled={beats <= METRONOME_BEATS_MIN}
                onClick={() => changeBeats(beats - 1)}
                data-testid="metro-beats-dec"
              >
                −
              </button>
              <output className="metro-stepper-value" data-testid="metro-beats-value">
                {beats} 拍
              </output>
              <button
                type="button"
                className="metro-step metro-step-sm"
                aria-label="每小节拍数加 1"
                disabled={beats >= METRONOME_BEATS_MAX}
                onClick={() => changeBeats(beats + 1)}
                data-testid="metro-beats-inc"
              >
                +
              </button>
            </div>
          </div>

          <div className="metro-stepper-group metro-denom-group">
            <span className="control-label">以几分音符为一拍</span>
            <div className="metro-chip-row" role="group" aria-label="拍号分母">
              {NOTE_VALUE_OPTIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`metro-chip-btn metro-chip-sm ${noteValue === value ? 'is-active' : ''}`}
                  aria-pressed={noteValue === value}
                  aria-label={`以${noteValueName(value)}为一拍`}
                  onClick={() => changeNoteValue(value)}
                  data-testid={`metro-note-${value}`}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="metro-section-head">
        <span className="control-label">强弱拍</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm metro-mini-btn"
          onClick={() => onChange({ beatTypes: defaultBeatPattern(beats, noteValue) })}
          data-testid="metro-reset-pattern"
        >
          重置强弱
        </button>
      </div>

      <section className="metro-section" aria-label="全局细分">
        <span className="control-label">全局细分</span>
        <div className="metro-subdivision-list" role="group" aria-label="全局细分">
          {SUBDIVISIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`metro-subdivision-btn ${subdivision === item.id ? 'is-active' : ''}`}
              aria-pressed={subdivision === item.id}
              title={item.description}
              onClick={() => onChange({ subdivision: item.id })}
              data-testid={`metro-sub-${item.id}`}
            >
              <MetronomeGlyph pattern={item.pattern} width={34} />
              <strong>{item.label}</strong>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 音色与振动                                                           */
/* ------------------------------------------------------------------ */

export type TimbreRole = 'accent' | 'secondary' | 'regular'

export interface TimbrePaneProps {
  settings: MetronomeSettings
  onChange: MetronomePatch
  onPreview: (timbre: MetronomeTimbre, role: TimbreRole) => void
}

const TIMBRE_GROUPS: Array<{ role: TimbreRole; label: string }> = [
  { role: 'accent', label: '重拍音色' },
  { role: 'secondary', label: '次强音色' },
  { role: 'regular', label: '常规音色' },
]

export function TimbrePane({ settings, onChange, onPreview }: TimbrePaneProps) {
  const selectedOf = (role: TimbreRole): MetronomeTimbre =>
    role === 'accent' ? settings.accentSound : role === 'secondary' ? settings.secondarySound : settings.regularSound

  const patchFor = (role: TimbreRole, timbre: MetronomeTimbre): Partial<MetronomeSettings> =>
    role === 'accent' ? { accentSound: timbre } : role === 'secondary' ? { secondarySound: timbre } : { regularSound: timbre }

  return (
    <div className="metro-pane-body" data-testid="metro-timbre-pane">
      {TIMBRE_GROUPS.map((group) => {
        const selected = selectedOf(group.role)
        return (
          <section key={group.role} className="metro-section" aria-label={group.label}>
            <div className="metro-section-head">
              <span className="control-label">{group.label}</span>
              <button
                type="button"
                className="metro-preview-btn"
                aria-label={`试听${group.label}`}
                onClick={() => onPreview(selected, group.role)}
                data-testid={`metro-preview-${group.role}`}
              >
                试听
              </button>
            </div>
            <div className="metro-timbre-grid" role="radiogroup" aria-label={group.label}>
              {METRONOME_TIMBRES.map((timbre) => {
                const checked = selected === timbre.id
                return (
                  <button
                    key={timbre.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    title={timbre.description}
                    className={`metro-timbre-chip ${checked ? 'is-active' : ''}`}
                    onClick={() => {
                      onChange(patchFor(group.role, timbre.id))
                      onPreview(timbre.id, group.role)
                    }}
                    data-testid={`metro-${group.role}-timbre-${timbre.id}`}
                  >
                    {timbre.label}
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}

      <button
        type="button"
        role="switch"
        aria-checked={settings.accentVibrate}
        className={`metro-switch-row ${settings.accentVibrate ? 'is-on' : ''}`}
        onClick={() => onChange({ accentVibrate: !settings.accentVibrate })}
        data-testid="metro-vibrate"
      >
        <span className="metro-switch-track" aria-hidden="true">
          <span className="metro-switch-dot" />
        </span>
        <strong>重拍时振动</strong>
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 定时停止                                                             */
/* ------------------------------------------------------------------ */

export interface TimerPaneProps {
  settings: MetronomeSettings
  onChange: MetronomePatch
}

const TIMER_QUICK_MINUTES = [5, 10, 15, 20, 30]

export function TimerPane({ settings, onChange }: TimerPaneProps) {
  const { timerEnabled, timerMinutes } = settings
  const changeMinutes = (next: number) => {
    const value = Math.min(METRONOME_TIMER_MINUTES_MAX, Math.max(METRONOME_TIMER_MINUTES_MIN, Math.round(next)))
    onChange({ timerMinutes: value })
  }

  return (
    <div className="metro-pane-body" data-testid="metro-timer-pane">
      <button
        type="button"
        role="switch"
        aria-checked={timerEnabled}
        className={`metro-switch-row ${timerEnabled ? 'is-on' : ''}`}
        onClick={() => onChange({ timerEnabled: !timerEnabled })}
        data-testid="metro-timer-toggle"
      >
        <span className="metro-switch-track" aria-hidden="true">
          <span className="metro-switch-dot" />
        </span>
        <strong>启用定时停止</strong>
      </button>

      <section className="metro-section" aria-label="定时时长">
        <span className="control-label">定时时长</span>
        <div className="metro-stepper metro-stepper-wide" role="group" aria-label="定时时长（分钟）">
          <button
            type="button"
            className="metro-step metro-step-sm"
            aria-label="定时减 1 分钟"
            disabled={timerMinutes <= METRONOME_TIMER_MINUTES_MIN}
            onClick={() => changeMinutes(timerMinutes - 1)}
            data-testid="metro-timer-dec"
          >
            −
          </button>
          <output className="metro-stepper-value" data-testid="metro-timer-minutes">
            {timerMinutes} 分钟
          </output>
          <button
            type="button"
            className="metro-step metro-step-sm"
            aria-label="定时加 1 分钟"
            disabled={timerMinutes >= METRONOME_TIMER_MINUTES_MAX}
            onClick={() => changeMinutes(timerMinutes + 1)}
            data-testid="metro-timer-inc"
          >
            +
          </button>
        </div>
        <div className="metro-chip-row" role="group" aria-label="快捷定时时长">
          {TIMER_QUICK_MINUTES.map((minutes) => (
            <button
              key={minutes}
              type="button"
              className={`metro-chip-btn ${timerEnabled && timerMinutes === minutes ? 'is-active' : ''}`}
              aria-pressed={timerEnabled && timerMinutes === minutes}
              onClick={() => onChange({ timerEnabled: true, timerMinutes: minutes })}
              data-testid={`metro-timer-quick-${minutes}`}
            >
              {minutes} 分钟
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 保存与载入方案                                                        */
/* ------------------------------------------------------------------ */

export interface PresetsPaneProps {
  settings: MetronomeSettings
  onChange: MetronomePatch
}

export function PresetsPane({ settings, onChange }: PresetsPaneProps) {
  const [name, setName] = useState('')
  const [feedback, setFeedback] = useState('')

  const savePreset = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const result = upsertPreset(settings.presets, name, configFromSettings(settings), Date.now())
    if (result.limitReached || !result.preset) {
      setFeedback(`最多保存 ${METRONOME_PRESET_LIMIT} 个方案，请先删除一些再保存。`)
      return
    }
    onChange({ presets: result.presets })
    setName('')
    setFeedback(result.replaced ? `已更新方案「${result.preset.name}」` : `已保存方案「${result.preset.name}」`)
  }

  const loadPreset = (preset: (typeof settings.presets)[number]) => {
    onChange({
      ...configFromSettings(preset.config),
      beatTypes: resizeBeatTypes(preset.config.beatTypes, preset.config.beats),
      beatRhythms: resizeBeatRhythms(preset.config.beatRhythms, preset.config.beats),
    })
    setFeedback(`已载入方案「${preset.name}」`)
  }

  const removePreset = (preset: (typeof settings.presets)[number]) => {
    onChange({ presets: deletePreset(settings.presets, preset.id) })
    setFeedback(`已删除方案「${preset.name}」`)
  }

  return (
    <div className="metro-pane-body" data-testid="metro-presets-pane">
      <form className="metro-preset-form" onSubmit={savePreset}>
        <label className="control-label" htmlFor="metro-preset-name">
          方案名称
        </label>
        <div className="metro-preset-form-row">
          <input
            id="metro-preset-name"
            className="metro-input"
            type="text"
            value={name}
            maxLength={24}
            placeholder="例如：慢速分解和弦练习"
            onChange={(event) => setName(event.target.value)}
            data-testid="metro-preset-name"
          />
          <button type="submit" className="btn btn-primary btn-sm" data-testid="metro-preset-save">
            保存当前配置
          </button>
        </div>
      </form>

      <p className="metro-preset-feedback" role="status" aria-live="polite" data-testid="metro-preset-feedback">
        {feedback}
      </p>

      {settings.presets.length === 0 ? (
        <p className="metro-empty">还没有保存的方案。</p>
      ) : (
        <ul className="metro-preset-list" data-testid="metro-preset-list">
          {settings.presets.map((preset, index) => (
            <li key={preset.id} className="metro-preset-item" data-testid={`metro-preset-item-${index}`}>
              <div className="metro-preset-info">
                <strong>{preset.name}</strong>
                <small>{presetSummary(preset.config)}</small>
              </div>
              <div className="metro-preset-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => loadPreset(preset)}
                  aria-label={`载入方案 ${preset.name}`}
                  data-testid={`metro-preset-load-${index}`}
                >
                  载入
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => removePreset(preset)}
                  aria-label={`删除方案 ${preset.name}`}
                  data-testid={`metro-preset-delete-${index}`}
                >
                  删除
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
