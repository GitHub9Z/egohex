/**
 * 为每个叶子行业生成逼真假用户，经开放 API 注册分账号，上传随机头像，保存 accessKey。
 *
 * 用法：
 *   BASE_URL=http://127.0.0.1:3100 MASTER_ACCESS_KEY=ehk_xxx node scripts/seed-industry-accounts.mjs
 *   # 或不传 MASTER_ACCESS_KEY：从本地 Mongo api_keys 解密第一把可用 Key
 *
 * 产出（勿提交）：
 *   docs/industry-faces/access-keys.local.json
 *   docs/industry-faces/personas.generated.json
 */

import { createDecipheriv, createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MongoClient } from 'mongodb'

const __dir = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dir, '..')
const OUT_DIR = join(ROOT, 'docs/industry-faces')
const KEYS_FILE = join(OUT_DIR, 'access-keys.local.json')
const PERSONAS_FILE = join(OUT_DIR, 'personas.generated.json')

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3100').replace(/\/$/, '')
const MONGO = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/egohex'
const CONCURRENCY = Math.max(1, Number(process.env.SEED_CONCURRENCY || 2))
const LIMIT = process.env.SEED_LIMIT ? Number(process.env.SEED_LIMIT) : Infinity
const ONLY = (process.env.SEED_ONLY || '').split(',').map((s) => s.trim()).filter(Boolean)

const SURNAMES = '王李张刘陈杨黄赵吴周徐孙马朱胡郭何林罗高梁郑谢韩唐冯于董萧程曹袁邓许傅沈曾彭吕苏卢蒋蔡贾丁魏薛叶阎余潘杜戴夏钟汪田任姜范方石姚谭廖邹熊金陆郝孔白崔康毛邱秦江史顾侯邵孟龙万段漕钱汤尹黎易常武乔贺赖龚文'.split('')
const MALE = ['浩然', '子墨', '宇航', '志强', '一鸣', '俊杰', '明轩', '天佑', '思远', '嘉诚', '文博', '梓涵', '立轩', '子轩', '浩宇', '晟然', '承泽', '知远', '景行', '致远', '安然', '弘毅', '嘉树', '清扬', '书白', '砚川', '沐辰', '星澜', '予安', '望舒', '怀瑾', '以宁']
const FEMALE = ['雨桐', '若溪', '思齐', '念慈', '霁月', '知微', '今安', '言蹊', '疏桐', '屿川', '星河', '青柠', '晚晴', '清禾', '安澜', '书瑶', '可凡', '一诺', '欣然', '嘉怡', '语嫣', '梦琪', '诗涵', '雅琴', '晓萱', '若曦', '念初', '尔雅', '恬静', '惜文']

const CITIES = [
  { country: '中国', province: '上海', location: '浦东' },
  { country: '中国', province: '上海', location: '静安' },
  { country: '中国', province: '北京', location: '朝阳' },
  { country: '中国', province: '北京', location: '海淀' },
  { country: '中国', province: '广东', location: '深圳南山区' },
  { country: '中国', province: '广东', location: '广州天河' },
  { country: '中国', province: '浙江', location: '杭州西湖' },
  { country: '中国', province: '浙江', location: '宁波' },
  { country: '中国', province: '江苏', location: '南京' },
  { country: '中国', province: '江苏', location: '苏州' },
  { country: '中国', province: '四川', location: '成都' },
  { country: '中国', province: '湖北', location: '武汉' },
  { country: '中国', province: '陕西', location: '西安' },
  { country: '中国', province: '山东', location: '青岛' },
  { country: '中国', province: '福建', location: '厦门' },
  { country: '中国', province: '湖南', location: '长沙' },
  { country: '中国', province: '云南', location: '昆明' },
  { country: '中国', province: '重庆', location: '渝北' },
]

