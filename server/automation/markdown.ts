/** 只接受搜索工具返回的来源。把引文放在原段之后，每条链接单独成段。 */
export function normalizeDraft(text: string, allowed: Set<string>) {
  const [first, ...lines] = text.trim().split(/\r?\n/)
  const heading = (line: string) => line.replace(/\*\*/g, '').replace(/^#{1,6}\s*/, '').trim()
  const title = Array.from(heading(first ?? '')).slice(0, 20).join('')
  if (!title || /https?:\/\//i.test(first)) return null
  const seen = new Set<string>()
  const parts = ['# ' + title, '']
  let textLength = 0
  for (const line of lines) {
    if (!textLength && heading(line.trim()) === heading(first)) continue
    const links: string[] = []
    const clean = line
      .replace(/!?\[[^\]\n]*\]\(\s*(https?:\/\/[^\s]+?)\s*\)(?=\s|$|[，。；、！？,;.!?])/gi, '$1')
      .replace(/https?:\/\/[^\s<>"'，。；、！？）】》」』]+/gi, raw => {
        let url = raw
        while (url && !allowed.has(url) && /[)\]}.,;:!?*_~\x60]$/.test(url)) url = url.slice(0,-1)
        if (allowed.has(url) && !seen.has(url) && seen.size < 4) {
          links.push(url)
          seen.add(url)
        }
        return raw.slice(url.length).replace(/[^)\]}]/g, '')
      })
      .replace(/[（(【<《「[]\s*(?:(?:来源|原文|参考链接|链接|出处)\s*[：:]?\s*)?[）)】>》」\]]/g, '')
      .replace(/(?:查看原文|来源|原文|参考链接|链接|出处)\s*[：:]\s*[。.,，;；]*$/g, '')
      .replace(/^[\s\-*>#]*(?:查看原文|来源|原文|参考链接|链接|出处)[\s\-*>#:：。]*$/g, '')
      .replace(/^[\s\p{P}\p{S}]+$/u, '')
      .trimEnd()
    if (clean.trim()) {
      textLength += Array.from(clean.trim()).length
      parts.push(clean)
    } else if (parts.at(-1)) parts.push('')
    for (const url of links) {
      if (parts.at(-1)) parts.push('')
      parts.push(url, '')
    }
  }
  const body = parts.join('\n').trim()
  // 不截断 URL 或把缺少来源的文章发布出去。
  if (!textLength || textLength > 900 || !seen.size || body.length > 5000) return null
  return { title, body, urls: [...seen] }
}
