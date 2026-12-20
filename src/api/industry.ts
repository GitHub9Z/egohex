import { api } from '@/api/http'
import type { MyStarItem } from '@/types/events'

export type MyStars = { items: MyStarItem[]; topicInfluence: number; dividend: number; available: number; spent: number }

export const fetchMyStars = () =>
  api<MyStars>('/api/industry/stars')
    .then((d) => ({ items: d.items ?? [], topicInfluence: d.topicInfluence ?? 0, dividend: d.dividend ?? 0, available: d.available ?? 0, spent: d.spent ?? 0 }))
