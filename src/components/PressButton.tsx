import type { ButtonHTMLAttributes } from 'react'
import { useImmediatePress } from '../lib/press'

export type PressButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'onPointerDown'> & {
  /** pointerdown（按下）立即触发；键盘 / 读屏点击仍通过 click 触发 */
  onPress: () => void
}

/** 立即响应按下的普通按钮：用于点按发声等对延迟敏感的控件 */
export function PressButton({ onPress, disabled, ...rest }: PressButtonProps) {
  const handlers = useImmediatePress<HTMLButtonElement>(() => onPress(), !disabled)
  return <button {...rest} disabled={disabled} {...handlers} />
}
