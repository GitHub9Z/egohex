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
      valuePanelStyle: 'paper',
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

  await client.close()

  const aiCount = AI_PERSONA_SEEDS.length
  const publicHuman = SEED_PEOPLE.filter((p) => p.publicAccount).length
  const humanCount = SEED_PEOPLE.length
  console.log(
    `\n✓ 已写入 ${allPeople.length} 人：${humanCount} 真人演示 + ${aiCount} 位内部公开人设 + ${publicHuman + 1} 位真人公开账户`,
  )
  console.log(`\n统一测试密码：${SEED_PASSWORD}（所有种子账号）`)
  console.log('\n账号矩阵（见 docs/TEST_ACCOUNTS.md）：')
  console.log('  13800001001 周志豪 — 主号：人脉丰富 / 检索 / 解锁 / 私信')
  console.log('  13800001014 马骁   — 几乎无人脉：空态 / 邀请 / 仅公开检索')
  console.log('  13800001008 刘畅   — 公开账户：被全站搜到、可被解锁')
  console.log('  13800001013 何静   — 周的二度（经林雨桐）：引荐解锁链路')
  console.log('\n自动冒烟：npm run test:platform（需先 npm run dev）')
  console.log('登录：手机号 + 密码即可，无需验证码。\n')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})