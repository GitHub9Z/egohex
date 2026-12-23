export const APPRENTICES = 5
export const MENTOR_DAYS = 30
export const invitePattern = /^\d{8}$/
export const pilotPattern = /^[A-F0-9]{10}$/
export type PilotCard = { pilot: string; name: string; avatarUrl?: string }
export type Connection = PilotCard & { link: string; unlockAt: number }
export type MentorOffer = PilotCard & ({ code: string } | { invitation: string })
export type MentorBoard = {
  master?: Connection
  pupils: (Connection & { slot: number; earned: number })[]
  ancestors: PilotCard[]
  inbox: MentorOffer[]
  pending: number
  total: number
  code?: string
  expiresAt?: number
  offer?: MentorOffer
}
export type MentorAction =
  | { action: 'view' | 'code' }
  | { action: 'preview'; code: string }
  | { action: 'join'; code: string; pilot: string }
  | { action: 'invite'; pilot: string }
  | { action: 'accept' | 'decline'; invitation: string }
  | { action: 'leave'; link: string }
  | { action: 'claim'; version: number }
