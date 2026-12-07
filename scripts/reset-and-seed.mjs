/**
 * 清空 Mongo 业务数据并写入中文演示人脉（需 MONGODB_URI，读 .env.local）
 * 用法：node scripts/reset-and-seed.mjs
 */
import { config } from 'dotenv'
import { randomBytes, randomUUID, scryptSync } from 'node:crypto'
import { mkdir, readdir, unlink } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MongoClient } from 'mongodb'
import { AI_PERSONA_SEEDS } from './ai-personas-seed.mjs'
import { buildAiPersonaPrompt } from './ai-persona-prompts.mjs'

const SEED_PASSWORD = 'egohex1'

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
config({ path: path.join(root, '.env') })
config({ path: path.join(root, '.env.local') })

const uri = process.env.MONGODB_URI?.trim()
const dbName = process.env.MONGODB_DB?.trim() || 'egohex'

const COLLECTIONS = [
  'users',
  'sessions',
  'otp_codes',
  'user_cards',
  'searches',
  'invites',
  'connections',
  'dm_messages',
  'dm_reads',
  'ecoin_wallets',
  'network_purchases',
  'ecoin_ledger',
  'dm_requests',
  'purchase_locks',
  'rate_limits',
  'user_blocks',
  'follows',
  'notifications',
  'uploads',
  'posts',
  'post_likes',
  'post_comments',
  'post_endorsements',
  'daily_digest_cache',
  'persona_digests', // 旧版独立日报表，已并入 automation_tasks，仅清理用
  'automation_tasks',
  'automation_runs',
  'jobs',
  'settings',
]

const DATA_FILES = [
  'accounts.json',
  'connections.json',
  'dm_messages.json',
  'dm_reads.json',
  'ecoin_wallets.json',
  'network_purchases.json',
  'ecoin_ledger.json',
]

function maskPhone(phone) {
  if (phone.length < 7) return phone
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`
}

function pairKey(a, b) {
  return a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a }
}

function avatarSeed(name) {
  return `https://api.dicebear.com/7.x/notionists/svg?seed=${encodeURIComponent(name)}&backgroundColor=f4f4f5`
}

