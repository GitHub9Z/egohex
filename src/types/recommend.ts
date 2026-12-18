import type { Person } from './person'

/** 轻量推荐维度：精选 / 同频 */
export type RecommendFilter = 'pick' | 'resonance'

export type RecommendItem = {
  person: Person
  filter: RecommendFilter
  /** 一行说明，偏场景而非职级 */
  reason: string
}