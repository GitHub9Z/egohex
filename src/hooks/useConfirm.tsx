'use client'

import { useCallback, useRef, useState, type ReactNode } from 'react'
import { ConfirmPrompt } from '@/components/ConfirmPrompt'

export type ConfirmAskOptions = {
  title: ReactNode
  description?: ReactNode
  /** 确认按钮文案，默认「确定」 */
  confirmLabel?: ReactNode
  cancelLabel?: string
  tone?: 'primary' | 'danger' | 'ghost'
}

/**
 * 平台统一二次确认：替代 window.confirm。
 * 用法：`const { ask, dialog } = useConfirm()`，在 JSX 里渲染 `{dialog}`。
 */
export function useConfirm() {
  const [opts, setOpts] = useState<ConfirmAskOptions | null>(null)
  const resolveRef = useRef<((ok: boolean) => void) | null>(null)

  const settle = useCallback((ok: boolean) => {
    const resolve = resolveRef.current
    resolveRef.current = null
    setOpts(null)
    resolve?.(ok)
  }, [])

  const ask = useCallback((next: ConfirmAskOptions) => {
    resolveRef.current?.(false)
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve
      setOpts(next)
    })
  }, [])

  const dialog = opts ? (
    <ConfirmPrompt
      open
      title={opts.title}
      description={opts.description}
      cancelLabel={opts.cancelLabel}
      onClose={() => settle(false)}
      actions={[
        {
          label: opts.confirmLabel ?? '确定',
          tone: opts.tone ?? 'danger',
          onClick: () => settle(true),
        },
      ]}
    />
  ) : null

  return { ask, dialog }
}
