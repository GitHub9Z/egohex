export type WeeklyGrant = { influence: number; streak: number; amount: number }
export const WEEK_CAP = 5
export function weeklyGrant(influence: number, streak: number): WeeklyGrant {
  const base = 1 + [30, 150, 600].filter((min) => min <= influence).length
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
export const EVENT_SPARKS = 5
export const DAILY = { post: 6, comment: 6, flight: 2 } as const
export const DAILY_TOTAL = DAILY.post + DAILY.comment + DAILY.flight
export const INTRO = { profile: 1, automation: 6 } as const
export type DailyGrants = Partial<Record<keyof typeof DAILY, number>>
export type IntroGrants = Partial<Record<keyof typeof INTRO, number>>
export function totalGrants(grants: DailyGrants | IntroGrants) {
  return Object.values(grants).reduce((sum, amount) => sum + amount, 0)
}
export type StarProgress = {
  pending: TaskReward[]
  chests: number[]
  chestTotal: number
  week: string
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
  return roundSparks(
    progress.chestTotal -
      progress.pending.reduce((sum, r) => sum + r.amount, 0) +
      progress.industries +
      progress.milestones +
      progress.daily +
      totalGrants(progress.intro) +
      progress.runTotal +
      progress.weekly.total,
  )
}

export const CHESTS = [1, 1, 2] as const
export const TASK_NAME = {
  flight: '飞满 100 米',
  post: '发布公开博客',
  comment: '与两位作者交流',
  profile: '完善个人资料',
  automation: '创建 AI 自动化任务',
  week: '每周交流',
  career: '点亮新职业',
  stage: '职业里程碑',
  chest: '每日宝箱',
} as const
export type TaskKind = keyof typeof TASK_NAME
export type TaskReward = { key: string; kind: TaskKind; amount: number; title: string; date?: string }
export type SparkEntry = { title: string; at: string; amount: number; href?: string }
export function reward(kind: TaskKind, amount: number, period = '', target = ''): TaskReward {
  const title =
    kind === 'chest'
      ? '每日宝箱 · ' + target + ' 项'
      : kind === 'stage'
        ? '点亮 ' + target + ' 个职业'
        : TASK_NAME[kind]
  return {
    kind,
    amount,
    title,
    key: [kind, period, target].filter(Boolean).join('_'),
    ...(period ? { date: period } : {}),
  }
}
export const roundSparks = (value: number) => Math.round(value * 10000) / 10000
export function weekOf(date: string) {
  const d = new Date(date + 'T00:00:00Z')
  return new Date(+d - ((d.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10)
}
