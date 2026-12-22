export type WeeklyGrant = { amount: number }
export const WEEKLY_REWARD = 1
export const INTEREST_CAP = 2
export const DAY_MS = 86400000
export type Interest = { amount: number; perDay: number; influence: number; version: number }
export function dailyInterestUnits(influence: number) {
  return 10000 + Math.min(100, Math.max(0, Math.floor(influence))) * 100
}

export type AchievementStats = { best: number; posts: number; comments: number; invites: number }
export const ACHIEVEMENTS = [
  { id: 'invite1', metric: 'invites', goal: 1, title: '第一张请柬', label: '成功邀请 1 位好友', amount: 2 },
  { id: 'invite3', metric: 'invites', goal: 3, title: '牵线人', label: '成功邀请 3 位好友', amount: 4 },
  {
    id: 'invite10',
    metric: 'invites',
    goal: 10,
    title: '朋友圈发起人',
    label: '成功邀请 10 位好友',
    amount: 8,
  },
  { id: 'fly300', metric: 'best', goal: 300, title: '初露锋芒', label: '单局飞满 300 米', amount: 1 },
  { id: 'fly1000', metric: 'best', goal: 1000, title: '千米飞手', label: '单局飞满 1,000 米', amount: 2 },
  { id: 'fly2000', metric: 'best', goal: 2000, title: '穿云而过', label: '单局飞满 2,000 米', amount: 4 },
  { id: 'post3', metric: 'posts', goal: 3, title: '提笔成习', label: '累计 3 天完成发文任务', amount: 2 },
  { id: 'post10', metric: 'posts', goal: 10, title: '专栏作者', label: '累计 10 天完成发文任务', amount: 5 },
  { id: 'comment3', metric: 'comments', goal: 3, title: '好奇心', label: '累计 3 天完成评论任务', amount: 2 },
  {
    id: 'comment10',
    metric: 'comments',
    goal: 10,
    title: '常来常往',
    label: '累计 10 天完成评论任务',
    amount: 5,
  },
] as const

export function achievementTask(a: (typeof ACHIEVEMENTS)[number]): TaskReward {
  return { ...reward('achievement', a.amount, '', a.id), title: a.title }
}

// Changes to a live reward schedule should be versioned. Earned grants are permanent.
export const STAR_STAGES = [
  { count: 3, reward: 3 },
  { count: 10, reward: 6 },
  { count: 25, reward: 10 },
  { count: 50, reward: 18 },
  { count: 100, reward: 30 },
  { count: 133, reward: 50 },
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
  interest?: Interest
  codeTotal?: number
  interestTotal?: number
  achievements?: AchievementStats
  achievementTotal?: number
  mapIncome?: SparkEntry[]
  treasureTotal?: number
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
      (progress.treasureTotal ?? 0) +
      (progress.mapIncome?.reduce((n, r) => n + r.amount, 0) ?? 0) +
      progress.weekly.total +
      (progress.interestTotal ?? 0) +
      (progress.codeTotal ?? 0) +
      (progress.achievementTotal ?? 0),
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
  achievement: '成就',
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
