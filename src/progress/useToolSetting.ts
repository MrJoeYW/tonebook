import { useCallback } from 'react'
import { getProgress, setToolSetting } from './store'
import { useProgress } from './useProgress'

/**
 * 工具设置：持久化到 localStorage（progress.toolSettings[tool]），
 * 传入的 defaults 只在缺省字段上生效，update 以浅合并的方式更新。
 */
export function useToolSetting<T extends object>(tool: string, defaults: T): [T, (patch: Partial<T>) => void] {
  useProgress()
  const raw = getProgress().toolSettings[tool]
  const stored = raw && typeof raw === 'object' ? (raw as Partial<T>) : undefined
  const value: T = { ...defaults, ...(stored ?? {}) }

  const update = useCallback(
    (patch: Partial<T>) => {
      const currentRaw = getProgress().toolSettings[tool]
      const current = currentRaw && typeof currentRaw === 'object' ? (currentRaw as Partial<T>) : {}
      setToolSetting(tool, { ...current, ...patch })
    },
    [tool],
  )

  return [value, update]
}
