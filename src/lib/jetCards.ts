import { rule } from '@/lib/miniBalance'
import type { Run } from './jetRun'

// Roguelike cards found in flight. Each pick lasts for the rest of the run.
// Tiers follow the treasure colours: 1 green, 2 blue, 3 purple, 4 gold, 5 red.
export const CARD_TIERS = ['绿', '蓝', '紫', '金', '红'] as const
export const CARD_COLORS = ['#44f594', '#4abaff', '#cf80ff', '#ffcf32', '#ff4759'] as const
export type CardRole = 'defense' | 'utility' | 'offense'
export type CardDef = {
  tier: 1 | 2 | 3 | 4 | 5
  name: string
  hint: string
  icon: string
  role: CardRole
  maxLevel: number
  maxCopies: number
}
const limits = {
  1: { maxLevel: 3, maxCopies: 3 },
  2: { maxLevel: 3, maxCopies: 3 },
  3: { maxLevel: 4, maxCopies: 2 },
  4: { maxLevel: 4, maxCopies: 2 },
  5: { maxLevel: 5, maxCopies: 1 },
} as const
const card = (tier: CardDef['tier'], name: string, hint: string, icon: string, role: CardRole, maxCopies = limits[tier].maxCopies): CardDef => ({
  tier,
  name,
  hint,
  icon,
  role,
  maxLevel: limits[tier].maxLevel,
  maxCopies,
})
export const CARDS = {
  mend: card(1, '急救', '立即恢复生命', 'heart', 'defense'),
  plate: card(1, '铁皮', '伤害减免', 'vest', 'defense'),
  sturdy: card(1, '强身', '生命上限与恢复', 'heart', 'defense'),
  lure: card(1, '磁石', '金币吸力', 'magnet', 'utility'),
  gale: card(1, '疾风', '里程收益', 'up', 'utility'),
  greed: card(1, '聚财', '金币收益', 'coin', 'utility'),
  regen: card(2, '再生', '受击停止后缓慢恢复', 'regen', 'defense'),
  guard: card(2, '护盾', '获得护盾与减伤', 'shield', 'defense'),
  steel: card(2, '钢甲', '伤害减免', 'vest', 'defense'),
  scout: card(2, '鹰眼', '宝物拾取范围', 'bubble', 'utility'),
  swift: card(2, '迅捷', '骑乘保护时间', 'rush', 'utility'),
  focus: card(2, '专注', '道具拾取范围', 'rune', 'utility'),
  ember: card(3, '龙心', '大招充能', 'dragon', 'offense'),
  bulwark: card(3, '坚壁', '生命上限并回满', 'helm', 'defense'),
  poise: card(3, '余裕', '受击后无敌时间', 'up', 'defense'),
  linger: card(3, '持久', '途中道具持续时间', 'slow', 'utility'),
  pierce: card(3, '破障', '充能与冲刺距离', 'stream', 'offense'),
  harvest: card(3, '丰收', '寻宝范围与金币吸力', 'vault', 'utility'),
  grit: card(4, '不屈', '致命伤害保留 1 生命一次', 'revive', 'defense', 1),
  scale: card(4, '龙鳞', '伤害减免', 'vest', 'defense'),
  bloom: card(4, '复苏', '受击停止后恢复', 'regen', 'defense'),
  bastion: card(4, '堡垒', '减伤与缓慢恢复', 'shield', 'defense'),
  phoenix: card(5, '涅槃', '生命上限并回满', 'revive', 'defense', 1),
  aegis: card(5, '神佑', '护盾自动补充', 'shield', 'defense', 1),
  overdrive: card(5, '超频', '充能与冲刺距离', 'dragon', 'offense', 1),
} as const satisfies Record<string, CardDef>
export type CardId = keyof typeof CARDS
export const CARD_IDS = Object.keys(CARDS) as CardId[]
export const ARMOR_CAP = 50
export const cardColor = (id: CardId) => CARD_COLORS[CARDS[id].tier - 1]
const sec = (ticks: number) => (ticks / 60).toFixed(1).replace(/\.0$/, '')
const one = (n: number) => n.toFixed(1).replace(/\.0$/, '')

