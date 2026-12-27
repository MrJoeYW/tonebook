import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { startTuner, TunerError } from '../../audio/tuner'
import type { TunerReading, TunerSession } from '../../audio/tuner'

type TunerUiStatus = 'idle' | 'requesting' | 'listening' | 'noSignal' | 'denied' | 'unavailable' | 'error'

/**
 * 调音器面板：麦克风 → YIN 基频检测 → 音名 / 频率 / 音分指针。
 * 切换页签或卸载时自动释放麦克风。
 */
export function MetronomeTuner() {
  const [status, setStatus] = useState<TunerUiStatus>('idle')
  const [reading, setReading] = useState<TunerReading | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const sessionRef = useRef<TunerSession | null>(null)
  const runRef = useRef(0)
  const mountedRef = useRef(true)

  const release = useCallback(() => {
    runRef.current += 1
    const session = sessionRef.current
    sessionRef.current = null
    if (session) session.stop()
  }, [])

  const stop = useCallback(() => {
    release()
    setStatus('idle')
    setReading(null)
    setErrorMessage('')
  }, [release])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      release()
    }
  }, [release])

  const start = async () => {
    const runId = runRef.current + 1
    runRef.current = runId
    setStatus('requesting')
    setReading(null)
    setErrorMessage('')
    try {
      const session = await startTuner((update) => {
        if (!mountedRef.current || runRef.current !== runId) return
        setStatus(update.status === 'listening' ? 'listening' : 'noSignal')
        setReading(update.reading)
      })
      if (!mountedRef.current || runRef.current !== runId) {
        session.stop()
        return
      }
      sessionRef.current = session
      setStatus((previous) => (previous === 'requesting' ? 'noSignal' : previous))
    } catch (error) {
      if (!mountedRef.current || runRef.current !== runId) return
      if (error instanceof TunerError) {
        setStatus(error.code === 'denied' ? 'denied' : error.code === 'unavailable' ? 'unavailable' : 'error')
        setErrorMessage(error.message)
      } else {
        setStatus('error')
        setErrorMessage(error instanceof Error ? error.message : '无法启动麦克风')
      }
    }
  }

  const running = status === 'requesting' || status === 'listening' || status === 'noSignal'
  const toggle = () => {
    if (running) stop()
    else void start()
  }

  const statusText = (() => {
    switch (status) {
      case 'idle':
        return '点击“开始调音”并允许使用麦克风。'
      case 'requesting':
        return '正在请求麦克风权限…'
      case 'listening':
        return reading && Math.abs(reading.cents) <= 5
          ? '音准正好，继续保持。'
          : '正在聆听，微调琴弦直到指针回到中间。'
      case 'noSignal':
        return '正在聆听……请拨响一根弦或吹响一个音。'
      case 'denied':
        return '没有获得麦克风权限。请在浏览器地址栏的站点设置里允许麦克风后重试。'
      case 'unavailable':
        return errorMessage || '当前页面无法使用麦克风（需要 https 或 localhost）。'
      case 'error':
        return `无法启动麦克风${errorMessage ? `：${errorMessage}` : ''}。`
    }
  })()

  const inTune = Boolean(reading && Math.abs(reading.cents) <= 5)
  const centsText = reading
    ? reading.cents === 0
      ? '0 音分'
      : `${reading.cents > 0 ? '偏高' : '偏低'} ${Math.abs(reading.cents)} 音分`
    : '— 音分'
  const needle = reading ? 50 + (Math.max(-50, Math.min(50, reading.cents)) / 50) * 45 : 50

  return (
    <div className="metro-tuner" data-testid="metro-tuner" data-status={status}>
      <div className={`metro-tuner-display ${reading ? 'has-reading' : ''} ${inTune ? 'is-ok' : ''}`}>
        <div className="metro-tuner-top">
          <div className="metro-tuner-cell">
            <span className="control-label">当前音</span>
            <strong data-testid="metro-tuner-note">{reading ? reading.name : '—'}</strong>
          </div>
          <div className="metro-tuner-cell">
            <span className="control-label">频率</span>
            <strong data-testid="metro-tuner-freq">{reading ? `${reading.frequency.toFixed(1)} Hz` : '— Hz'}</strong>
          </div>
          <div className="metro-tuner-cell">
            <span className="control-label">偏差</span>
            <strong data-testid="metro-tuner-cents">{centsText}</strong>
          </div>
        </div>

        <div className="metro-tuner-meter" aria-hidden="true" style={{ '--metro-needle': `${needle}%` } as CSSProperties}>
          <div className="metro-tuner-track">
            <span className="metro-tuner-zone metro-tuner-zone-flat" />
            <span className="metro-tuner-zone metro-tuner-zone-ok" />
            <span className="metro-tuner-zone metro-tuner-zone-sharp" />
          </div>
          <span className="metro-tuner-center-line" />
          <span className="metro-tuner-needle" />
          <div className="metro-tuner-scale">
            <span>−50</span>
            <span>0</span>
            <span>+50 音分</span>
          </div>
        </div>

        <p className="metro-tuner-status" role="status" aria-live="polite" data-testid="metro-tuner-status">
          {statusText}
        </p>
      </div>

      <div className="metro-tuner-actions">
        <button
          type="button"
          className={`btn ${running ? 'btn-outline' : 'btn-primary'}`}
          onClick={toggle}
          disabled={status === 'requesting'}
          data-testid="metro-tuner-toggle"
        >
          {status === 'requesting'
            ? '请求权限…'
            : running
              ? '停止调音'
              : status === 'idle'
                ? '开始调音'
                : '重新尝试'}
        </button>
      </div>
    </div>
  )
}