/** 演示用户：尽量中国姓名 + 城市 */
const SEED_PEOPLE = [
  {
    phone: '13800001001',
    displayName: '周志豪',
    role: '在做 AI 社交产品',
    bio: '上海创业，负责 egohex 人脉与 E-Coin 经济，欢迎产品与技术交流。',
    country: '中国',
    province: '上海',
    location: '浦东',
    scene: '产品 / 增长 / 融资',
    tagGroups: { hobby: ['咖啡', '播客'], career: ['创始人'], skill: ['产品设计', '增长'] },
    wallet: 28000,
  },
  {
    phone: '13800001002',
    displayName: '林雨桐',
    role: '体验设计负责人',
    bio: '曾在互联网大厂做设计系统，擅长 B 端与复杂协作体验。',
    country: '中国',
    province: '上海',
    location: '徐汇',
    scene: '设计招聘 / 顾问',
    tagGroups: { hobby: ['摄影', '看展'], career: ['设计师'], skill: ['UI', '设计系统'] },
    wallet: 22000,
  },
  {
    phone: '13800001003',
    displayName: '陈子墨',
    role: '全栈工程师',
    bio: 'TypeScript / Rust 爱好者，做 Agent 与工作流工具。',
    country: '中国',
    province: '北京',
    location: '朝阳',
    scene: 'Side project / 开源',
    tagGroups: { hobby: ['跑步', '桌游'], career: ['工程师'], skill: ['TypeScript', 'Rust'] },
    wallet: 20000,
  },
  {
    phone: '13800001004',
    displayName: '王若溪',
    role: '出海增长',
    bio: '熟悉东南亚与拉美市场，帮 SaaS 做本地化增长。',
    country: '中国',
    province: '广东',
    location: '深圳',
    scene: '出海 / 渠道',
    tagGroups: { hobby: ['旅行', '徒步'], career: ['运营'], skill: ['增长', '数据分析'] },
    wallet: 21000,
  },
  {
    phone: '13800001005',
    displayName: '张一鸣',
    role: '产品经理',
    bio: '专注 AI 应用层，做过对话与检索类产品。',
    country: '中国',
    province: '浙江',
    location: '杭州',
    scene: 'AI 产品共创',
    tagGroups: { hobby: ['阅读', '冥想'], career: ['产品经理'], skill: ['用户研究', '策略'] },
    wallet: 19000,
  },
  {
    phone: '13800001006',
    displayName: '李思远',
    role: '算法工程师',
    bio: '大模型微调与 RAG，在成都团队远程协作。',
    country: '中国',
    province: '四川',
    location: '成都',
    scene: '技术顾问 / 兼职',
    tagGroups: { hobby: ['攀岩', '咖啡'], career: ['研究员'], skill: ['机器学习', 'Python'] },
    wallet: 23000,
  },
  {
    phone: '13800001007',
    displayName: '赵晴',
    role: '品牌与市场',
    bio: '消费品牌出身，现帮科技创业做品牌与内容。',
    country: '中国',
    province: '广东',
    location: '广州',
    scene: '品牌合作',
    tagGroups: { hobby: ['音乐节', '烹饪'], career: ['市场'], skill: ['品牌', '内容'] },
    wallet: 18000,
  },
  {
    phone: '13800001008',
    displayName: '刘畅',
    role: '独立投资人',
    bio: '看早期 AI 与应用软件，常驻北京望京。',
    country: '中国',
    province: '北京',
    location: '望京',
    scene: '融资对接',
    tagGroups: { hobby: ['纪录片', '骑行'], career: ['投资人'], skill: ['融资', '战略'] },
    wallet: 35000,
    publicAccount: true,
  },
  {
    phone: '13800001009',
    displayName: '孙悦',
    role: '人力资源顾问',
    bio: '帮创业公司搭建技术与管理团队，上海职场 10 年。',
    country: '中国',
    province: '上海',
    location: '静安',
    scene: '招聘 / 组织',
    tagGroups: { hobby: ['瑜伽', '电影'], career: ['顾问'], skill: ['招聘', '组织发展'] },
    wallet: 26000,
    publicAccount: true,
  },
  {
    phone: '13800001010',
    displayName: '吴昊',
    role: '前端负责人',
    bio: 'React / Next 技术栈，带过小团队打 0→1。',
    country: '中国',
    province: '江苏',
    location: '南京',
    scene: '技术合伙',
    tagGroups: { hobby: ['电影', '绘画'], career: ['工程师'], skill: ['React', 'Node.js'] },
    wallet: 20000,
  },
  {
    phone: '13800001011',
    displayName: '郑琳',
    role: '法务顾问',
    bio: '创业融资与劳动用工，远程服务多地团队。',
    country: '中国',
    province: '湖北',
    location: '武汉',
    scene: '合规 / 合同',
    tagGroups: { hobby: ['阅读', '徒步'], career: ['法务'], skill: ['合规', '合同'] },
    wallet: 17500,
  },
  {
    phone: '13800001012',
    displayName: '黄哲',
    role: '数据分析师',
    bio: '增长与留存分析，熟悉漏斗与 cohort。',
    country: '中国',
    province: '陕西',
    location: '西安',
    scene: '数据外包',
    tagGroups: { hobby: ['桌游', '播客'], career: ['分析师'], skill: ['SQL', '数据分析'] },
    wallet: 16500,
  },
  {
    phone: '13800001013',
    displayName: '何静',
    role: '交互设计师',
    bio: '专注 toB 复杂表单与动效，上海徐汇常驻。',
    country: '中国',
    province: '上海',
    location: '徐汇',
    scene: '设计外包',
    tagGroups: { hobby: ['插画', '咖啡'], career: ['设计师'], skill: ['交互', 'Figma'] },
    wallet: 18800,
  },
  {
    phone: '13800001014',
    displayName: '马骁',
    role: '待完善名片',
    bio: '新注册用户，用于测试空人脉与邀请加入。',
    country: '中国',
    province: '上海',
    location: '闵行',
    scene: '新人',
    tagGroups: { hobby: [], career: [], skill: [] },
    wallet: 15000,
  },
  {
    phone: '13800001015',
    displayName: '唐诗',
    role: '社区运营',
    bio: '科技社群与线下活动，杭州滨江。',
    country: '中国',
    province: '浙江',
    location: '滨江',
    scene: '活动搭子',
    tagGroups: { hobby: ['徒步', 'Live'], career: ['运营'], skill: ['社群', '活动策划'] },
    wallet: 19500,
    publicAccount: true,
  },
]

/** 一度边：phoneA — phoneB */
const SEED_EDGES = [
  ['13800001001', '13800001002'],
  ['13800001001', '13800001003'],
  ['13800001001', '13800001004'],
  ['13800001002', '13800001005'],
  ['13800001002', '13800001006'],
  ['13800001003', '13800001007'],
  ['13800001004', '13800001010'],
  ['13800001005', '13800001011'],
  ['13800001006', '13800001012'],
  ['13800001002', '13800001013'],
  ['13800001001', '13800001008'],
]

