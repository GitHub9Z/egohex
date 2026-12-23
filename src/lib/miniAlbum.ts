import { scaledIncome, rule } from '@/lib/miniBalance'
import { CARDS, cardById, type BeastLook, type DrawCount } from './starBeast'
import { combinationKey, makeSet, PARTS, SET_ODDS, type Parts, type Tier } from './jetSets'
import { DEFAULT_PACK, PACK_IDS, isPackId, packOdds, packPity, type PackId } from './miniPacks'

export const odds = (tier: Tier) => rule('odds' + tier)
export type Album = {
  meters: number
  guaranteed?: number
  unlocked?: string[]
  keys: string[]
  sold: string[]
  shopCount: number
  worn: string | null
  scene: BeastLook['scene'] | null
  packStock: Partial<Record<PackId, number>>
  srPity: number
  ssrPity: number
}
export const emptyAlbum = (): Album => ({
  meters: 0,
  keys: [],
  sold: [],
  shopCount: 0,
  worn: null,
  scene: null,
  packStock: {},
  srPity: 0,
  ssrPity: 0,
})
export const scenes = CARDS.filter((c) => c.slot === 'scene')
export function sceneGoal(index: number) {
  const skin = scenes[index]?.skin
  const override = skin ? rule('scene_' + skin) : -1
  return override >= 0 ? override : index * rule('scene')
}
// Permanent, append-only skin codes. The art catalog may be reordered freely.
// Two base-36 digits per slot, including 00 for the starter. No pilot or scene in this key.
const codes = {
  head: 'polar rhino duck cube solar prism hound tide sprout cat frog cyborg bat eclipse toast bloom bunny nova fox penguin panda bee ghost dragon lion abyss rally witch melon tomb vinyl chef crane lotus samurai peach clock orca scarab pirate comet cactus opera cocoa medusa magma pixel moth clown king reed snow slime puff toad knight chick owl alien cassette mummy swan radish raccoon'.split(
    ' ',
  ),
  body: 'polar sprout solar tide prism eclipse bloom nova ranger pilot sailor solarflare lion abyss rally witch melon tomb vinyl chef crane lotus samurai peach clock orca scarab pirate comet cactus opera cocoa medusa magma pixel moth clown king reed snow'.split(
    ' ',
  ),
  back: 'polar solar flare steam tide prism kiln rescue sprout frost rainbow orbit eclipse oxygen sunwing bloom soda nova crystal bee leaf sonic lunar ink lion abyss rally witch melon tomb vinyl chef crane lotus samurai peach clock orca scarab pirate comet cactus opera cocoa medusa magma pixel moth clown king reed snow slime puff toad knight chick owl alien cassette mummy swan radish raccoon'.split(
    ' ',
  ),
}
export function setId(parts: Parts) {
  return PARTS.map((slot) => {
    const code = codes[slot].indexOf(parts[slot])
    if (code < 0 || code >= 1296) throw new RangeError('Unassigned skin code')
    return code.toString(36).toUpperCase().padStart(2, '0')
  }).join('')
}
export function albumSet(key: string) {
  const [head, body, back] = key.split('/')
  const parts = { head, body, back } as Parts
  return makeSet(setId(parts), parts, '')
}

// 27 small Cartesian blocks, grouped by their highest tier. This gives each
// combination in a tier equal weight without materialising 150k triples.
const groups = PARTS.map((slot) =>
  SET_ODDS.map(({ tier }) => CARDS.filter((c) => c.slot === slot && c.tier === tier).map((c) => c.skin)),
)
const pools = SET_ODDS.map(({ tier }, level) => {
  const blocks = []
  let size = 0
  for (let h = 0; h <= level; h++)
    for (let b = 0; b <= level; b++)
      for (let j = 0; j <= level; j++) {
        if (Math.max(h, b, j) !== level) continue
        const heads = groups[0][h],
          bodies = groups[1][b],
          backs = groups[2][j]
        const length = heads.length * bodies.length * backs.length
        blocks.push({ heads, bodies, backs, start: size, length })
        size += length
      }
  return { tier, size, blocks }
})
const total = pools.reduce((n, p) => n + p.size, 0)
const earnedPacks = (a: Album) =>
  Math.max(a.guaranteed ?? 0, rule('welcome') + Math.floor(a.meters / rule('pack')))
