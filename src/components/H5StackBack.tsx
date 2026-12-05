'use client'

import { ChevronLeft } from 'lucide-react'

type H5StackBackProps = {
  onClick: () => void
  label: string
  className?: string
  disabled?: boolean
}

/** H5 页面栈统一左上角返回 */
export function H5StackBack({ onClick, label, className = '', disabled = false }: H5StackBackProps) {
  return (
    <button
      type="button"
      className={`h5-stack-back${className ? ` ${className}` : ''}`}
      onClick={onClick}
      disabled={disabled}
    >
      <ChevronLeft size={20} strokeWidth={2} aria-hidden />
      <span>{label}</span>
    </button>
  )
}