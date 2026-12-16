export type CareerActivity = {
  reads: number
  likes: number
  posts: number
  similarPosts: number
  mediumPosts: number
  /** 近 90 天本行业实质原创内容数 */
  qualityPosts: number
  /** 同行对本人内容的点赞数 */
  peerLikes: number
  /** 同行对本人内容的评论数 */
  peerComments: number
  /** 同行背书数 */
  endorsements: number
  /** 行业见证带来的持续影响力加分 */
  witnessInfluence: number
}

export type CareerView = {
  displayName: string
  image: string
  role: string
  industryId: string
  industryPath: string[]
  /** 行业本身的任务可替代比例 */
  replacementPct: number
  /** 内部续航分，不展示 EHC 缩写 */
  score: number
  /** 行业影响力，0-100 */
  authority: number
  /** 预计还能工作的月份中位数与区间 */
  months: number
  monthsMin: number
  monthsMax: number
  rank: number
  percentile: number
  sampleSize: number
  confidence: number
  activity: CareerActivity
  updatedAt: string
}


export type IndustryOverviewUser = {
  id: string
  name: string
  image: string
  role: string
  bio: string
  score: number
  authority: number
  rank: number
  isViewer?: boolean
}

export type IndustryOverview = {
  industryId: string
  industryName: string
  industryPath: string[]
  replacementPct: number
  /** 当前行业寿命 = 基准值 + 事件累计影响 */
  months: number
  /** 未计入事件影响的基准寿命 */
  baselineMonths: number
  userCount: number
  topUsers: IndustryOverviewUser[]
  viewerRank: number | null
  viewerScore: number | null
  viewerAuthority: number | null
  /** 当前用户自己的续航月数；未完成体检时为 null */
  viewerMonths: number | null
}

export type IndustryTaskId = 'checkin' | 'read' | 'like' | 'comment' | 'share' | 'invite' | 'post'
export type IndustryTask = {
  id: IndustryTaskId
  title: string
  description: string
  reward: number
  target: number
  progress: number
  completed: boolean
  claimed: boolean
}
export type IndustryTasksResponse = {
  dateKey: string
  streak: number
  bonus: number
  tasks: IndustryTask[]
  career?: CareerView | null
}
