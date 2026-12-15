import { DAY } from '@server/rateLimit'
import { CLAIM_TTL_DAYS, type PostDoc } from '@/types/post'

const CLAIM_TTL_MS = CLAIM_TTL_DAYS * DAY

export function claimExpired(post: Pick<PostDoc, 'tagClaim' | 'createdAt'>): boolean {
  return (
    post.tagClaim?.status === 'pending' && Date.parse(post.createdAt) + CLAIM_TTL_MS < Date.now()
  )
}

export function cleanLinkCards(cards: NonNullable<PostDoc['linkCards']>): NonNullable<PostDoc['linkCards']> {
  const out: NonNullable<PostDoc['linkCards']> = []
  const seen = new Set<string>()
  for (const c of cards) {
    const url = String(c.url ?? '').trim()
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue
    seen.add(url)
    out.push({
      url,
      title: String(c.title ?? '').trim().slice(0, 120) || url,
      site: String(c.site ?? '').trim().slice(0, 40),
      ...(c.description ? { description: String(c.description).trim().slice(0, 160) } : {}),
      ...(c.image && /^https?:\/\//i.test(c.image) ? { image: String(c.image).slice(0, 512) } : {}),
    })
    if (out.length >= 6) break
  }
  return out
}
