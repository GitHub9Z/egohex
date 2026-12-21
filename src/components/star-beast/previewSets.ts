import { rideById, rollRides, type RideId } from '@/lib/jetMounts'
import { FREE_CARDS, STARTER, cardById, wear, type CardId, type DrawCount } from '@/lib/starBeast'
import {
  drawPrice,
  combinationKey,
  drawSets,
  makeSet,
  SCENE_PRICES,
  setLook,
  type BeastState,
  type MarketAction,
  type Offer,
  type Parts,
  type Trade,
} from '@/lib/jetSets'

export type LabAction =
  | { showOnBlog: boolean }
  | { count: DrawCount }
  | { setId: string | null }
  | { card: CardId }
  | { scene: CardId; expectedPrice: number }
  | { ride: RideId; expectedPrice: number }
  | MarketAction
export type LabState = BeastState & { demo?: { serial: number; offers: Offer[]; history: Record<string, Trade[]> } }
const examples: Parts[] = [
  { head: 'lion', body: 'lion', back: 'lion' },
  { head: 'fox', body: 'nova', back: 'frost' },
  { head: 'melon', body: 'melon', back: 'melon' },
  { head: 'abyss', body: 'abyss', back: 'oxygen' },
  { head: 'bunny', body: 'bloom', back: 'bloom' },
  { head: 'rally', body: 'rally', back: 'rally' },
  { head: 'witch', body: 'witch', back: 'prism' },
  { head: 'chef', body: 'chef', back: 'chef' },
  { head: 'penguin', body: 'sailor', back: 'soda' },
  { head: 'cat', body: 'pilot', back: 'bee' },
  { head: 'dragon', body: 'solarflare', back: 'sunwing' },
  { head: 'tomb', body: 'tomb', back: 'tomb' },
]
const examplesAt = '2026-01-01T00:00:00.000Z'
const sampleSets = examples.map((parts, i) => makeSet(String(10001 + i).padStart(7, '0'), parts, examplesAt))
export const sample: LabState = {
  userId: '',
  active: true,
  look: STARTER,
  owned: FREE_CARDS,
  available: 595,
  ride: 'pulse',
  careers: [
    'web-frontend',
    'design',
    'advertising',
    'food',
    'film-tv',
    'arts',
    'hospital',
    'ai-agent',
    'ai-infra',
    'ecommerce',
    'ev',
    'autonomous',
    'retail',
    'crossborder',
    'cpg',
    'renewables',
    'power',
    'eco-environment',
  ],
  skins: [],
  influence: 160,
  revision: 0,
  firstDraw: true,
  sets: sampleSets.slice(0, 3),
  equipped: null,
  demo: {
    serial: 10020,
    history: {},
    offers: sampleSets.slice(3).map((item, i) => ({
      ...item,
      mine: false,
      listing: { id: 'demo-' + i, createdAt: examplesAt, price: [88, 5, 36, 12, 6, 4, 8, 68, 55][i] },
    })),
  },
}

// Local-only sample market. Demo assets are never sent to the account API.
export function simulate(state: LabState, cmd: LabAction): LabState {
  const demo = state.demo!
  const next = {
    ...state,
    revision: state.revision + 1,
    batch: undefined,
    bonus: undefined,
    demo: { ...demo },
  } as LabState
  const now = new Date().toISOString()
  if ('showOnBlog' in cmd) next.active = cmd.showOnBlog
  else if ('count' in cmd) {
    next.available -= drawPrice(state.firstDraw, cmd.count)
    next.firstDraw = false
    next.batch = drawSets(
      cmd.count,
      (n) => Math.floor(Math.random() * n),
      (i) => String(demo.serial + i).padStart(7, '0'),
      now,
      new Set([...state.sets, ...demo.offers].map((item) => combinationKey(item.parts))),
      state.careers,
    )
    if (!next.batch.length) throw Error('剩余组合不足')
    next.bonus = rollRides(cmd.count, state.skins, (n) => Math.floor(Math.random() * n))
    next.skins = [...state.skins, ...next.bonus]
    next.sets = [...state.sets, ...next.batch]
    next.demo!.serial += cmd.count
  } else if ('ride' in cmd) {
    const ride = rideById(cmd.ride)!
    const price = state.skins.includes(ride.id) ? 0 : ride.price
    if (price !== cmd.expectedPrice) throw Error('请确认火花价格')
    if (price > state.available) throw Error('火花不足')
    next.available -= price
    if (price) next.skins = [...state.skins, ride.id]
    next.ride = ride.id
  } else if ('action' in cmd) {
    if (cmd.action === 'buy') {
      const offer = demo.offers.find((o) => o.id === cmd.setId && o.listing.id === cmd.listingId)
      if (!offer) throw Error('挂单已失效')
      const item = { ...makeSet(offer.id, offer.parts, offer.mintedAt), transfers: offer.transfers + 1 }
      next.available -= offer.listing.price
      next.sets = [...state.sets, item]
      next.demo!.offers = demo.offers.filter((o) => o.id !== item.id)
      next.demo!.history = {
        ...demo.history,
        [item.id]: [
          { transfer: item.transfers, createdAt: now, price: offer.listing.price },
          ...(demo.history[item.id] ?? []),
        ],
      }
    } else {
      const listing =
        cmd.action === 'list' ? { id: 'demo-' + next.revision, price: cmd.expectedPrice, createdAt: now } : undefined
      next.sets = state.sets.map((item) => (item.id === cmd.setId ? { ...item, listing } : item))
      if (state.equipped === cmd.setId) {
        next.equipped = null
        next.look = { ...STARTER, scene: state.look.scene }
      }
    }
  } else if ('setId' in cmd) {
    next.equipped = cmd.setId
    next.look = cmd.setId
      ? setLook(state.sets.find((i) => i.id === cmd.setId)!, state.look.scene)
      : { ...STARTER, scene: state.look.scene }
  } else {
    const card = cardById('scene' in cmd ? cmd.scene : cmd.card)!
    if ('scene' in cmd) {
      next.available -= SCENE_PRICES[card.tier]
      next.owned = [...state.owned, card.id]
    }
    next.look = wear(state.look, card)
  }
  if (next.available < 0) throw Error('可用火花不足')
  return next
}
