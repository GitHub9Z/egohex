import type { StarProgress, SparkEntry } from '@/lib/starRewards'
import { api } from '@/api/http'
import type { MyStarItem } from '@/types/events'

export type MyStars = {
  entries: SparkEntry[]
  progress?: StarProgress
  items: MyStarItem[]
  topicInfluence: number
  dividend: number
  available: number
  spent: number
  market?: { sold: number; bought: number; recent?: { setId: string; delta: number; createdAt: string }[] }
}

export const fetchMyStars = () => api<MyStars>('/api/industry/stars')
