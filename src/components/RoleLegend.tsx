import type { CSSProperties } from 'react'
import { ROLE_META, ROLE_ORDER } from '../music/roles'
import type { DegreeRole, NoteRole } from '../music/roles'

export interface LegendItem {
  label: string
  color: string
  soft?: string
}

/** 从音级列表提取出现过的角色，按固定顺序生成图例 */
export function legendFromRoles(roles: DegreeRole[] | NoteRole[]): LegendItem[] {
  const present = new Set<DegreeRole>()
  for (const item of roles) present.add(typeof item === 'string' ? item : item.role)
  return ROLE_ORDER.filter((role) => present.has(role)).map((role) => ({
    label: ROLE_META[role].label,
    color: ROLE_META[role].color,
    soft: ROLE_META[role].soft,
  }))
}

export function legendFromNotes(notes: NoteRole[]): LegendItem[] {
  const seen = new Set<string>()
  const items: LegendItem[] = []
  for (const note of notes) {
    const key = `${note.role}:${note.color}:${note.roleLabel}`
    if (seen.has(key)) continue
    seen.add(key)
    items.push({ label: note.roleLabel, color: note.color, soft: note.soft })
  }
  return items
}

export interface RoleLegendProps {
  items?: LegendItem[]
  /** 直接传音级列表时按角色自动汇总 */
  notes?: NoteRole[]
  /** 或直接传角色列表 */
  roles?: DegreeRole[]
  className?: string
}

export function RoleLegend({ items, notes, roles, className }: RoleLegendProps) {
  const resolved = items ?? (notes ? legendFromNotes(notes) : roles ? legendFromRoles(roles) : [])
  if (resolved.length === 0) return null
  return (
    <ul className={`legend ${className ?? ''}`} aria-label="颜色图例">
      {resolved.map((item) => (
        <li key={item.label} className="legend-item">
          <span className="legend-swatch" style={{ background: item.color }} aria-hidden="true" />
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  )
}

/** 行内样式小工具：角色标签 */
export function roleChipStyle(color: string, soft: string): CSSProperties {
  return { color, background: soft, borderColor: color }
}
