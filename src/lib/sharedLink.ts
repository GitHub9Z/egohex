const PLATFORMS: { name: string; hosts: string[] }[] = [
  { name: '小红书', hosts: ['xiaohongshu.com', 'xhslink.com'] },
  { name: '抖音', hosts: ['douyin.com', 'iesdouyin.com'] },
  { name: 'B站', hosts: ['bilibili.com', 'b23.tv'] },
  { name: '微博', hosts: ['weibo.com', 'weibo.cn'] },
  { name: '知乎', hosts: ['zhihu.com'] },
  { name: '快手', hosts: ['kuaishou.com', 'chenzhongtech.com'] },
  { name: '微信公众号', hosts: ['mp.weixin.qq.com'] },
  { name: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
]

export function extractSharedUrl(text: string): string | null {
  // 规则与 src/lib/httpUrls.ts 保持一致：路径中的英文逗号保留
  const match = text.match(/https?:\/\/[^\s<>"'，。；、）】》」』]+/i)
  if (!match) return null
  let url = match[0]
  for (;;) {
    const next = url.replace(/[)\]}>，。；、）』」》】]+$/, '').replace(/[.,;:!?]+$/, '')
    if (next === url) return url
    url = next
  }
}

export function sharedPlatform(url: string): string | null {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '')
    return PLATFORMS.find((p) => p.hosts.some((h) => host === h || host.endsWith(`.${h}`)))?.name ?? null
  } catch {
    return null
  }
}

const CONSUMED_KEY = 'egohex.shared-link.consumed'
const PENDING_KEY = 'egohex.shared-link.pending'

export function wasSharedLinkConsumed(url: string): boolean {
  try {
    const raw = localStorage.getItem(CONSUMED_KEY)
    if (!raw) return false
    const data = JSON.parse(raw) as { url?: string; at?: number }
    return data.url === url && Date.now() - (data.at ?? 0) < 24 * 60 * 60 * 1000
  } catch {
    return false
  }
}

export function markSharedLinkConsumed(url: string): void {
  try {
    localStorage.setItem(CONSUMED_KEY, JSON.stringify({ url, at: Date.now() }))
  } catch {
    /* ignore storage failures */
  }
}

export function setPendingSharedLink(url: string): void {
  try {
    sessionStorage.setItem(PENDING_KEY, url)
  } catch {
    /* ignore storage failures */
  }
}

export function takePendingSharedLink(): string | null {
  try {
    const url = sessionStorage.getItem(PENDING_KEY)
    if (url) sessionStorage.removeItem(PENDING_KEY)
    return url
  } catch {
    return null
  }
}