export function cardHint(id: CardId, level = 1): string {
  const l = Math.max(1, Math.min(CARDS[id].maxLevel, Math.round(level)))
  switch (id) {
    case 'mend':
      return `立即恢复 ${10 + 5 * l} 生命`
    case 'plate':
      return `伤害减免 +${2 + 2 * l}%`
    case 'sturdy':
      return `生命上限 +${5 + 5 * l}，并恢复 ${5 + 5 * l}`
    case 'lure':
      return `金币吸力 +${6 + 6 * l}`
    case 'gale':
      return `里程收益 +${4 + 2 * l}%`
    case 'greed':
      return `金币收益 +${6 + 2 * l}%`
    case 'regen':
      return `受击停止 4 秒后，每秒恢复 ${one(0.2 + 0.1 * l)} 生命`
    case 'guard':
      return `立即获得一层护盾，减伤 +${l}%`
    case 'steel':
      return `伤害减免 +${3 + 3 * l}%`
    case 'scout':
      return `宝物拾取范围 +${8 + 7 * l}`
    case 'swift':
      return `骑乘保护 +${sec(20 + 10 * l)} 秒`
    case 'focus':
      return `道具拾取范围 +${4 + 3 * l}`
    case 'ember':
      return `龙能充能 +${15 + 15 * l}%，立即获得 ${Math.round(rule('ultCharge') * 0.1 * l)} 能量`
    case 'bulwark':
      return `生命上限 +${10 + 10 * l}，并回满生命`
    case 'poise':
      return `受击后无敌 +${sec(Math.min(24, 6 + 6 * l))} 秒（上限 0.4 秒）`
    case 'linger':
      return `途中道具持续 +${l} 秒`
    case 'pierce':
      return `龙能充能 +${8 + 4 * l}%，冲刺距离 +${2 * l} 米`
    case 'harvest':
      return `寻宝范围 +${6 + 4 * l}，金币吸力 +${4 + 2 * l}`
    case 'grit':
      return `致命伤害保留 1 生命一次，减伤 +${2 * l}%`
    case 'scale':
      return `伤害减免 +${5 + 5 * l}%`
    case 'bloom':
      return `受击停止 4 秒后，每秒恢复 ${one(0.2 + 0.2 * l)} 生命`
    case 'bastion':
      return `伤害减免 +${2 + 2 * l}%，再生 +${one(0.1 * l)}/秒`
    case 'phoenix':
      return `生命上限 +${10 + 10 * l}，并回满生命`
    case 'aegis':
      return `失去护盾后 ${50 - 5 * l} 秒自动补充`
    case 'overdrive':
      return `龙能充能 +${10 + 5 * l}%，冲刺距离 +${2 * l} 米`
  }
}

