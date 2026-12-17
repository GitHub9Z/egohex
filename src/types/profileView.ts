import type { DmAccess } from '@/types/messages'
import type { Person } from '@/types/person'
import type { ProfileExtras } from '@/types/profileExtras'
import type { CareerView } from '@/types/career'

export type ProfileView = {
  person: Person
  extras: ProfileExtras
  isPublicAccount: boolean
  joinedAt: string
  stats: { followers: number; following: number; posts: number }
  /** 当前访客是否可看关注/粉丝数与列表；本人始终 true */
  followStatsVisible: boolean
  /** 公开的职业续航信息（仅本人可见） */
  career: CareerView | null
  /** 中性的公开行业标签 */
  industryName: string | null
  /** 行业标签对应的信息流行业 id，点击跳本行业博客列表 */
  industryId: string | null
  viewer: {
    isSelf: boolean
    signedIn: boolean
    following: boolean
    friend: boolean
    /** 我已向对方发出、仍在处理中的好友申请（含逐级引荐中） */
    friendRequested: boolean
    blockedByMe: boolean
    dmAccess: DmAccess
  }
}
