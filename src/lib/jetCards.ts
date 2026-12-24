import { rule } from '@/lib/miniBalance'
import type { Run } from './jetRun'

// Roguelike cards found in flight. Each pick lasts for the rest of the run.
// Tiers follow the treasure colours: 1 green, 2 blue, 3 purple, 4 gold, 5 red.
export const CARD_TIERS = ['绿', '蓝', '紫', '金', '红'] as const
export const CARD_COLORS = ['#44f594', '#4abaff', '#cf80ff', '#ffcf32', '#ff4759'] as const
export const CARDS = {
  mend: { tier: 1, name: '急救', hint: '立即恢复 30 生命', icon: 'heart' },
  plate: { tier: 1, name: '铁皮', hint: '伤害减免 +5%', icon: 'vest' },
  sturdy: { tier: 1, name: '强身', hint: '生命上限 +15，并恢复 15', icon: 'heart' },
  lure: { tier: 1, name: '磁石', hint: '金币吸力 +12', icon: 'magnet' },
  regen: { tier: 2, name: '再生', hint: '每秒恢复 1 生命', icon: 'regen' },
  guard: { tier: 2, name: '护盾', hint: '立即获得一层护盾', icon: 'shield' },
  steel: { tier: 2, name: '钢甲', hint: '伤害减免 +9%', icon: 'vest' },
  scout: { tier: 2, name: '鹰眼', hint: '宝物拾取范围 +15', icon: 'bubble' },
  ember: { tier: 3, name: '龙心', hint: '龙能 +50%，充能速度 +30%', icon: 'dragon' },
  bulwark: { tier: 3, name: '坚壁', hint: '生命上限 +30，并回满生命', icon: 'helm' },
  poise: { tier: 3, name: '余裕', hint: '受击后无敌时间 +0.5 秒', icon: 'up' },
  linger: { tier: 3, name: '持久', hint: '途中道具持续 +2 秒', icon: 'slow' },
  grit: { tier: 4, name: '不屈', hint: '受到致命伤害时保留 1 生命，一次', icon: 'revive' },
  scale: { tier: 4, name: '龙鳞', hint: '伤害减免 +15%', icon: 'vest' },
  bloom: { tier: 4, name: '复苏', hint: '每秒恢复 2 生命', icon: 'regen' },
  phoenix: { tier: 5, name: '涅槃', hint: '生命上限 +50，并回满生命', icon: 'revive' },
  aegis: { tier: 5, name: '神佑', hint: '失去护盾 20 秒后自动补充', icon: 'shield' },
} as const
export type CardId = keyof typeof CARDS
export const CARD_IDS = Object.keys(CARDS) as CardId[]
export const ARMOR_CAP = 75
export const cardColor = (id: CardId) => CARD_COLORS[CARDS[id].tier - 1]

function mix(x: number) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}
// Three different cards from the run's own stream. The course, coins and
// treasure rolls never consume it, so an offer cannot be rerolled by play.
export function drawOffer(s: Run): CardId[] {
  const offer: CardId[] = []
  const total = [1, 2, 3, 4, 5].reduce((n, t) => n + rule('cardWeight' + t), 0)
  for (let k = 0; k < 3; k++) {
    const roll = mix(s.cardSeed + Math.imul(s.cardDraws * 3 + k + 1, 0x9e3779b1))
    let target = total > 0 ? ((roll % 10007) / 10007) * total : 0
    let tier = 1
    for (let t = 1; t <= 5; t++) {
      tier = t
      if ((target -= rule('cardWeight' + t)) < 0) break
    }
    // An exhausted colour falls back to the next lower one, then any card left.
    let pool: CardId[] = []
    for (let t = tier; t >= 1 && !pool.length; t--)
      pool = CARD_IDS.filter((id) => CARDS[id].tier === t && !offer.includes(id))
    if (!pool.length) pool = CARD_IDS.filter((id) => !offer.includes(id))
    offer.push(pool[(roll >>> 14) % pool.length])
  }
  s.cardDraws++
  return offer
}
const heal = (s: Run, amount: number) => {
  s.hp = Math.min(s.maxHp, s.hp + amount)
}
export function pickCard(s: Run, index: number) {
  const id = s.offer?.[index]
  if (!id) return
  s.offer = null
  s.cards.push(id)
  s.chose = s.tick
  const perks = (s.perks ??= {})
  switch (id) {
    case 'mend':
      return heal(s, 30)
    case 'plate':
      s.armor = Math.min(ARMOR_CAP, s.armor + 5)
      return
    case 'sturdy':
      s.maxHp += 15
      return heal(s, 15)
    case 'lure':
      perks.magnet = (perks.magnet ?? 0) + 12
      return
    case 'regen':
      s.regen += 1
      return
    case 'guard':
      s.shield = true
      return
    case 'steel':
      s.armor = Math.min(ARMOR_CAP, s.armor + 9)
      return
    case 'scout':
      perks.loot = (perks.loot ?? 0) + 15
      return
    case 'ember':
      s.chargeBonus += 30
      if (s.mounted) s.energy = Math.min(rule('ultCharge'), s.energy + rule('ultCharge') / 2)
      return
    case 'bulwark':
      s.maxHp += 30
      s.hp = s.maxHp
      return
    case 'poise':
      s.iframeBonus += 30
      return
    case 'linger':
      perks.duration = (perks.duration ?? 0) + 120
      return
    case 'grit':
      s.grit++
      return
    case 'scale':
      s.armor = Math.min(ARMOR_CAP, s.armor + 15)
      return
    case 'bloom':
      s.regen += 2
      return
    case 'phoenix':
      s.maxHp += 50
      s.hp = s.maxHp
      return
    case 'aegis':
      s.aegis = 20 * 60
      s.aegisAt = s.tick
  }
}
