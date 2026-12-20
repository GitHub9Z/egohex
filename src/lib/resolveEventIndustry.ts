import { isLeafIndustry, POST_INDUSTRY_MAX } from '@/data/industryTaxonomy'

/** 事件只能从博客内容的有效叶子行业起步，忽略作者行业、父级和兜底分类。 */
export function eventIndustryCandidates(postIndustryIds: string[]): string[] {
  return [...new Set(postIndustryIds)].filter(id => id !== 'other' && isLeafIndustry(id)).slice(0, POST_INDUSTRY_MAX)
}
