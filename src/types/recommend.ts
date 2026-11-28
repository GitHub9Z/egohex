import type { Person } from './person'

/** 轻量推荐维度（非职场社交标签） */
export type RecommendFilter = 'pick' | 'near' | 'resonance'

export type RecommendItem = {
  person: Person
  filter: RecommendFilter
  /** 一行说明，偏场景而非职级 */
  reason: string
}