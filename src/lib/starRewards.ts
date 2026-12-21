import { PET_STAGES } from './pixelPet'

export type WeeklyGrant = { influence: number; streak: number; amount: number }
export const WEEK_CAP = 5
export function weeklyGrant(influence: number, streak: number): WeeklyGrant {
  const base = PET_STAGES.filter((stage) => stage.min <= influence).length
  const amount = Math.min(WEEK_CAP, Math.ceil(base * 1.25 ** Math.min(streak - 1, 8)))
  return { influence, streak, amount }
}

// Changes to a live reward schedule should be versioned. Earned grants are permanent.
export const STAR_STAGES = [
  { count: 3, reward: 1 },
  { count: 10, reward: 2 },
  { count: 25, reward: 3 },
  { count: 50, reward: 5 },
  { count: 100, reward: 8 },
  { count: 133, reward: 13 },
]
export const DAILY_POST = 80
export const DAILY_COMMENT = 20
export const DAILY = { post: 6, comment: 4, flight: 4 } as const
export const DAILY_TOTAL = DAILY.post + DAILY.comment + DAILY.flight
export const INTRO = { profile: 1, automation: 6 } as const
export type DailyGrants = Partial<Record<keyof typeof DAILY, number>>
export type IntroGrants = Partial<Record<keyof typeof INTRO, number>>
export function totalGrants(grants: DailyGrants | IntroGrants) {
  return Object.values(grants).reduce((sum, amount) => sum + amount, 0)
}
export type StarProgress = {
  industries: number
  milestones: number
  daily: number
  grants: DailyGrants
  intro: IntroGrants
  weekly: WeeklyGrant & { earned: boolean; total: number }
  runTotal: number
  runToday: number | null
  today: 'post' | 'comment' | null
  comments: number
  date: string
}

export function bonusStars(progress: StarProgress) {
  return (
    progress.industries +
    progress.milestones +
    progress.daily +
    totalGrants(progress.intro) +
    progress.runTotal +
    progress.weekly.total
  )
}