/** 名片扩展资料：给几位主要演示账号补上，个人主页不至于空 */
const SEED_EXTRAS = {
  '13800001001': {
    offer: '产品方案评审、早期融资 BP 梳理',
    focus: '在做 EgoHex：用 AI 帮人找到对的人',
    seeking: '想认识做社区运营和支付合规的朋友',
    status: 'hiring',
    experiences: [
      { company: 'EgoHex', title: '创始人', years: '2024–至今' },
      { company: '某出海 SaaS', title: '产品负责人', years: '2019–2024' },
    ],
    education: [{ school: '复旦大学', major: '计算机科学', years: '2011–2015' }],
    links: [{ type: 'web', value: 'https://egohex.com/' }],
    languages: ['中文', 'English'],
  },
  '13800001002': {
    offer: '品牌视觉、设计系统搭建',
    focus: '给两家 AI 初创做设计系统',
    seeking: '想认识做 3D 和动效的设计师',
    status: 'taking_work',
    experiences: [{ company: '独立设计工作室', title: '主理人', years: '2021–至今' }],
    links: [{ type: 'web', value: 'https://dribbble.com/' }],
    languages: ['中文'],
  },
  '13800001003': {
    offer: 'TypeScript / Rust 代码评审、技术选型',
    focus: '在写一个开源的边缘计算框架',
    seeking: '想认识做开发者工具的创业者',
    status: 'open',
    experiences: [{ company: '某云厂商', title: '高级工程师', years: '2018–至今' }],
    links: [{ type: 'github', value: 'https://github.com/' }],
    languages: ['中文', 'English'],
  },
  '13800001008': {
    offer: '早期项目投资与 FA 对接',
    focus: '关注 AI 应用层与出海',
    seeking: '在找能帮被投企业做增长的顾问',
    status: 'open',
    experiences: [{ company: '某早期基金', title: '投资经理', years: '2020–至今' }],
    languages: ['中文', 'English'],
  },
}

function hoursAgo(h) {
  return new Date(Date.now() - h * 3600_000).toISOString()
}

