import { api } from '@/api/http'
import type { IndustryEvent } from '@/types/events'

export type MyWitnessItem = {
  event: IndustryEvent
  role: 'first' | 'co'
  quote: string
  postId: string
  linkedAt: string
  witnessInfluence: number
}

export const fetchMyWitnesses = () =>
  api<{ items: MyWitnessItem[]; totalInfluence: number }>('/api/industry/witnesses')
    .then((d) => ({ items: d.items ?? [], totalInfluence: d.totalInfluence ?? 0 }))
