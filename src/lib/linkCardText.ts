const URL_TAIL = /[A-Za-z0-9/?#&=%_~+-]/

/** URL 落在 Markdown 图片或 HTML img/src 里时，不应当成链接卡片占位 */
export function isMediaUrlContext(text: string, at: number): boolean {
  if (at < 0) return false
  const head = text.slice(Math.max(0, at - 16), at)
  if (/src\s*=\s*["']?\s*$/i.test(head)) return true
  // ![alt](url 或 <img ... src=url
  const before = text.slice(Math.max(0, at - 400), at)
  const open = before.lastIndexOf('](')
  if (open < 0) return false
  if (before.slice(open + 2).includes(')')) return false
  const bang = before.lastIndexOf('![', open)
  const bracket = before.lastIndexOf('[', open)
  return bang >= 0 && bang === bracket - 1
}

/** 卡片 URL 在正文中的位置；要求后面不再接 URL 字符，避免命中更长链接的前缀 */
export function cardUrlIndex(text: string, url: string): number {
  for (let at = text.indexOf(url); at >= 0; at = text.indexOf(url, at + 1)) {
    if (URL_TAIL.test(text[at + url.length] ?? '')) continue
    if (isMediaUrlContext(text, at)) continue
    return at
  }
  return -1
}
