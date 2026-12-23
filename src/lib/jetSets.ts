import { careerPool } from './careerDrops'
import type { RideId } from './jetMounts'
import {
  CARDS,
  cardById,
  DRAW_PRICE,
  RARITIES,
  STARTER,
  type BeastLook,
  type CardId,
  type DrawCount,
} from './starBeast'

export const PARTS = ['head', 'body', 'back'] as const
export type Parts = Pick<BeastLook, (typeof PARTS)[number]>
export type Tier = (typeof RARITIES)[number]
export const SET_ODDS = [
  { tier: 'R', pct: 85 },
  { tier: 'SR', pct: 13 },
  { tier: 'SSR', pct: 2 },
] as const
export const SCENE_PRICES = { N: 0, R: 6, SR: 12, SSR: 24 }
export const MAX_PRICE = 9999
export const PAGE_SIZE = 8
export type Listing = { id: string; price: number; createdAt: string }
export type JetSet = {
  id: string
  parts: Parts
  tier: Tier
  mintedAt: string
  transfers: number
  listing?: Listing
}
export type Offer = JetSet & { listing: Listing; mine: boolean }
export type MarketPage = { items: Offer[]; total: number }
export type Trade = { price: number; createdAt: string; transfer: number }
export type MarketAction = {
  action: 'list' | 'buy' | 'cancel'
  setId: string
  listingId?: string
  expectedPrice: number
}
export type BeastState = {
  userId: string
  look: BeastLook
  active: boolean
  owned: CardId[]
  available: number
  influence: number
  revision: number
  mapIncome?: number
  unclaimed?: number
  ride: RideId
  careers: string[]
  skins: RideId[]
  bonus?: RideId[]
  firstDraw: boolean
  sets: JetSet[]
  equipped: string | null
  batch?: JetSet[]
}
export const drawPrice = (first: boolean, count: DrawCount = 1) =>
  count * DRAW_PRICE - (first ? DRAW_PRICE - 1 : 0)
export const setLook = (item: JetSet, scene = STARTER.scene): BeastLook => ({ ...item.parts, scene })
export const compareSets = (a: JetSet, b: JetSet) =>
  RARITIES.indexOf(b.tier) - RARITIES.indexOf(a.tier) || b.id.localeCompare(a.id)
function highestTier(a: string, b: string, c: string): Tier {
  if (a === 'SSR' || b === 'SSR' || c === 'SSR') return 'SSR'
  if (a === 'SR' || b === 'SR' || c === 'SR') return 'SR'
  return 'R'
}
export function makeSet(id: string, parts: Parts, mintedAt: string): JetSet {
  // Copy exactly three keys. No equipped scene or other look metadata is transferable.
  const { head, body, back } = parts
  const cards = PARTS.map((slot) => cardById(slot + '-' + parts[slot])!)
  if (cards.some((card) => !card || card.tier === 'N')) throw new RangeError('Invalid set')
  const tier = highestTier(cards[0].tier, cards[1].tier, cards[2].tier)
  return { id, parts: { head, body, back }, tier, mintedAt, transfers: 0 }
}
const heads = CARDS.filter((c) => c.slot === 'head' && c.tier !== 'N')
const bodies = CARDS.filter((c) => c.slot === 'body' && c.tier !== 'N')
const backs = CARDS.filter((c) => c.slot === 'back' && c.tier !== 'N')

// Keep a permanent key based on skins, independent of catalogue order, serial and scene.
export const combinationKey = ({ head, body, back }: Parts) => [head, body, back].join('/')
function buildPools() {
  const pools: Record<Tier, { parts: Parts; key: string; cards: string[] }[]> = { R: [], SR: [], SSR: [] }
  for (const head of heads)
    for (const body of bodies)
      for (const back of backs) {
        const parts = { head: head.skin, body: body.skin, back: back.skin } as Parts
        pools[highestTier(head.tier, body.tier, back.tier)].push({
          parts,
          key: combinationKey(parts),
          cards: [head.id, body.id, back.id],
        })
      }
  return pools
}
let pools: ReturnType<typeof buildPools> | undefined
export function drawSets(
  count: DrawCount,
  random: (max: number) => number,
  serial: (i: number) => string,
  mintedAt: string,
  issued: ReadonlySet<string> = new Set(),
  careers: readonly string[] = [],
) {
  const locked = careerPool(careers)
  const source = (pools ??= buildPools())
  const buckets = SET_ODDS.map(({ tier, pct }) => ({
    pct,
    items: source[tier].filter((item) => !issued.has(item.key) && !item.cards.some((id) => locked.has(id))),
  }))
  if (buckets.reduce((n, b) => n + b.items.length, 0) < count) return []
  return Array.from({ length: count }, (_, i) => {
    const remaining = buckets.filter((b) => b.items.length)
    let ticket = random(remaining.reduce((n, b) => n + b.pct, 0))
    const { items } = remaining.find((b) => (ticket -= b.pct) < 0)!
    const choice = random(items.length)
    const { parts } = items[choice]
    items[choice] = items[items.length - 1]
    items.pop()
    return makeSet(serial(i), parts, mintedAt)
  })
}

// Marginal chance of a specific part in a fresh, fully unlocked pool. Count
// triples whose maximum tier is exactly t by subtracting the preceding prefix.
export function initialPartOdds(id: CardId, odds?: (tier: Tier) => number) {
  const part = cardById(id)
  if (!part || part.tier === 'N' || part.slot === 'scene') return 0
  let prev = 0,
    hits = 0,
    probability = 0
  for (const { tier, pct } of SET_ODDS) {
    let total = 1,
      match = 1
    for (const cards of [heads, bodies, backs]) {
      const eligible = cards.filter(
        (c) => c.tier !== 'N' && RARITIES.indexOf(c.tier) <= RARITIES.indexOf(tier),
      )
      total *= eligible.length
      match *= cards[0].slot === part.slot ? Number(eligible.some((c) => c.id === id)) : eligible.length
    }
    if (total > prev) probability += ((odds ? odds(tier) : pct) * (match - hits)) / (total - prev)
    prev = total
    hits = match
  }
  return probability
}

// Rank only wearable parts. The eligibility pool changes with each mint,
// so use the same all-unlocked, unissued baseline as the career book.
export function rankedParts(odds?: (tier: Tier) => number) {
  const rows = CARDS.filter((c) => c.slot !== 'scene').map((card) => ({
    card,
    chance: initialPartOdds(card.id, odds),
  }))
  const weight = (tier: string) => RARITIES.findIndex((t) => t === tier)
  rows.sort((a, b) => weight(b.card.tier) - weight(a.card.tier) || a.chance - b.chance)
  let rank = 0
  return rows.map(({ card, chance }, i) => {
    if (!i || rows[i - 1].card.tier !== card.tier || rows[i - 1].chance !== chance) rank = i + 1
    return { card, chance, rank }
  })
}