/** 博客、关注、认证、消息请求等演示数据；结构与 server/social/posts.ts 的 PostDoc 一致 */
async function seedSocial(db, phoneToId) {
  const id = (phone) => phoneToId.get(phone)
  const posts = []
  const post = (phone, type, fields, hours) => {
    const createdAt = hoursAgo(hours)
    const doc = {
      id: randomUUID(),
      authorId: id(phone),
      type,
      visibility: 'public',
      body: '',
      images: [],
      tags: [],
      likeCount: 0,
      commentCount: 0,
      createdAt,
      updatedAt: createdAt,
      ...fields,
    }
    posts.push(doc)
    return doc
  }

  post('13800001001', 'note', {
    title: '找人这件事，为什么值得重做一遍',
    body: '做 EgoHex 的这半年，最大的感受是：大家缺的不是联系方式，而是「谁值得联系、怎么开口」。\n\n这周上线了博客和标签认证，欢迎试用后给我反馈。',
    tags: [{ category: 'career', tag: '创始人' }],
  }, 3)
  post('13800001003', 'service_offer', {
    title: 'TypeScript / Rust 代码评审',
    body: '可以帮你看架构、做 code review、给性能优化建议。偏后端与工具链，前端也能看。',
    tags: [{ category: 'skill', tag: 'TypeScript' }, { category: 'skill', tag: 'Rust' }],
    service: { priceMin: 300, priceMax: 600, unit: '元/小时', mode: 'online', status: 'open' },
  }, 6)
  post('13800001002', 'service_offer', {
    title: '品牌视觉与设计系统',
    body: '给早期团队做品牌和设计系统，从 logo 到组件库一条龙。可以先聊需求再报价。',
    tags: [{ category: 'skill', tag: '设计系统' }],
    service: { mode: 'both', city: '上海', status: 'open' },
  }, 10)
  post('13800001008', 'service_request', {
    title: '招一位出海增长顾问',
    body: '被投企业在做东南亚市场，需要一位有实战经验的增长顾问，按项目合作。',
    tags: [{ category: 'skill', tag: '增长' }, { category: 'skill', tag: '出海' }],
    service: { priceMin: 20000, priceMax: 50000, unit: '元/项目', mode: 'online', status: 'open', deadline: new Date(Date.now() + 20 * 86400_000).toISOString().slice(0, 10) },
  }, 14)
  post('13800001004', 'note', {
    body: '周末去了一趟安吉徒步，山里信号很差，反而想清楚了好几件工作上的事。',
    tags: [{ category: 'hobby', tag: '徒步' }],
  }, 20)

  // 待背书：林雨桐申请「设计系统」升到中级，周志豪是她的直接好友，可以去背书
  const pending = post('13800001002', 'tag_verify', {
    body: '过去两年主导了三套设计系统：一套 B 端中台（200+ 组件）、两套 AI 产品的品牌与组件库，其中一套已开源，周下载量 3k+。',
    tags: [{ category: 'skill', tag: '设计系统' }],
    tagClaim: { category: 'skill', tag: '设计系统', fromLevel: 1, toLevel: 2, status: 'pending', endorsementCount: 0 },
  }, 8)

  // 已通过：周志豪的「增长」由王若溪背书升到中级
  const approved = post('13800001001', 'tag_verify', {
    body: '上一份工作负责出海 SaaS 的增长，两年内把付费用户从 2k 做到 4 万，主导了渠道、定价和留存三条线的实验体系。',
    tags: [{ category: 'skill', tag: '增长' }],
    tagClaim: { category: 'skill', tag: '增长', fromLevel: 1, toLevel: 2, status: 'approved', endorsementCount: 1 },
  }, 48)

  await db.collection('posts').insertMany(posts)
  await db.collection('post_endorsements').insertOne({ postId: approved.id, userId: id('13800001004'), createdAt: hoursAgo(40) })
  await db.collection('user_cards').updateOne(
    { userId: id('13800001001') },
    {
      $set: {
        'tagMeta.skill:增长': {
          level: 2,
          verified: true,
          verifiedAt: hoursAgo(40),
          source: 'verified',
          verifiedByPostId: approved.id,
        },
      },
    },
  )

  const first = posts[0]
  await db.collection('post_likes').insertMany([
    { postId: first.id, userId: id('13800001002'), createdAt: hoursAgo(2) },
    { postId: first.id, userId: id('13800001003'), createdAt: hoursAgo(2) },
  ])
  await db.collection('post_comments').insertOne({
    id: randomUUID(),
    postId: first.id,
    authorId: id('13800001003'),
    body: '支持！标签认证这个思路很好，终于不是自己说了算了。',
    createdAt: hoursAgo(1),
  })
  await db.collection('posts').updateOne({ id: first.id }, { $set: { likeCount: 2, commentCount: 1 } })

  const follows = [
    ['13800001002', '13800001001'],
    ['13800001003', '13800001001'],
    ['13800001014', '13800001001'],
    ['13800001001', '13800001008'],
    ['13800001001', '13800001003'],
  ]
  await db.collection('follows').insertMany(
    follows.map(([a, b]) => ({ followerId: id(a), followeeId: id(b), createdAt: hoursAgo(30) })),
  )

  // 何静不是周志豪的直接好友：给他发了一条消息请求，用来演示「请求」分栏
  const he = id('13800001013')
  const zhou = id('13800001001')
  const pk = pairKey(he, zhou)
  await db.collection('dm_requests').insertOne({
    ...pk,
    fromId: he,
    toId: zhou,
    status: 'pending',
    firstBody: '你好，看到你在做 AI 社交，我是做交互设计的，想聊聊合作机会。',
    createdAt: hoursAgo(5),
    updatedAt: hoursAgo(5),
  })
  await db.collection('dm_messages').insertOne({
    id: randomUUID(),
    ...pk,
    senderId: he,
    body: '你好，看到你在做 AI 社交，我是做交互设计的，想聊聊合作机会。',
    createdAt: hoursAgo(5),
  })

  await db.collection('notifications').insertMany([
    { id: randomUUID(), userId: zhou, type: 'follow', actorId: id('13800001002'), link: `/u/${id('13800001002')}`, createdAt: hoursAgo(29) },
    { id: randomUUID(), userId: zhou, type: 'tag_upgraded', text: '增长', link: `/p/${approved.id}`, createdAt: hoursAgo(40) },
    { id: randomUUID(), userId: zhou, type: 'dm_request', actorId: he, text: '你好，看到你在做 AI 社交…', link: `/?hub=messages&peer=${he}`, createdAt: hoursAgo(5) },
  ])

  return { posts: posts.length, pendingClaimId: pending.id }
}

