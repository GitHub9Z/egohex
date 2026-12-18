const URL_TAIL = /[A-Za-z0-9/?#&=%_~+.,-]/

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

/**
 * 卡片 URL 在正文中的位置。
 * 若存库 URL 在逗号等处被截断，仍命中前缀，并由 expandCardUrlSpan 吃掉后缀。
 */
export function cardUrlIndex(text: string, url: string): number {
  for (let at = text.indexOf(url); at >= 0; at = text.indexOf(url, at + 1)) {
    if (isMediaUrlContext(text, at)) continue
    const next = text[at + url.length] ?? ''
    // 完整命中：后面不是 URL 续写
    if (!URL_TAIL.test(next)) return at
    // 截断命中：后面接着逗号/路径续写，也算（替换时会扩到完整 URL）
    if (next === ',' || next === '.' || next === ';' || next === '?' || next === '#' || next === '&' || next === '/') {
      return at
    }
  }
  return -1
}

/** 从卡片 URL 起点扩到正文里的完整链接（修复东财等路径含逗号被截断） */
export function expandCardUrlSpan(text: string, at: number, url: string): { end: number; href: string } {
  let end = at + url.length
  while (URL_TAIL.test(text[end] ?? '')) end += 1
  let href = text.slice(at, end)
  href = href.replace(/[)\]}>，。；、）』」》】]+$/, '').replace(/[.,;:!?]+$/, '')
  return { end: at + href.length, href }
}
