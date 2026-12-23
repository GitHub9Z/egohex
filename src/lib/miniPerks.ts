import { rule } from '@/lib/miniBalance'
import { cardById, type Card, type Rarity } from './starBeast'
import { PARTS, type Parts } from './jetSets'

// Style associations remain stable if cards are reordered or added to the catalog.
// Durations are expressed in 60 Hz ticks and multipliers in percentage points.
export const level = { N: 0, R: 1, SR: 2, SSR: 3 }
const specs = {
  magnet: ['金币吸力', 'px'],
  loot: ['寻宝范围', 'px'],
  aim: ['符文准心', 'px'],
  coin: ['金币收益', '%'],
  guard: ['骑乘无敌', 's'],
  charge: ['初始龙能', '%'],
  duration: ['道具时长', 's'],
  pickup: ['道具范围', 'px'],
  miles: ['里程', '%'],
  rush: ['符文冲刺', '%'],
  skill: ['大招时长', 's'],
  launch: ['起飞时长', 's'],
} as const
export type Trait = keyof typeof specs
export type Perks = Partial<Record<Trait, number>>
const styles: Record<Exclude<Card['slot'], 'scene'>, Partial<Record<Trait, string>>> = {
  head: {
    magnet: 'rhino cube cyborg bat nova bee vinyl lotus samurai medusa pixel moth puff alien cassette mummy',
    loot: 'hound cat penguin fox abyss tomb chef scarab pirate cocoa reed slime toad owl radish raccoon',
    aim: 'prism tide frog bunny ghost dragon lion rally crane orca opera king knight chick swan',
    coin: 'duck solar sprout eclipse toast bloom panda witch melon peach clock comet cactus magma clown snow',
  },
  body: {
    guard: 'tide eclipse melon tomb samurai orca scarab cactus snow',
    charge: 'solar prism rally vinyl peach comet magma pixel clown king',
    duration: 'solarflare sprout bloom nova sailor lion witch chef clock opera cocoa',
    pickup: 'ranger pilot abyss crane lotus pirate medusa moth reed',
  },
  back: {
    miles:
      'steam kiln sprout frost rainbow oxygen sunwing leaf lunar rally crane comet moth king swan radish',
    rush: 'solar flare prism sonic lion melon tomb samurai scarab pirate cactus magma clown snow knight chick',
    skill: 'tide orbit eclipse bloom nova bee abyss vinyl lotus orca opera medusa reed puff toad alien',
    launch: 'rescue soda crystal ink witch chef peach clock cocoa pixel slime owl cassette mummy raccoon',
  },
}
const byPart = new Map<string, Trait>()
for (const slot of PARTS)
  for (const [key, names] of Object.entries(styles[slot])) {
    for (const skin of names.split(' ')) byPart.set(slot + '-' + skin, key as Trait)
  }
export function ability(card: Card) {
  const key = byPart.get(card.id)
  if (!key || card.tier === 'N') return
  const [name, unit] = specs[key],
    base = rule('perk_' + key + '_' + card.tier),
    value = Math.min(key === 'charge' ? 100 : Infinity, Math.round((base * rule('part_' + card.id)) / 100))
  const amount =
    key === 'coin' || key === 'miles'
      ? '×' + (100 + value) / 100
      : '+' + (unit === 's' ? Math.round((value / 60) * 100) / 100 : value) + unit
  return { key, value, amount, label: name + ' ' + amount }
}
export function perksFor(look: Parts) {
  const perks: Perks = {}
  for (const slot of PARTS) {
    const stat = ability(cardById(slot + '-' + look[slot])!)
    if (stat) perks[stat.key] = stat.value
  }
  return perks
}
export function rarityScore(tiers: Rarity[]) {
  const weights = tiers.map((tier) => level[tier])
  return Math.max(...weights) * 10 + weights.reduce<number>((sum, n) => sum + n, 0)
}
