'use client'

import { ChevronLeft } from 'lucide-react'
import './BackButton.css'

type BackButtonProps = {
  onClick: () => void
  label: string
  className?: string
}

/** 全站统一的返回图标按钮：图标 + 屏幕阅读器文案，不再用文字按钮 */
export function BackButton({ onClick, label, className = '' }: BackButtonProps) {
  return (
    <button
      type="button"
      className={`back-btn${className ? ` ${className}` : ''}`}
      onClick={onClick}
      aria-label={label}
    >
      <ChevronLeft size={20} strokeWidth={2} aria-hidden />
    </button>
  )
}
