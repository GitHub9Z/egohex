'use client'

import { useRef, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useClickOutside } from '@/hooks/useClickOutside'
import './Select.css'

export type SelectOption = { value: string; label: string; disabled?: boolean }

type Props = {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  ariaLabel?: string
  arrow?: 'down' | 'right'
  align?: 'left' | 'right'
}

/** 全站统一下拉：无原生 select，极简触发器 + 轻量浮层 */
export function Select({
  value,
  options,
  onChange,
  placeholder = '请选择',
  disabled = false,
  className,
  ariaLabel,
  arrow = 'down',
  align = 'left',
}: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, () => setOpen(false), open)
  const current = options.find((o) => o.value === value)
  const Arrow = arrow === 'right' ? ChevronRight : ChevronDown

  return (
    <div ref={ref} className={`eh-select${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}>
      <button
        type="button"
        className="eh-select__trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={`eh-select__value${current ? '' : ' is-placeholder'}`}>
          {current?.label ?? placeholder}
        </span>
        <Arrow size={15} strokeWidth={1.8} className="eh-select__arrow" aria-hidden />
      </button>
      {open ? (
        <ul className={`eh-select__menu eh-select__menu--${align}`} role="listbox">
          {options.map((o) => (
            <li key={o.value}>
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                disabled={o.disabled}
                className={o.value === value ? 'is-active' : ''}
                onClick={() => {
                  if (o.disabled) return
                  onChange(o.value)
                  setOpen(false)
                }}
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
