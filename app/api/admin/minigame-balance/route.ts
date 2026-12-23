import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { verifyAdminRequest, adminUnauthorized } from '@server/admin/auth'
import { clientIp, errorResponse, fail, requireMongo } from '@server/http'
import { getDb } from '@server/db/mongo'
import { MINUTE, rateLimit } from '@server/rateLimit'
import { fields } from '@/lib/miniBalance'
import { history, publish, type Publish } from '@server/minigame/balance'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }
// The regular console session permits inspection only. Publishing is a separate privilege.
const secret = () => process.env.ADMIN_MINIGAME_TOKEN?.trim() || process.env.ADMIN_CDK_TOKEN?.trim() || ''
const mode = () =>
  secret().length < 16 ? 'disabled' : process.env.ADMIN_MINIGAME_TOKEN?.trim() ? 'dedicated' : 'cdk'
async function access(req: Request, write: boolean) {
  if (!(await rateLimit('mini-balance:' + Number(write) + ':' + clientIp(req), write ? 10 : 60, MINUTE)))
    fail(429, '请稍后再试')
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  requireMongo()
  if (write) {
    if (mode() === 'disabled') fail(503, '请在服务器配置至少 16 位的 ADMIN_MINIGAME_TOKEN')
    const key = Buffer.from(secret())
    const provided = Buffer.from(req.headers.get('x-balance-token')?.trim() ?? '')
    if (key.length !== provided.length || !timingSafeEqual(key, provided)) fail(403, '发布密钥不正确')
  }
}

export async function GET(req: Request) {
  try {
    const denied = await access(req, false)
    if (denied) return denied
    return NextResponse.json({ history: await history(await getDb()), mode: mode() }, { headers })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(req: Request) {
  try {
    const denied = await access(req, true)
    if (denied) return denied
    if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) fail(415, '需要 JSON')
    const raw = await req.text()
    if (raw.length > 32768) fail(413, '配置过长')
    let body: Partial<Publish>
    try {
      body = JSON.parse(raw)
    } catch {
      return fail(400, '配置格式无效')
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, '配置格式无效')
    if (
      !body.values ||
      typeof body.values !== 'object' ||
      fields.some((f) => !Object.hasOwn(body.values as object, f.key))
    )
      fail(400, '数值目录不完整，请刷新页面')
    const db = await getDb()
    const saved = await publish(db, body)
    return NextResponse.json(
      { revision: saved.revision, history: await history(db), mode: mode() },
      { headers },
    )
  } catch (e) {
    return errorResponse(e)
  }
}
