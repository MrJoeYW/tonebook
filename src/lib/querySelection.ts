import {
  buildChordInversion,
  buildNoteSelection,
  buildScale,
  getChordQuality,
  getScaleDef,
} from '../music'
import type { HarmonySelection } from '../music'

export type SelectionQuery =
  | { kind: 'chord'; root: string; quality: string; inversion: number }
  | { kind: 'scale'; root: string; scale: string }
  | { kind: 'note'; note: string }

function parseIntSafe(value: string | null, fallback: number, min: number, max: number): number {
  if (value === null || value.trim() === '') return fallback
  const n = Number.parseInt(value, 10)
  if (Number.isNaN(n)) return fallback
  return Math.max(min, Math.min(max, n))
}

/**
 * 解析课程交互跳转到工具页时携带的查询参数：
 * - 和弦：?kind=chord&root=A&quality=minor&inversion=0
 * - 音阶 / 调式：?kind=scale&root=C&scale=major（或 dorian 等）
 * - 单音：?kind=note&note=C4
 */
export function parseSelectionQuery(params: URLSearchParams): SelectionQuery | null {
  const kind = params.get('kind')
  const root = params.get('root') ?? params.get('note')
  if (!root) return null
  if (kind === 'chord' || params.get('quality')) {
    return {
      kind: 'chord',
      root,
      quality: params.get('quality') ?? 'major',
      inversion: parseIntSafe(params.get('inversion'), 0, 0, 3),
    }
  }
  if (kind === 'scale' || params.get('scale')) {
    return { kind: 'scale', root, scale: params.get('scale') ?? 'major' }
  }
  if (kind === 'note') {
    return { kind: 'note', note: params.get('note') ?? root }
  }
  return null
}

/** 把查询参数还原成统一的 HarmonySelection；参数无效时返回 null */
export function selectionFromQuery(params: URLSearchParams): HarmonySelection | null {
  const query = parseSelectionQuery(params)
  if (!query) return null
  try {
    if (query.kind === 'chord') {
      const def = getChordQuality(query.quality)
      return buildChordInversion(query.root, def.id, query.inversion)
    }
    if (query.kind === 'scale') {
      const def = getScaleDef(query.scale)
      return buildScale(query.root, def.id)
    }
    return buildNoteSelection(query.note)
  } catch {
    return null
  }
}