function mix(x: number) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}
function copies(s: Run, id: CardId) {
  return s.cardLevels?.[id]?.length ?? 0
}
// Three different cards from the run's own stream. Each card type has a copy
// limit; every copy rolls its own level from 1..maxLevel. A three-card offer
// always contains at least one non-defence card when one is still available.
export function drawOffer(s: Run): CardId[] {
  s.cardLevels ??= {}
  const available = CARD_IDS.filter((id) => copies(s, id) < CARDS[id].maxCopies)
  if (!available.length) {
    s.offerLevels = null
    return []
  }
  const total = [1, 2, 3, 4, 5].reduce((n, t) => n + rule('cardWeight' + t), 0)
  const offer: CardId[] = []
  const levels: number[] = []
  const pick = (k: number, pool = available) => {
    const roll = mix(s.cardSeed + Math.imul(s.cardDraws * 3 + k + 1, 0x9e3779b1))
    let target = total > 0 ? ((roll % 10007) / 10007) * total : 0
    let tier = 1
    for (let t = 1; t <= 5; t++) {
      tier = t
      if ((target -= rule('cardWeight' + t)) < 0) break
    }
    let choices: CardId[] = []
    for (let t = tier; t >= 1 && !choices.length; t--)
      choices = pool.filter((id) => CARDS[id].tier === t && !offer.includes(id))
    if (!choices.length) choices = pool.filter((id) => !offer.includes(id))
    if (!choices.length) return
    const id = choices[(roll >>> 14) % choices.length]
    offer.push(id)
    levels.push(1 + ((roll >>> 8) % CARDS[id].maxLevel))
  }
  for (let k = 0; k < 3 && offer.length < available.length; k++) pick(k)
  if (offer.length === 3 && offer.every((id) => CARDS[id].role === 'defense')) {
    const nonDefense = available.filter((id) => CARDS[id].role !== 'defense' && !offer.includes(id))
    if (nonDefense.length) {
      const roll = mix(s.cardSeed + Math.imul(s.cardDraws * 3 + 4, 0x9e3779b1))
      const id = nonDefense[(roll >>> 14) % nonDefense.length]
      offer[2] = id
      levels[2] = 1 + ((roll >>> 8) % CARDS[id].maxLevel)
    }
  }
  s.cardDraws++
  s.offerLevels = levels
  return offer
}
const heal = (s: Run, amount: number) => {
  s.hp = Math.min(s.maxHp, s.hp + amount)
}
function applyCard(s: Run, id: CardId, level: number) {
  const l = Math.max(1, Math.min(CARDS[id].maxLevel, Math.round(level)))
  const perks = (s.perks ??= {})
  const armor = (amount: number) => {
    s.armor = Math.min(rule('armorCap'), s.armor + amount)
  }
  const regen = (amount: number) => {
    s.regen = Math.min(1.2, s.regen + amount)
  }
  switch (id) {
    case 'mend':
      return heal(s, 10 + 5 * l)
    case 'plate':
      return armor(2 + 2 * l)
    case 'sturdy': {
      const gain = 5 + 5 * l
      s.maxHp += gain
      return heal(s, gain)
    }
    case 'lure':
      perks.magnet = (perks.magnet ?? 0) + 6 + 6 * l
      return
    case 'gale':
      perks.miles = (perks.miles ?? 0) + 4 + 2 * l
      return
    case 'greed':
      perks.coin = (perks.coin ?? 0) + 6 + 2 * l
      return
    case 'regen':
      return regen(0.2 + 0.1 * l)
    case 'guard':
      s.shield = true
      return armor(l)
    case 'steel':
      return armor(3 + 3 * l)
    case 'scout':
      perks.loot = (perks.loot ?? 0) + 8 + 7 * l
      return
    case 'swift':
      perks.guard = (perks.guard ?? 0) + 20 + 10 * l
      return
    case 'focus':
      perks.pickup = (perks.pickup ?? 0) + 4 + 3 * l
      return
    case 'ember':
      s.chargeBonus = Math.min(150, s.chargeBonus + 15 + 15 * l)
      if (s.mounted) s.energy = Math.min(rule('ultCharge'), s.energy + rule('ultCharge') * 0.1 * l)
      return
    case 'bulwark':
      s.maxHp += 10 + 10 * l
      s.hp = s.maxHp
      return
    case 'poise':
      s.iframeBonus = Math.min(24, s.iframeBonus + 6 + 6 * l)
      return
    case 'linger':
      perks.duration = (perks.duration ?? 0) + 60 * l
      return
    case 'pierce':
      s.chargeBonus = Math.min(150, s.chargeBonus + 8 + 4 * l)
      perks.skill = (perks.skill ?? 0) + 4 * l
      return
    case 'harvest':
      perks.loot = (perks.loot ?? 0) + 6 + 4 * l
      perks.magnet = (perks.magnet ?? 0) + 4 + 2 * l
      return
    case 'grit':
      s.grit = 1
      return armor(2 * l)
    case 'scale':
      return armor(5 + 5 * l)
    case 'bloom':
      return regen(0.2 + 0.2 * l)
    case 'bastion':
      armor(2 + 2 * l)
      return regen(0.1 * l)
    case 'phoenix':
      s.maxHp += 10 + 10 * l
      s.hp = s.maxHp
      return
    case 'aegis':
      s.aegis = (50 - 5 * l) * 60
      s.aegisAt = s.tick
      return
    case 'overdrive':
      s.chargeBonus = Math.min(150, s.chargeBonus + 10 + 5 * l)
      perks.skill = (perks.skill ?? 0) + 4 * l
      return
  }
}
export function pickCard(s: Run, index: number) {
  const id = s.offer?.[index]
  if (!id) return
  const level = s.offerLevels?.[index] ?? 1
  s.offer = null
  s.offerLevels = null
  s.cards.push(id)
  ;(s.cardLevels ??= {})[id] = [...(s.cardLevels[id] ?? []), level]
  s.chose = s.tick
  applyCard(s, id, level)
}
