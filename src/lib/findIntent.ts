/** 理念对齐 egomax：自然语言 → 结构化找人意图（离线规则） */

export type BadgeCategory = 'location' | 'hobby' | 'occupation' | 'skill'

export type FindIntent = {
  keywords: string[]
  tags: string[]
  cities: string[]
  occupations: string[]
  category: BadgeCategory | 'all'
  maxDegree: 1 | 2 | 3
  summary: string
}

const CATALOG = {
  location: ['上海', '北京', '深圳', '杭州', '成都', '广州', '新加坡', '纽约'],
  occupation: ['产品经理', '设计师', '工程师', '创业者', '投资人', '运营', '研究员', '银行', '金融', '客户经理'],
  hobby: ['摄影', '跑步', '阅读', '咖啡', '徒步'],
  skill: ['TypeScript', '产品设计', '机器学习', '融资', '用户研究', '数据分析'],
}

const SYNONYMS: Array<{ words: string[]; expand: string[] }> = [
  { words: ['设计', '视觉', 'ui', 'ux'], expand: ['设计师', '品牌视觉', '产品设计'] },
  { words: ['开发', '编程', '工程师', '技术'], expand: ['工程师', 'TypeScript', '全栈'] },
  { words: ['ai', '人工智能', '机器学习', '大模型'], expand: ['机器学习', '算法', '研究员'] },
  { words: ['投资', '融资', 'vc'], expand: ['投资人', '融资', '创业者'] },
  { words: ['创业', '创始'], expand: ['创业者', '联合创始人'] },
  { words: ['产品', 'pm'], expand: ['产品经理', '用户研究'] },
  { words: ['增长', '运营', '出海'], expand: ['增长负责人', '运营', '出海'] },
  {
    words: ['银行', '金融', 'bank'],
    expand: ['银行', '农行', '工行', '建行', '中行', '招行', '交行', '邮储', '分行', '支行', '对公', '信贷', '授信', '金融'],
  },
  { words: ['农行', '农业银行', 'abc'], expand: ['农行', '农业银行', '银行', '对公', '信贷', '授信'] },
  { words: ['工行', '工商银行'], expand: ['工行', '工商银行', '银行'] },
  { words: ['建行', '建设银行'], expand: ['建行', '建设银行', '银行'] },
  { words: ['中行', '中国银行'], expand: ['中行', '中国银行', '银行'] },
  { words: ['招行', '招商银行'], expand: ['招行', '招商银行', '银行'] },
  { words: ['保险'], expand: ['保险', '理赔', '精算', '金融'] },
  { words: ['律师', '法务'], expand: ['律师', '法务', '合规'] },
]

function uniq(items: string[]) {
  return [...new Set(items.filter(Boolean))]
}

function detectDegree(query: string): 1 | 2 | 3 {
  if (/一度|一层|直接好友|身边熟人|认识的人|仅好友|只看好友/.test(query)) return 1
  if (/二度|二层|朋友的朋友|间接|友之友/.test(query)) return 2
  if (/三度|三层|更远|整个网络|人脉里|更大范围|全网/.test(query)) return 3
  return 3
}

function detectCategory(query: string): BadgeCategory | 'all' {
  if (/地点|城市|在哪|哪里人/.test(query)) return 'location'
  if (/爱好|兴趣|喜欢/.test(query)) return 'hobby'
  if (/职业|工作|岗位|行业/.test(query)) return 'occupation'
  if (/技能|会什么|擅长|能力/.test(query)) return 'skill'
  return 'all'
}

export function parseFindIntentLocal(query: string): FindIntent {
  const raw = query.trim()
  const lower = raw.toLowerCase()
  const maxDegree = detectDegree(raw)
  const category = detectCategory(raw)

  const cities: string[] = []
  const occupations: string[] = []
  const tags: string[] = []

  for (const city of CATALOG.location) {
    if (raw.includes(city)) cities.push(city)
  }
  for (const occ of CATALOG.occupation) {
    if (raw.includes(occ)) occupations.push(occ)
  }
  for (const list of Object.values(CATALOG)) {
    for (const label of list) {
      if (raw.includes(label)) tags.push(label)
    }
  }

  for (const syn of SYNONYMS) {
    if (syn.words.some((w) => lower.includes(w.toLowerCase()) || raw.includes(w))) {
      tags.push(...syn.expand)
    }
  }

  const stop = new Set([
    '找',
    '帮我',
    '寻找',
    '有没有',
    '谁',
    '一位',
    '一个',
    '的人',
    '朋友',
    '人脉',
    '介绍',
    '一度',
    '二度',
    '三度',
  ])

  const keywords = uniq(
    raw
      .split(/[\s,，、。！？!?;；：:]+/)
      .flatMap((chunk) => chunk.match(/[\u4e00-\u9fff]{2,}|[a-zA-Z0-9]{2,}/g) ?? [])
      .filter((w) => !stop.has(w) && !tags.includes(w) && !cities.includes(w)),
  )

  const allTags = uniq([...tags, ...cities, ...occupations])
  const parts = [
    cities.length ? `地点 ${cities.join('/')}` : '',
    occupations.length ? `职业 ${occupations.join('/')}` : '',
    allTags
      .filter((t) => !cities.includes(t) && !occupations.includes(t))
      .slice(0, 5)
      .join('、')
      ? `标签 ${allTags
          .filter((t) => !cities.includes(t) && !occupations.includes(t))
          .slice(0, 5)
          .join('、')}`
      : '',
    keywords.length ? `关键词 ${keywords.slice(0, 4).join('、')}` : '',
    maxDegree === 1 ? '只看直接好友' : maxDegree === 2 ? '含朋友的朋友' : '含更远人脉',
  ].filter(Boolean)

  return {
    keywords,
    tags: allTags,
    cities,
    occupations,
    category,
    maxDegree,
    summary: parts.join(' · ') || '在人脉范围内检索',
  }
}