async function clearFileData() {
  const dir = path.join(root, 'server', 'data')
  try {
    await mkdir(dir, { recursive: true })
    const names = await readdir(dir)
    for (const name of names) {
      if (name.endsWith('.json')) await unlink(path.join(dir, name))
    }
    for (const name of DATA_FILES) {
      try {
        await unlink(path.join(dir, name))
      } catch {
        /* missing */
      }
    }
  } catch {
    /* no dir */
  }
}

async function main() {
  if (!uri) {
    console.error('MONGODB_URI 未配置，请检查 .env.local')
    process.exit(1)
  }

  await clearFileData()

  const client = new MongoClient(uri)
  await client.connect()
  const db = client.db(dbName)

  console.log(`数据库 ${dbName}：清空集合…`)
  for (const name of COLLECTIONS) {
    const exists = await db.listCollections({ name }).hasNext()
    if (exists) await db.collection(name).deleteMany({})
  }

  const now = new Date().toISOString()
  const phoneToId = new Map()

  const allPeople = [
    ...SEED_PEOPLE.map((p) => ({ ...p, aiPersona: false })),
    ...AI_PERSONA_SEEDS.map((p) => ({
      ...p,
      aiPersona: true,
      publicAccount: true,
    })),
  ]

  for (const p of allPeople) {
    const id = randomUUID()
    phoneToId.set(p.phone, id)
    await db.collection('users').insertOne({
      id,
      phone: p.phone,
      phoneMasked: maskPhone(p.phone),
      displayName: p.displayName,
      passwordHash: hashPassword(SEED_PASSWORD),
      createdAt: now,
    })

    await db.collection('user_cards').insertOne({
      userId: id,
      displayName: p.displayName,
      role: p.role,
      bio: p.bio,
      tagGroups: p.tagGroups,
      country: p.country,
      province: p.province,
      location: p.location,
      scene: p.scene,
      image: avatarSeed(p.displayName),
      valuePanelStyle: 'ink',
      ...(SEED_EXTRAS[p.phone] ?? {}),
      isPublicAccount: Boolean(p.publicAccount),
      ...(p.publicAccount ? { publicAccountEnabledAt: now } : {}),
      isAiPersona: Boolean(p.aiPersona),
      ...(p.aiPersona
        ? {
            aiPersonaPrompt: buildAiPersonaPrompt(p),
          }
        : {}),
      updatedAt: now,
    })

    await db.collection('ecoin_wallets').insertOne({
      userId: id,
      balance: p.wallet,
      updatedAt: now,
    })
  }

  await db.collection('ecoin_wallets').insertOne({
    userId: '__egohex_platform__',
    balance: 0,
    updatedAt: now,
  })

  for (const [a, b] of SEED_EDGES) {
    const userA = phoneToId.get(a)
    const userB = phoneToId.get(b)
    if (!userA || !userB) continue
    const { userLow, userHigh } = pairKey(userA, userB)
    await db.collection('connections').insertOne({
      userLow,
      userHigh,
      createdAt: now,
    })
  }

  const social = await seedSocial(db, phoneToId)

  await client.close()

  const aiCount = AI_PERSONA_SEEDS.length
  const publicHuman = SEED_PEOPLE.filter((p) => p.publicAccount).length
  const humanCount = SEED_PEOPLE.length
  console.log(
    `\n✓ 已写入 ${allPeople.length} 人：${humanCount} 真人演示 + ${aiCount} 位内部公开人设 + ${publicHuman + 1} 位真人公开账户`,
  )
  console.log(`✓ 博客 ${social.posts} 篇（含 1 条待背书的标签认证、1 条已通过）、关注、消息请求与通知`)
  console.log(`\n统一测试密码：${SEED_PASSWORD}（所有种子账号）`)
  console.log('\n账号矩阵（见 docs/TEST_ACCOUNTS.md）：')
  console.log('  13800001001 周志豪 — 主号：人脉丰富 / 检索 / 解锁 / 私信')
  console.log('  13800001014 马骁   — 几乎无人脉：空态 / 邀请 / 仅公开检索')
  console.log('  13800001008 刘畅   — 公开账户：被全站搜到、可被解锁')
  console.log('  13800001013 何静   — 周的二度（经林雨桐）：引荐解锁链路')
  console.log('\n自动冒烟：npm run test:platform（需先 npm run dev）')
  console.log('登录：种子账号用手机号 + 密码；新注册账号需要短信验证码（本地 AUTH_SHOW_SMS_CODE=true 时页面直接显示）。\n')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})