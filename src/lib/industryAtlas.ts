import { INDUSTRIES, industryPath, isLeafIndustry } from '@/data/industryTaxonomy'

export const atlasIndustries = INDUSTRIES.filter(node => isLeafIndustry(node.id)).map((node, order) => ({
  industryId: node.id, name: node.name, keywords: node.keywords, path: industryPath(node.id), order,
}))

export const atlasSets = [
  { zh: '开发小队', en: 'Product team', ids: ['web-frontend', 'design', 'web-backend'] },
  { zh: 'AI 工具箱', en: 'AI toolkit', ids: ['ai-agent', 'ai-coding', 'ai-rag'] },
  { zh: '创业搭档', en: 'Startup team', ids: ['fullstack', 'vc-pe', 'legal'] },
  { zh: '城市漫游', en: 'City explorers', ids: ['food', 'hotel', 'tourism'] },
  { zh: '电影片场', en: 'Film crew', ids: ['film-tv', 'arts', 'advertising'] },
  { zh: '智慧医疗', en: 'Smart health', ids: ['hospital', 'medical-device', 'ai-medical'] },
  { zh: '品牌出海', en: 'Global brands', ids: ['ecommerce', 'crossborder', 'cpg'] },
  { zh: '智能出行', en: 'Smart mobility', ids: ['ev', 'autonomous', 'semiconductor'] },
  { zh: '绿色能源', en: 'Clean energy', ids: ['renewables', 'eco-environment', 'power'] },
]

/** 只推荐已开始、最接近集齐的一组。相同进度用固定顺序，避免刷新后目标跳动。 */
export function atlasGoal(unlocked: string[], fresh: string[]) {
  const have = new Set(unlocked)
  const sets = atlasSets.map(set => ({ ...set, missing: set.ids.filter(id => !have.has(id)) }))
  const finished = sets.find(set => !set.missing.length && set.ids.some(id => fresh.includes(id)))
  return finished ?? sets.filter(set => set.missing.length && set.missing.length < set.ids.length)
    .sort((a, b) => a.missing.length - b.missing.length)[0]
}

export function featuredPins(unlocked: string[], preferred: string[] | null) {
  const ids = preferred ?? ['ai-agent', 'pet', 'vc-pe', ...unlocked]
  return [...new Set(ids)].filter(id => unlocked.includes(id)).slice(0, 3)
}