export function nextPackDistance(a: Album) {
  // When a more expensive schedule takes over, already awarded milestones cannot pay twice.
  return (earnedPacks(a) + 1 - rule('welcome')) * rule('pack') - a.meters
}
export function preserveUnlocks(a: Album) {
  a.guaranteed = earnedPacks(a)
  a.unlocked = scenes.filter((_, i) => sceneOpen(a, i)).map((c) => c.skin)
}
export const sceneOpen = (a: Album, i: number) =>
  !!a.unlocked?.includes(scenes[i]?.skin) || a.meters >= sceneGoal(i)
export const availablePacks = (a: Album, pack: PackId = DEFAULT_PACK) =>
  pack === DEFAULT_PACK
    ? Math.max(0, Math.min(total, earnedPacks(a) + (a.shopCount ?? 0)) - a.keys.length)
    : Math.max(0, a.packStock?.[pack] ?? 0)
export const totalPacks = (a: Album) =>
  PACK_IDS.reduce((sum, pack) => sum + availablePacks(a, pack), 0)

export function restoreAlbum(raw?: Partial<Album>) {
  const a = emptyAlbum()
  if (!raw) return a
  if (Number.isSafeInteger(raw.meters) && raw.meters! >= 0) a.meters = raw.meters!
  if (Number.isSafeInteger(raw.guaranteed) && raw.guaranteed! >= 0) a.guaranteed = raw.guaranteed
  if (Array.isArray(raw.unlocked))
    a.unlocked = [
      ...new Set(
        raw.unlocked.filter(
          (skin): skin is string => typeof skin === 'string' && scenes.some((c) => c.skin === skin),
        ),
      ),
    ]
  if (raw.packStock && typeof raw.packStock === 'object')
    for (const pack of PACK_IDS) {
      if (pack === DEFAULT_PACK) continue
      const n = raw.packStock[pack]
      if (Number.isSafeInteger(n) && n! >= 0) a.packStock[pack] = Math.min(n!, 999)
    }
  a.srPity = Number.isSafeInteger(raw.srPity) && raw.srPity! >= 0 ? Math.min(raw.srPity!, 10000) : 0
  a.ssrPity = Number.isSafeInteger(raw.ssrPity) && raw.ssrPity! >= 0 ? Math.min(raw.ssrPity!, 10000) : 0
  const rawKeys = Array.isArray(raw.keys) ? raw.keys : []
  if (Number.isSafeInteger(raw.shopCount) && raw.shopCount! > 0)
    a.shopCount = Math.min(rawKeys.length, raw.shopCount!)
  const maxKeys = Math.min(total, earnedPacks(a) + a.shopCount)
  const valid = new Set<string>()
  for (const key of rawKeys.slice(0, maxKeys)) {
    if (typeof key !== 'string') continue
    const parts = key.split('/')
    if (
      parts.length === 3 &&
      PARTS.every((slot, i) => {
        const c = cardById(slot + '-' + parts[i])
        return c && c.tier !== 'N'
      })
    )
      valid.add(key)
  }
  a.keys = [...valid]
  a.shopCount = Math.min(a.shopCount, a.keys.length)
  if (Array.isArray(raw.sold)) a.sold = [...new Set(raw.sold.filter((k) => valid.has(k)))]
  if (raw.worn && valid.has(raw.worn) && !a.sold.includes(raw.worn)) a.worn = raw.worn
  const i = scenes.findIndex((c) => c.skin === raw.scene)
  if (i >= 0 && (a.unlocked?.includes(scenes[i].skin) || a.meters >= sceneGoal(i))) a.scene = scenes[i].skin
  return a
}

export function owned(a: Album, key: string) {
  return a.keys.includes(key) && !a.sold?.includes(key)
}