/** @param {string} s */
function fnv(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** @param {string} industryId */
function pickName(industryId) {
  const h = fnv(industryId)
  const female = h % 2 === 0
  const pool = female ? FEMALE : MALE
  const surname = SURNAMES[h % SURNAMES.length]
  const given = pool[(h >>> 8) % pool.length]
  return { displayName: surname + given, female }
}

/** @param {string} industryName @param {string} industryId */
function buildPersona(industryId, industryName) {
  const { displayName, female } = pickName(industryId)
  const h = fnv(`${industryId}:bio`)
  const city = CITIES[h % CITIES.length]
  const years = 3 + (h % 12)
  const roleTemplates = [
    `${industryName}从业者`,
    `${industryName} · 项目负责人`,
    `${industryName}咨询顾问`,
    `${industryName}一线实践者`,
    `${industryName}独立从业者`,
  ]
  const role = roleTemplates[h % roleTemplates.length].slice(0, 80)
  const scenes = ['线下交流', '项目合作', '行业研讨', '经验分享', '资源对接', '招投标咨询']
  const scene = scenes[(h >>> 4) % scenes.length]
  const career = [industryName.split(/[与、]/)[0].slice(0, 8) || '从业者']
  const skills = [`${industryName.slice(0, 6)}`, '项目管理', female ? '客户沟通' : '方案落地'].map((s) => s.slice(0, 12))
  const hobbies = [['徒步', '咖啡'], ['阅读', '摄影'], ['跑步', '播客'], ['围棋', '旅行'], ['骑行', '纪录片']][h % 5]
  const bio = [
    `在${industryName}方向做了约 ${years} 年，常驻${city.province}${city.location}。`,
    `更擅长把一线踩过的坑讲清楚，也愿意聊聊协作与资源对接。`,
    `非机构官方账号，观点仅代表个人。`,
  ].join('')
  return {
    industryId,
    industryName,
    displayName,
    role,
    bio: bio.slice(0, 3000),
    ...city,
    scene,
    tagGroups: { career, skill: skills, hobby: hobbies },
    female,
  }
}

function leafIndustries() {
  const t = readFileSync(join(ROOT, 'src/data/industryTaxonomy.ts'), 'utf8')
  const nodes = [...t.matchAll(/n\('([^']+)',\s*'([^']+)',\s*(null|'[^']*')/g)].map((m) => ({
    id: m[1],
    name: m[2],
    parent: m[3] === 'null' ? null : m[3].slice(1, -1),
  }))
  const children = new Map()
  for (const n of nodes) {
    if (!n.parent) continue
    if (!children.has(n.parent)) children.set(n.parent, [])
    children.get(n.parent).push(n.id)
  }
  return nodes.filter((n) => !children.has(n.id))
}

function decryptKey(enc) {
  const secret = createHash('sha256').update(process.env.API_KEY_SECRET || process.env.AGENT_SECRET || 'egohex-api-key').digest()
  const buf = Buffer.from(enc, 'base64')
  const d = createDecipheriv('aes-256-gcm', secret, buf.subarray(0, 12))
  d.setAuthTag(buf.subarray(12, 28))
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8')
}

async function resolveMasterKey() {
  if (process.env.MASTER_ACCESS_KEY?.startsWith('ehk_')) return process.env.MASTER_ACCESS_KEY
  const client = new MongoClient(MONGO)
  await client.connect()
  try {
    const dbName = new URL(MONGO).pathname.replace(/^\//, '') || 'egohex'
    const doc = await client.db(dbName).collection('api_keys').findOne({ revokedAt: { $exists: false }, enc: { $exists: true } })
    if (!doc?.enc) throw new Error('未找到可用 MASTER_ACCESS_KEY，请设置环境变量')
    return decryptKey(doc.enc)
  } finally {
    await client.close()
  }
}

/** @param {string} key @param {string} path @param {RequestInit} [init] */
async function api(key, path, init = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  })
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = { raw: text }
  }
  if (!res.ok) {
    const err = new Error(json?.error || `HTTP ${res.status} ${path}`)
    // @ts-expect-error
    err.status = res.status
    // @ts-expect-error
    err.body = json
    throw err
  }
  return json
}

/** @param {object} persona */
async function fetchAvatarBuffer(persona) {
  const n = fnv(persona.industryId) % 99
  const gender = persona.female ? 'women' : 'men'
  const url = `https://randomuser.me/api/portraits/${gender}/${n}.jpg`
  const res = await fetch(url, { headers: { 'User-Agent': 'EgoHexIndustrySeed/1.0' } })
  if (!res.ok) throw new Error(`头像下载失败 ${res.status}`)
  return { buffer: Buffer.from(await res.arrayBuffer()), sourceUrl: url, contentType: 'image/jpeg' }
}

async function uploadAvatar(accessKey, buffer) {
  const form = new FormData()
  form.append('kind', 'avatar')
  form.append('file', new Blob([buffer], { type: 'image/jpeg' }), 'avatar.jpg')
  return api(accessKey, '/api/uploads', { method: 'POST', body: form })
}

