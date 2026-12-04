export type TagCategory = 'hobby' | 'career' | 'skill'

export type UserTagGroups = Record<TagCategory, string[]>

/** 名片标签仅从预设集合中勾选 */
export const PRESET_TAGS: Record<TagCategory, readonly string[]> = {
  hobby: [
    '徒步',
    '摄影',
    '咖啡',
    '阅读',
    '跑步',
    '冥想',
    '音乐节',
    '桌游',
    '烹饪',
    '旅行',
    '播客',
    '攀岩',
    '骑行',
    '电影',
    '绘画',
    '纪录片',
  ],
  career: [
    '产品经理',
    '设计师',
    '工程师',
    '创始人',
    '联创',
    '投资人',
    '研究员',
    '运营',
    '市场',
    '战略',
    '顾问',
    '自由职业',
    '学生',
    '分析师',
    '法务',
    '财务',
    'HR',
    '销售',
  ],
  skill: [
    'TypeScript',
    'Python',
    'Rust',
    'UI/UX',
    '用户研究',
    '品牌策略',
    '融资',
    '增长',
    'AI/大模型',
    '数据科学',
    '全栈',
    '移动端',
    'WebGL',
    '开源',
    '出海',
    '供应链',
    '公关',
    '设计系统',
    'SaaS',
    '分布式',
  ],
}

export const TAG_CATEGORY_LABELS: Record<TagCategory, string> = {
  hobby: '爱好',
  career: '职业',
  skill: '技能',
}

export const TAG_PICK_LIMIT: Record<TagCategory, number> = {
  hobby: 4,
  career: 3,
  skill: 5,
}

export const TAG_CATEGORIES: TagCategory[] = ['career', 'skill', 'hobby']

/** 新手引导：一屏可选的常见标签（跨职业/技能/爱好） */
export const ONBOARDING_QUICK_TAGS = [
  '产品经理',
  '工程师',
  '设计师',
  '创始人',
  '运营',
  'AI/大模型',
  'TypeScript',
  '用户研究',
  '增长',
  '融资',
  '咖啡',
  '摄影',
  '阅读',
  '徒步',
  '开源',
  '骑行',
] as const

export function categoryForPresetTag(tag: string): TagCategory | null {
  for (const cat of TAG_CATEGORIES) {
    if (PRESET_TAGS[cat].includes(tag)) return cat
  }
  return null
}

const presetSet = new Map<TagCategory, Set<string>>()
for (const cat of TAG_CATEGORIES) {
  presetSet.set(cat, new Set(PRESET_TAGS[cat]))
}

export function isPresetTag(category: TagCategory, tag: string): boolean {
  return presetSet.get(category)?.has(tag) ?? false
}

export function sanitizeTagGroups(groups: Partial<UserTagGroups>): UserTagGroups {
  const out: UserTagGroups = { hobby: [], career: [], skill: [] }
  for (const cat of TAG_CATEGORIES) {
    const limit = TAG_PICK_LIMIT[cat]
    const allowed = presetSet.get(cat)!
    const seen = new Set<string>()
    for (const raw of groups[cat] ?? []) {
      const tag = raw.trim()
      if (!allowed.has(tag) || seen.has(tag)) continue
      seen.add(tag)
      out[cat].push(tag)
      if (out[cat].length >= limit) break
    }
  }
  return out
}

/** 旧版平面 tags 迁移到三类 */
export function migrateLegacyFlatTags(flat: string[]): UserTagGroups {
  const groups: UserTagGroups = { hobby: [], career: [], skill: [] }
  const rest: string[] = []

  for (const raw of flat) {
    const tag = raw.trim()
    if (!tag) continue
    let placed = false
    for (const cat of TAG_CATEGORIES) {
      if (isPresetTag(cat, tag) && groups[cat].length < TAG_PICK_LIMIT[cat]) {
        if (!groups[cat].includes(tag)) groups[cat].push(tag)
        placed = true
        break
      }
    }
    if (!placed) rest.push(tag)
  }

  if (rest.length && groups.skill.length < TAG_PICK_LIMIT.skill) {
    for (const tag of rest) {
      if (groups.skill.length >= TAG_PICK_LIMIT.skill) break
      groups.skill.push(tag.slice(0, 12))
    }
  }

  return sanitizeTagGroups(groups)
}

export function flattenTagGroups(groups: UserTagGroups): string[] {
  return TAG_CATEGORIES.flatMap((cat) => groups[cat])
}

export function defaultTagGroups(): UserTagGroups {
  return {
    hobby: ['阅读'],
    career: ['顾问'],
    skill: ['用户研究'],
  }
}