const rate = (tier: Tier) => ({
  get sell() {
    return scaledIncome(Math.round(rule('sell' + tier) * 10000)) / 10000
  },
  get buy() {
    return rule('buy' + tier)
  },
})
export const tradeRates = { R: rate('R'), SR: rate('SR'), SSR: rate('SSR') }
export const SHOP_PAGE = 8
export function shopPage(keys: string[], page: number, part?: string) {
  if (part) {
    const card = cardById(part)
    if (!card || card.slot === 'scene' || card.tier === 'N') return { keys: [], total: 0, page }
    const slot = PARTS.indexOf(card.slot)
    keys = keys.filter((k) => k.split('/')[slot] === card.skin)
  }
  const weight = { R: 1, SR: 2, SSR: 3 }
  const rows = keys.map((key) => ({ key, weight: weight[albumSet(key).tier] }))
  rows.sort((a, b) => b.weight - a.weight || (a.key < b.key ? -1 : 1))
  return {
    keys: rows.slice(page * SHOP_PAGE, (page + 1) * SHOP_PAGE).map((r) => r.key),
    total: rows.length,
    page,
  }
}

export function openPacks(
  a: Album,
  count: DrawCount,
  random: (limit: number) => number,
  retired: readonly string[] = [],
  pack: PackId = DEFAULT_PACK,
) {
  if (count !== 1 && count !== 10) return '无效数量'
  if (!isPackId(pack)) return '无效卡包'
  if (availablePacks(a, pack) < count) return '可开卡包不足'
  a.packStock ??= {}
  a.srPity ??= 0
  a.ssrPity ??= 0
  const skipped: Record<Tier, number[]> = { R: [], SR: [], SSR: [] }
  const excluded = new Set([...a.keys, ...retired])
  if (total - excluded.size < count) return '剩余款式不足'
  for (const key of excluded) {
    const [head, body, back] = key.split('/') as [Parts['head'], Parts['body'], Parts['back']]
    const tier = makeSet('', { head, body, back }, '').tier
    const block = pools
      .find((p) => p.tier === tier)!
      .blocks.find((b) => b.heads.includes(head) && b.bodies.includes(body) && b.backs.includes(back))!
    const { heads, bodies, backs, start } = block
    skipped[tier].push(
      start +
        (heads.indexOf(head) * bodies.length + bodies.indexOf(body)) * backs.length +
        backs.indexOf(back),
    )
  }
  for (const indices of Object.values(skipped)) indices.sort((x, y) => x - y)
  const rates = packOdds(pack)
  const scale = Object.values(rates).some((value) => !Number.isInteger(value)) ? 100 : 1
  const weight = (tier: Tier) => Math.round(rates[tier] * scale)
  const { sr: srLimit, ssr: ssrLimit } = packPity()
  let srPity = a.srPity ?? 0,
    ssrPity = a.ssrPity ?? 0
  const batch: string[] = []
  for (let i = 0; i < count; i++) {
    const ready = pools.filter((p) => skipped[p.tier].length < p.size)
    const weighted = ready.filter((p) => weight(p.tier) > 0)
    if (!ready.length) return '剩余款式不足'
    const forced: Tier | null = ssrPity + 1 >= ssrLimit ? 'SSR' : srPity + 1 >= srLimit ? 'SR' : null
    let pool = forced ? ready.find((p) => p.tier === forced) : undefined
    if (!pool && forced === 'SR') pool = ready.find((p) => p.tier === 'SSR')
    if (!pool) {
      if (!weighted.length) return '剩余款式不足'
      let roll = random(weighted.reduce((sum, p) => sum + weight(p.tier), 0))
      pool = weighted.find((p) => (roll -= weight(p.tier)) < 0)!
    }
    const tier = pool.tier
    if (tier === 'SSR') srPity = ssrPity = 0
    else if (tier === 'SR') {
      srPity = 0
      ssrPity++
    } else {
      srPity++
      ssrPity++
    }
    const seen = skipped[tier]
    let index = random(pool.size - seen.length),
      before = 0
    while (before < seen.length && seen[before] <= index) {
      before++
      index++
    }
    seen.splice(before, 0, index)
    const { heads, bodies, backs, start } = pool.blocks.find((b) => index < b.start + b.length)!
    const n = index - start
    batch.push(
      combinationKey({
        head: heads[Math.floor(n / bodies.length / backs.length)],
        body: bodies[Math.floor(n / backs.length) % bodies.length],
        back: backs[n % backs.length],
      } as Parts),
    )
  }
  a.keys.push(...batch)
  a.srPity = srPity
  a.ssrPity = ssrPity
  if (pack !== DEFAULT_PACK) {
    a.packStock[pack] = Math.max(0, (a.packStock[pack] ?? 0) - count)
    a.shopCount = (a.shopCount ?? 0) + count
  }
}
