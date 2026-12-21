import type { CardId } from './starBeast'

// Only trusted leaf IDs from the first-connection ledger unlock these parts.
// A condition applies at mint time. Trade, ownership and wearing are unchanged.
export const CAREER_DROPS = [
  { part: 'head-cyborg', group: '全栈小队', ids: ['web-frontend', 'web-backend'] },
  { part: 'back-rescue', group: '急救先锋', ids: ['hospital', 'medical-device'] },
  { part: 'body-vinyl', group: '午夜舞台', ids: ['film-tv', 'arts'] },
  { part: 'head-chef', group: '深夜食堂', ids: ['food', 'retail'] },
  { part: 'body-tide', group: '钢铁工坊', ids: ['machinery', 'embodied'] },
  { part: 'back-rainbow', group: '灵感工厂', ids: ['design', 'advertising'] },
  { part: 'head-fox', group: '魔法课堂', ids: ['k12', 'edtech'] },
  { part: 'back-orbit', group: '星际算力', ids: ['ai-agent', 'ai-infra', 'algorithm'] },
  { part: 'body-rally', group: '未来车队', ids: ['ev', 'autonomous', 'semiconductor'] },
  { part: 'back-sunwing', group: '逐日计划', ids: ['renewables', 'power', 'eco-environment'] },
  { part: 'head-lion', group: '醒狮出海', ids: ['ecommerce', 'crossborder', 'cpg'] },
  { part: 'body-abyss', group: '深海探索', ids: ['shipping', 'fishery', 'rnd'] },
  { part: 'head-samurai', group: '雷霆守望', ids: ['cybersecurity', 'devops', 'qa-testing'] },
  { part: 'back-clock', group: '精密制造', ids: ['instruments', 'electrical', 'machinery'] },
  { part: 'body-moth', group: '高定工坊', ids: ['textile', 'apparel', 'beauty'] },
  { part: 'head-opera', group: '国风舞台', ids: ['arts', 'exhibition', 'culture-goods'] },
  { part: 'back-pirate', group: '环海航线', ids: ['shipping', 'freight-forwarding', 'warehousing'] },
  { part: 'head-pixel', group: '街机玩家', ids: ['gaming', 'mobile-dev'] },
  { part: 'body-cactus', group: '荒野之旅', ids: ['tourism', 'hotel'] },
  { part: 'back-magma', group: '地下探险', ids: ['metal-mining', 'nonmetal-mining'] },
  { part: 'back-reed', group: '竹林深处', ids: ['forestry', 'paper-printing'] },
  { part: 'body-comet', group: '星际快递', ids: ['express', 'aviation'] },
  { part: 'head-cocoa', group: '甜品研究', ids: ['food-mfg', 'food'] },
  { part: 'back-radish', group: '欢乐农场', ids: ['farming', 'agri-service'] },
] as const satisfies readonly { part: Exclude<CardId, `scene-${string}`>; group: string; ids: readonly string[] }[]
export function careerPool(lit: readonly string[]) {
  const have = new Set(lit)
  const locked = new Set<string>()
  for (const rule of CAREER_DROPS) if (!rule.ids.every((id) => have.has(id))) locked.add(rule.part)
  return locked
}
