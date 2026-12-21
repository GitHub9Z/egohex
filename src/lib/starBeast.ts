export const SLOTS = ['head', 'body', 'back', 'scene'] as const
export type Slot = (typeof SLOTS)[number]
export const SLOT_NAME = { head: '头部', body: '身体', back: '喷射器', scene: '背景' }
export const DRAW_PRICE = 6
export type DrawCount = 1 | 10
export const drawPrice = (owned: CardId[], count: DrawCount = 1) =>
  (owned.length === FREE_CARDS.length ? 1 : DRAW_PRICE) + (count - 1) * DRAW_PRICE
export const RARITIES = ['R', 'SR', 'SSR'] as const
export type Rarity = 'N' | (typeof RARITIES)[number]

// The stable id of a card is slot + skin. Inventory order is independent of art order.
export const CATALOG = {
  head: [
    ['polar', '紫晶骑士', 'N'],
    ['rhino', '小犀牛', 'SR'],
    ['duck', '小黄鸭', 'R'],
    ['cube', '红方块', 'SR'],
    ['solar', '笑脸豆', 'R'],
    ['prism', '小恶魔', 'SR'],
    ['hound', '星际猎犬', 'SSR'],
    ['tide', '暗哨', 'SR'],
    ['sprout', '小青鳄', 'R'],
    ['cat', '夜视猫', 'R'],
    ['frog', '呱呱', 'R'],
    ['cyborg', '机械战警', 'SR'],
    ['bat', '夜行蝠', 'SR'],
    ['eclipse', '黑金国王', 'SSR'],
    ['toast', '奶油吐司', 'R'],
    ['bloom', '蘑菇精', 'R'],
    ['bunny', '樱花兔', 'R'],
    ['nova', '星云水母', 'SR'],
    ['fox', '白面灵狐', 'SR'],
    ['penguin', '小企鹅', 'R'],
    ['panda', '竹林熊猫', 'R'],
    ['bee', '蜜糖蜂', 'R'],
    ['ghost', '幽灵团', 'R'],
    ['dragon', '赤焰龙', 'SSR'],
    ['lion', '金睛醒狮', 'SSR'],
    ['abyss', '幽光鮟鱇', 'SSR'],
    ['rally', '飞驰橘盔', 'R'],
    ['witch', '月桂巫帽', 'SR'],
    ['melon', '西瓜鲨', 'R'],
    ['tomb', '青金胡狼', 'SSR'],
    ['vinyl', '跳频耳机', 'R'],
    ['chef', '猫咪主厨', 'R'],
  ],
  body: [
    ['polar', '月白舱服', 'N'],
    ['sprout', '橙光舱服', 'R'],
    ['solar', '深空蓝', 'R'],
    ['tide', '钛合金', 'SR'],
    ['prism', '脉冲紫', 'SR'],
    ['eclipse', '曜金战甲', 'SSR'],
    ['bloom', '树莓围巾', 'R'],
    ['nova', '银河披风', 'SR'],
    ['ranger', '森林游侠', 'R'],
    ['pilot', '飞行夹克', 'R'],
    ['sailor', '水手服', 'R'],
    ['solarflare', '熔岩龙甲', 'SSR'],
    ['lion', '鎏金狮袍', 'SR'],
    ['abyss', '潜渊鳞甲', 'SSR'],
    ['rally', '方格赛车服', 'SSR'],
    ['witch', '星屑斗篷', 'R'],
    ['melon', '泳圈背心', 'R'],
    ['tomb', '圣甲护卫', 'SR'],
    ['vinyl', '电音夹克', 'SR'],
    ['chef', '红结围裙', 'R'],
  ],
  back: [
    ['polar', '岩芯一号', 'N'],
    ['solar', '赤焰涡轮', 'R'],
    ['flare', '警戒火箭', 'R'],
    ['steam', '蒸汽锅炉', 'R'],
    ['tide', '电弧阵列', 'SR'],
    ['prism', '双钳推进', 'SR'],
    ['kiln', '熔炉引擎', 'R'],
    ['rescue', '急救推进', 'SR'],
    ['sprout', '微笑脉冲', 'R'],
    ['frost', '冰川引擎', 'SR'],
    ['rainbow', '虹光引擎', 'SR'],
    ['orbit', '引力核心', 'SSR'],
    ['eclipse', '黑金引擎', 'SSR'],
    ['oxygen', '深潜气舱', 'SR'],
    ['sunwing', '太阳神翼', 'SSR'],
    ['bloom', '樱花涡扇', 'R'],
    ['soda', '汽泡推进', 'R'],
    ['nova', '彗星引擎', 'SR'],
    ['crystal', '晶棱引擎', 'SR'],
    ['bee', '蜂巢涡轮', 'R'],
    ['leaf', '翠羽双翼', 'R'],
    ['sonic', '音浪炮', 'R'],
    ['lunar', '月牙引擎', 'R'],
    ['ink', '墨迹喷筒', 'R'],
    ['lion', '连珠花炮', 'SSR'],
    ['abyss', '水母脉冲', 'R'],
    ['rally', '氮气双涡轮', 'SR'],
    ['witch', '秘药熔炉', 'SSR'],
    ['melon', '冰瓜汽泵', 'R'],
    ['tomb', '日轮圣甲虫', 'R'],
    ['vinyl', '重低音炮', 'SSR'],
    ['chef', '拉面锅炉', 'R'],
  ],
  scene: [
    ['polar', '浮空原野', 'N'],
    ['sprout', '萤火森林', 'R'],
    ['solar', '落日海湾', 'R'],
    ['tide', '极光雪夜', 'SR'],
    ['prism', '霓虹港口', 'SR'],
    ['eclipse', '黄金神殿', 'SSR'],
    ['bloom', '樱花小径', 'R'],
    ['nova', '星环基地', 'SR'],
    ['dunes', '流沙遗迹', 'R'],
    ['lagoon', '珊瑚浅海', 'R'],
    ['orchard', '风车牧场', 'R'],
    ['rift', '赤月火山', 'SSR'],
    ['lion', '上元灯市', 'R'],
    ['abyss', '失落海城', 'SR'],
    ['rally', '云端赛道', 'R'],
    ['witch', '月影魔堡', 'SSR'],
    ['melon', '椰岛浪花', 'SR'],
    ['tomb', '沙海金字塔', 'SSR'],
    ['vinyl', '午夜声场', 'R'],
    ['chef', '雨巷面馆', 'SR'],
  ],
} as const satisfies Record<Slot, readonly (readonly [string, string, Rarity])[]>
export type BeastLook = { [S in Slot]: (typeof CATALOG)[S][number][0] }
export const THEMES = {
  lion: '醒狮贺岁',
  abyss: '深海奇航',
  rally: '极速拉力',
  witch: '魔法之夜',
  melon: '盛夏冲浪',
  tomb: '砂金秘境',
  vinyl: '霓虹音浪',
  chef: '深夜食堂',
} as const
export type Theme = keyof typeof THEMES
export const themeLooks = (Object.keys(THEMES) as Theme[]).map((skin) => ({
  head: skin,
  body: skin,
  back: skin,
  scene: skin,
}))
export const themeName = (look: BeastLook) => themeLooks.find((t) => SLOTS.every((s) => t[s] === look[s]))?.head
export type CardId = { [S in Slot]: `${S}-${BeastLook[S]}` }[Slot]
export type Card = {
  [S in Slot]: {
    id: `${S}-${BeastLook[S]}`
    name: string
    slot: S
    skin: BeastLook[S]
    tier: Rarity
    weight: number
  }
}[Slot]