async function ensureOne(masterKey, persona, existing) {
  if (existing?.[persona.industryId]?.accessKey) {
    return { ...existing[persona.industryId], skipped: true }
  }

  const created = await api(masterKey, '/api/ai/v1/accounts', {
    method: 'POST',
    body: JSON.stringify({ displayName: persona.displayName }),
  })
  const accessKey = created.accessKey
  const userId = created.account.id

  const { buffer, sourceUrl } = await fetchAvatarBuffer(persona)
  const uploaded = await uploadAvatar(accessKey, buffer)

  await api(accessKey, '/api/ai/v1/profile', {
    method: 'PATCH',
    body: JSON.stringify({
      displayName: persona.displayName,
      role: persona.role,
      bio: persona.bio,
      country: persona.country,
      province: persona.province,
      location: persona.location,
      scene: persona.scene,
      tagGroups: persona.tagGroups,
      industryId: persona.industryId,
      image: uploaded.url,
    }),
  })

  return {
    industryId: persona.industryId,
    industryName: persona.industryName,
    userId,
    displayName: persona.displayName,
    accessKey,
    image: uploaded.url,
    avatarSource: sourceUrl,
    role: persona.role,
    createdAt: new Date().toISOString(),
    skipped: false,
  }
}

function loadExisting() {
  if (!existsSync(KEYS_FILE)) return {}
  try {
    const data = JSON.parse(readFileSync(KEYS_FILE, 'utf8'))
    const map = {}
    for (const row of data.accounts || []) map[row.industryId] = row
    return map
  } catch {
    return {}
  }
}

function saveKeys(accounts, meta) {
  mkdirSync(OUT_DIR, { recursive: true })
  writeFileSync(
    KEYS_FILE,
    JSON.stringify(
      {
        warning: '含明文 AccessKey，仅本地使用，勿提交 git / 勿外传',
        baseUrl: BASE,
        masterUserHint: meta.masterUserId,
        generatedAt: new Date().toISOString(),
        count: accounts.length,
        accounts,
      },
      null,
      2,
    ),
    'utf8',
  )
}

async function mapPool(items, limit, fn) {
  const out = new Array(items.length)
  let i = 0
  async function worker() {
    while (i < items.length) {
      const idx = i++
      out[idx] = await fn(items[idx], idx)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()))
  return out
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true })
  const masterKey = await resolveMasterKey()
  const me = await api(masterKey, '/api/ai/v1/me')
  console.log(`BASE=${BASE} master=${me.displayName || me.userId}`)

  let leaves = leafIndustries()
  if (ONLY.length) leaves = leaves.filter((l) => ONLY.includes(l.id))
  leaves = leaves.slice(0, LIMIT)
  const personas = leaves.map((l) => buildPersona(l.id, l.name))
  writeFileSync(PERSONAS_FILE, JSON.stringify({ count: personas.length, personas }, null, 2), 'utf8')

  const existing = loadExisting()
  const results = []
  let ok = 0
  let skip = 0
  let fail = 0

  await mapPool(personas, CONCURRENCY, async (persona) => {
    try {
      const row = await ensureOne(masterKey, persona, existing)
      results.push(row)
      if (row.skipped) {
        skip++
        console.log(`skip ${persona.industryId} ${persona.displayName}`)
      } else {
        ok++
        console.log(`ok   ${persona.industryId} ${persona.displayName} → ${row.userId}`)
      }
      // 边跑边落盘，避免中断丢 Key
      const merged = { ...existing }
      for (const r of results) merged[r.industryId] = r
      saveKeys(
        Object.values(merged).sort((a, b) => a.industryId.localeCompare(b.industryId)),
        { masterUserId: me.userId },
      )
    } catch (e) {
      fail++
      console.error(`fail ${persona.industryId}:`, e.message)
      results.push({
        industryId: persona.industryId,
        industryName: persona.industryName,
        displayName: persona.displayName,
        error: e.message,
        createdAt: new Date().toISOString(),
      })
    }
  })

  const success = results.filter((r) => r.accessKey)
  saveKeys(
    success.sort((a, b) => a.industryId.localeCompare(b.industryId)),
    { masterUserId: me.userId },
  )
  console.log(`\ndone ok=${ok} skip=${skip} fail=${fail} keys→ ${KEYS_FILE}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
