import { api } from '@/api/http'
import type { IndustryEvent } from '@/types/events'

export type MyWitnessItem = {
  event: IndustryEvent
  role: 'first' | 'co'
  quote: string
  linkedAt: string
  witnessInfluence: number
}

export const fetchMyWitnesses = () =>
  api<{ items: MyWitnessItem[] }>('/api/industry/witnesses').then((d) => d.items ?? [])

export const fetchFollowingIndustries = () =>
  api<{ industryIds: string[] }>('/api/industries/following').then((d) => d.industryIds ?? [])

export const setIndustryFollow = (industryId: string, follow: boolean) =>
  api<{ followed: boolean }>(`/api/industries/${encodeURIComponent(industryId)}/follow`, {
    method: follow ? 'POST' : 'DELETE',
  })