export const STARTER: BeastLook = { head: 'polar', body: 'polar', back: 'polar', scene: 'polar' }
// Split the initial 60:30:10 rarity budget evenly between cards in each tier.
const budget = { N: 0, R: 144, SR: 72, SSR: 24 }
export const CARDS: Card[] = SLOTS.flatMap((slot) => {
  const entries = CATALOG[slot]
  return entries.map(
    ([skin, name, tier]) =>
      ({
        id: slot + '-' + skin,
        name,
        slot,
        skin,
        tier,
        weight: budget[tier] / entries.filter((item) => item[2] === tier).length,
      }) as Card,
  )
})
export const FREE_CARDS = CARDS.filter((card) => card.tier === 'N').map((card) => card.id)
const rank = { N: 0, R: 1, SR: 2, SSR: 3 }
export const INVENTORY = [...CARDS].sort((a, b) => rank[b.tier] - rank[a.tier])
const byId = new Map<string, Card>(CARDS.map((c) => [c.id, c]))
export const cardById = (id: unknown) => (typeof id === 'string' ? byId.get(id) : undefined)
export const partName = (look: BeastLook, slot: Slot) => cardById(slot + '-' + look[slot])?.name ?? ''
export function wear(look: BeastLook, card: Card): BeastLook {
  return { ...look, [card.slot]: card.skin }
}

