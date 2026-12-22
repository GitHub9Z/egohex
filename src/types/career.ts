export type CareerActivity = {
  reads: number
  likes: number
  comments: number
  shares: number
  invites: number
  /** 阅读/点赞/评论/分享/邀请按权重累计的参与度 */
  engagement: number
  posts: number
  similarPosts: number
  mediumPosts: number
  /** 本行业实质原创内容数 */
  qualityPosts: number
  /** 点赞过本人内容的同行人数 */
  peerLikes: number
  /** 同行评论数，同一人同一篇只算一次 */
  peerComments: number
  /** 同行背书数 */
  endorsements: number
}

/** 博客收益按行为拆分（分值为账本累计分，不是次数） */
export type InfluencePostActions = {
  publish: number
  read: number
  like: number
  share: number
  comment: number
}

/** 行业影响力的构成，三项相加就是影响力，只增不减 */
export type InfluenceBreakdown = {
  /** 博客收益合计：发布 + 他人阅读/点赞/分享/评论 */
  posts: number
  /** 博客收益明细 */
  postActions: InfluencePostActions
  /** Star 分红：名下话题影响力的 20% */
  stars: number
  /** 任务积分 */
  tasks: number
  codes?: number
}

export type CareerView = {
  displayName: string
  image: string
  role: string
  industryId: string
  industryPath: string[]
  /** 行业本身的任务可替代比例 */
  replacementPct: number
  /** 内部续航分 */
  score: number
  /** 行业影响力 = 博客收益 + Star 分红 + 任务积分，没有上限 */
  authority: number
  influence: InfluenceBreakdown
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
  /** 累计任务积分，不过期 */
  points: number
  tasks: IndustryTask[]
  career?: CareerView | null
}
