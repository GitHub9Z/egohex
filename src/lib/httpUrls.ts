/**
 * 从正文抽出 http(s) URL。
 * 路径里的英文逗号要保留（如东财 `…/news/1352,20261217….html`），
 * 中文标点与句末英文标点再剥掉。
 */
const URL_MATCH = /https?:\/\/[^\s<>"'，。；、）】》」』]+/gi

export function cleanHttpUrl(raw: string): string {
  let url = raw
  for (;;) {
    const next = url.replace(/[)\]}>，。；、）』」》】]+$/, '').replace(/[.,;:!?]+$/, '')
    if (next === url) return url
    url = next
  }
}

export function extractHttpUrls(text: string, limit = Infinity): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const match of text.matchAll(URL_MATCH)) {
    const clean = cleanHttpUrl(match[0])
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    out.push(clean)
    if (out.length >= limit) break
  }
  return out
}

/** 已存卡片 URL 比正文里的完整链接短（常见：逗号处被截断） */
export function linkCardUrlTruncated(body: string, cardUrl: string): boolean {
  const at = body.indexOf(cardUrl)
  if (at < 0) return false
  const next = body[at + cardUrl.length] ?? ''
  return /[A-Za-z0-9/?#&=%_~+.,-]/.test(next)
}