// Historical receipts covered the whole family. Never infer a bundle from a
// new receipt, even where its card id was already in the original catalogue.
const legacy: Partial<Record<CardId, CardId[]>> = {
  'head-sprout': ['head-frog', 'head-cat'],
  'head-solar': ['head-toast', 'head-duck'],
  'head-tide': ['head-cyborg', 'head-rhino'],
  'head-prism': ['head-cube', 'head-bat'],
  'head-eclipse': ['head-hound'],
  'head-bloom': ['head-bunny'],
  'head-nova': ['head-fox'],
  'back-sprout': ['back-kiln'],
  'back-solar': ['back-flare', 'back-steam'],
  'back-tide': ['back-rescue', 'back-oxygen'],
  'back-prism': ['back-rainbow', 'back-frost'],
  'back-eclipse': ['back-orbit', 'back-sunwing'],
  'back-bloom': ['back-soda'],
  'back-nova': ['back-crystal'],
}
export function ownedCards(draws: { card: CardId; single?: true }[] = []) {
  const owned = new Set(FREE_CARDS)
  for (const draw of draws) {
    owned.add(draw.card)
    if (!draw.single) for (const extra of legacy[draw.card] ?? []) owned.add(extra)
  }
  return [...owned]
}
export type StoredLook = Partial<BeastLook> & { variants?: Partial<Record<Slot, number>> }
export function restoreLook(stored?: StoredLook): BeastLook {
  let look = STARTER
  for (const slot of SLOTS) {
    const base = cardById(slot + '-' + stored?.[slot])
    if (!base) continue
    const variant = stored?.variants?.[slot] ?? 0
    look = wear(look, cardById(legacy[base.id]?.[variant - 1]) ?? base)
  }
  return look
}

// Select each nonempty category equally, then weight its remaining cards.
// Convert the two draws into exact integer tickets for one secure randomInt.
function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a
}

export function drawPool(owned: CardId[]) {
  const groups = SLOTS.map((slot) => {
    const remaining = CARDS.filter((card) => card.slot === slot && card.weight > 0 && !owned.includes(card.id))
    return { slot, remaining, weight: remaining.reduce((sum, card) => sum + card.weight, 0) }
  }).filter((group) => group.weight)
  const perGroup = groups.reduce((n, group) => (n / gcd(n, group.weight)) * group.weight, 1)
  const cards = groups.flatMap((group) =>
    group.remaining.map((card) => ({
      ...card,
      weight: card.weight * (perGroup / group.weight),
    })),
  )
  const total = perGroup * groups.length
  const odds = RARITIES.map((tier) => {
    const weight = cards.reduce((sum, card) => sum + (card.tier === tier ? card.weight : 0), 0)
    return { tier, pct: total ? Math.round((weight * 1000) / total) / 10 : 0 }
  })
  return { cards, total, odds, slots: groups.map((group) => group.slot) }
}

export function pickCard(pool: ReturnType<typeof drawPool>, ticket: number): Card {
  if (!Number.isInteger(ticket) || ticket < 0 || ticket >= pool.total) throw new RangeError('Invalid ticket')
  return pool.cards.find((card) => (ticket -= card.weight) < 0)!
}

// Rebuild the remaining pool after each pull, including when a category empties.
export function drawCards(owned: CardId[], count: DrawCount, random: (total: number) => number) {
  const next = [...owned]
  const cards: CardId[] = []
  for (let i = 0; i < count; i++) {
    const pool = drawPool(next)
    const id = pickCard(pool, random(pool.total)).id
    next.push(id)
    cards.push(id)
  }
  return cards
}

export type BeastState = {
  userId: string
  look: BeastLook
  active: boolean
  owned: CardId[]
  available: number
  influence: number
  revision: number
  drawn?: CardId
  batch?: CardId[]
}
