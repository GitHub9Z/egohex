import type { DmAccess } from '@/types/messages'
import type { Person } from '@/types/person'
import type { ProfileExtras } from '@/types/profileExtras'

export type ProfileView = {
  person: Person
  extras: ProfileExtras
  isPublicAccount: boolean
  joinedAt: string
  stats: { followers: number; following: number; posts: number }
  viewer: {
    isSelf: boolean
    signedIn: boolean
    following: boolean
    friend: boolean
    blockedByMe: boolean
    dmAccess: DmAccess
  }
}

export type LedgerItem = {
  id: string
  kind: 'network_unlock' | 'public_account' | 'task_reward' | 'other'
  role: 'buyer' | 'inviter' | 'path' | 'target' | 'platform'
  amount: number
  createdAt: string
  counterpart: { id: string; name: string } | null
}
