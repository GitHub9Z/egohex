import type { LinkCard } from '@/types/post'

const TIMEOUT_MS = 4000
const PREVIEW_TIMEOUT_MS = 2500
const MAX_BYTES = 512 * 1024

/**
 * 抓取链接的 og:image / twitter:image，用作预览卡片配图。
 * 只接受公网 http(s) 地址，限制超时与读取体积，失败一律返回 null（卡片照常展示）。
 */
export async function fetchLinkImage(rawUrl: string): Promise<string | null> {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  if (!/^https?:$/.test(url.protocol) || isBlockedHost(url.hostname)) return null

  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; EgoHexBot/1.0; +https://egohex.com)',
        accept: 'text/html,application/xhtml+xml',
      },
    })
    if (!res.ok) return null
    if (!(res.headers.get('content-type') ?? '').includes('text/html')) return null
    if (isBlockedHost(new URL(res.url).hostname)) return null

    const html = await readLimited(res)
    const src = extractImageUrl(html)
    if (!src) return null

    const image = new URL(src, res.url)
    if (!/^https?:$/.test(image.protocol) || isBlockedHost(image.hostname)) return null
    return image.toString()
  } catch {
    return null
  }
}

/** 给一批卡片补配图；已经有图或抓取失败的保持原样 */
function metaContent(html: string, key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? []
  const re = new RegExp(`(?:property|name|itemprop)\s*=\s*["']${key}["'][^>]*content\s*=\s*["']([^"']+)["']`, 'i')
  for (const tag of tags) {
    const value = tag.match(re)?.[1]?.trim()
    if (value) return value
  }
  return null
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

/** 生成链接卡片元数据；抓取失败也返回一个可用卡片 */
export async function fetchLinkCard(rawUrl: string): Promise<LinkCard> {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return { url: rawUrl, title: rawUrl, site: '' }
  }
  if (!/^https?:$/.test(url.protocol) || isBlockedHost(url.hostname)) {
    return { url: rawUrl, title: url.hostname, site: url.hostname }
  }
  const fallback: LinkCard = {
    url: rawUrl,
    title: url.hostname,
    site: url.hostname,
  }
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(PREVIEW_TIMEOUT_MS),
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; EgoHexBot/1.0; +https://egohex.com)',
        accept: 'text/html,application/xhtml+xml',
      },
    })
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) return fallback
    if (isBlockedHost(new URL(res.url).hostname)) return fallback
    const html = await readLimited(res)
    const title = decodeEntities(
      metaContent(html, 'og:title') || metaContent(html, 'twitter:title') || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '',
    ).slice(0, 160)
    const description = decodeEntities(
      metaContent(html, 'og:description') || metaContent(html, 'description') || metaContent(html, 'twitter:description') || '',
    ).slice(0, 280)
    const site = decodeEntities(metaContent(html, 'og:site_name') || new URL(res.url).hostname).slice(0, 80)
    const image = await Promise.resolve(extractImageUrl(html)).then((src) => {
      if (!src) return undefined
      try {
        const parsed = new URL(src, res.url)
        return /^https?:$/.test(parsed.protocol) && !isBlockedHost(parsed.hostname) ? parsed.toString() : undefined
      } catch {
        return undefined
      }
    })
    return {
      url: rawUrl,
      title: title || fallback.title,
      site,
      ...(description ? { description } : {}),
      ...(image ? { image } : {}),
    }
  } catch {
    return fallback
  }
}

const ASSET_URL = /\.(?:png|jpe?g|gif|webp|svg|mp4|mov|webm|pdf)(?:[?#]|$)/i

/** 从普通正文提取 URL，最多 6 个；图片/视频等资源链接不生成文章卡片 */
export async function buildLinkCards(text: string): Promise<LinkCard[]> {
  const urls: string[] = []
  const seen = new Set<string>()
  for (const match of text.matchAll(/https?:\/\/[^\s<>"'）】,，。；;]+/gi)) {
    const clean = match[0].replace(/[.)\]}>，。；;]+$/, '')
    if (!clean || ASSET_URL.test(clean) || seen.has(clean)) continue
    seen.add(clean)
    urls.push(clean)
    if (urls.length >= 6) break
  }
  return Promise.all(urls.map((url) => fetchLinkCard(url)))
}

export async function attachLinkImages(cards: LinkCard[]): Promise<LinkCard[]> {
  return Promise.all(
    cards.map(async (card) =>
      card.image ? card : { ...card, ...(await imageProp(card.url)) },
    ),
  )
}

async function imageProp(url: string): Promise<{ image?: string }> {
  const image = await fetchLinkImage(url)
  return image ? { image } : {}
}

function extractImageUrl(html: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? []
  for (const tag of tags) {
    if (
      !/(?:property|name|itemprop)\s*=\s*["'](?:og:image(?::url|:secure_url)?|twitter:image(?::src)?|image)["']/i.test(tag)
    ) {
      continue
    }
    const content = tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1]?.trim()
    if (content) return content
  }
  const linkTag = html.match(/<link\b[^>]*rel\s*=\s*["']image_src["'][^>]*>/i)?.[0]
  return linkTag?.match(/href\s*=\s*["']([^"']+)["']/i)?.[1]?.trim() ?? null
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let size = 0
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    chunks.push(value)
    size += value.byteLength
  }
  void reader.cancel().catch(() => {})
  const merged = new Uint8Array(Math.min(size, MAX_BYTES))
  let offset = 0
  for (const chunk of chunks) {
    const take = Math.min(chunk.byteLength, merged.byteLength - offset)
    if (take <= 0) break
    merged.set(chunk.subarray(0, take), offset)
    offset += take
  }
  return new TextDecoder('utf-8').decode(merged)
}

/** 阻止抓取内网/本机地址，避免被当成 SSRF 跳板 */
function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true
  if (host.includes(':') || host.startsWith('[')) return true
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!m) return false
  const a = Number(m[1])
  const b = Number(m[2])
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  )
}
