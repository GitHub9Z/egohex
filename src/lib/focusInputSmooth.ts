/** 移动端输入法弹出后，将输入框滚入可视区（配合 visualViewport inset） */
export function focusInputSmooth(el: HTMLElement) {
  requestAnimationFrame(() => {
    window.setTimeout(() => {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
    }, 100)
  })
}