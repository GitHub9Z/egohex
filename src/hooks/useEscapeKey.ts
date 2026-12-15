import { useLayoutEffect, useRef } from 'react'

// 保持打开顺序，父层重渲染时不把它挪到子层上面。
const layers: Array<() => void> = []

function handleEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat) return
  // 原生模态框由浏览器派发 cancel，不能同时触发背后页面的返回操作。
  if (document.querySelector('dialog[open]')) return
  event.preventDefault()
  layers.at(-1)?.()
}

export function useEscapeKey(enabled: boolean, onEscape: () => void) {
  const close = useRef(onEscape)
  useLayoutEffect(() => { close.current = onEscape }, [onEscape])
  useLayoutEffect(() => {
    if (!enabled) return
    const layer = () => close.current()
    layers.push(layer)
    if (layers.length === 1) window.addEventListener('keydown', handleEscape)
    return () => {
      layers.splice(layers.indexOf(layer), 1)
      if (layers.length === 0) window.removeEventListener('keydown', handleEscape)
    }
  }, [enabled])
}