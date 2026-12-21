import type { CardId } from '@/lib/starBeast'
import type { PetBreed, PetItemId, PublicPet, PetWallet } from '@/lib/pixelPet'
import type { UserBadge } from './userBadge'

export type AdminAction = { type: string; path: string; createdAt: string }
export type ActivePerson = { id: string; displayName: string; action: AdminAction }
export type PetMetrics = {
  accounts: number
  owners: number
  adoptions: number
  buyers: number
  adoptionSpend: number
  wardrobeSpend: number
  drawSpend: number
  rideSpend: number
  marketSpend: number
  breeds: { id: PetBreed; n: number }[]
  items: { id: PetItemId; n: number; spent: number }[]
  recent: { userId: string; displayName: string; breed: PetBreed; updatedAt: string; spent: number; pet: PublicPet }[]
}

export type AdminDay = {
  date: string
  registrations: number
  activeUsers: number
  posts: number
  dmMessages: number
}

export type AdminOverview = {
  generatedAt: string
  mongo: 'up' | 'down' | 'disabled'
  counts: {
    users: number
    userCards: number
    connections: number
    dmMessages: number
    searches: number
    publicAccounts: number
    syntheticRuntime: number
  }
  recentActive: ActivePerson[]
  activeLast24Hours: number
  recentUsers: {
    id: string
    phoneMasked: string
    displayName: string
    createdAt: string
  }[]
  recentSearches: {
    query: string
    userId: string | null
    matchedCount: number
    createdAt: string
  }[]
  daily: AdminDay[]
  today: {
    registrations: number
    activeUsers: number
    posts: number
    dmMessages: number
    events: number
    topPaths: { path: string; views: number }[]
  }
}

export type AdminUserSummary = {
  id: string
  phoneMasked: string
  displayName: string
  createdAt: string
  tags: string[]
  badges: UserBadge[]
  posts: number
  connections: number
  followers: number
  following: number
  lastActiveAt: string | null
  action: AdminAction | null
  petBreed: PetBreed | 'starling' | null
}

export type AdminUsersPage = { users: AdminUserSummary[]; page: number; total: number; limit: number; generatedAt: string }

export type AdminUserDetail = AdminUserSummary & {
  purchases: ({ createdAt: string; price: number } & ({ breed: PetBreed } | { id: PetItemId } | { card: CardId } | { label: string }))[]
  pet: PublicPet | null
  influence: number
  wallet: PetWallet
  card: {
    role: string
    bio: string
    region: string
    image: string
    isPublicAccount: boolean
    tagItems: { category: string; tag: string; level: number; verified: boolean }[]
  } | null
  dmMessages: number
  searches: number
  connectionsList: { id: string; name: string; role: string; since: string }[]
  followersList: { id: string; name: string; since: string }[]
  followingList: { id: string; name: string; since: string }[]
  postsList: {
    id: string
    type: string
    title: string
    excerpt: string
    createdAt: string
    likeCount: number
    commentCount: number
  }[]
  automations: {
    id: string
    prompt: string
    frequency: string
    enabled: boolean
    lastRunAt?: string
    lastError?: string
  }[]
  events: AdminEventRow[]
}

export type AdminEventRow = {
  id: string
  userId: string | null
  userName: string
  type: string
  path: string
  meta: Record<string, string | number | boolean>
  createdAt: string
}

export type LlmCallStatus = 'ok' | 'error' | 'empty' | 'skipped'

export type AdminLog = {
  id: string
  createdAt: string
  purpose: string
  model: string
  status: LlmCallStatus
  durationMs: number
  systemPrompt: string
  userPrompt: string
  responseText?: string
  httpStatus?: number
  error?: string
  meta?: Record<string, string | number | boolean | null>
}
