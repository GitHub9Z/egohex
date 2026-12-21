import type { StarProgress } from '@/lib/starRewards'
import { api } from '@/api/http'
import type { MyStarItem } from '@/types/events'

export type MyStars = { progress?: StarProgress; items: MyStarItem[]; topicInfluence: number; dividend: number; available: number; spent: number; market?: { sold: number; bought: number; recent?: { setId: string; delta: number; createdAt: string }[] } }

export const fetchMyStars = () =>
  api<MyStars>('/api/industry/stars')
    .then((d) => ({ market: d.market, progress: d.progress, items: d.items ?? [], topicInfluence: d.topicInfluence ?? 0, dividend: d.dividend ?? 0, available: d.available ?? 0, spent: d.spent ?? 0 }))
