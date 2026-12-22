import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { verifyAdminRequest, adminUnauthorized } from '@server/admin/auth'
import { clientIp, errorResponse, fail, readJson, requireMongo } from '@server/http'
import { getDb } from '@server/db/mongo'
import { issueCodes, recentCodes } from '@server/pet/cdk'
import { MINUTE, rateLimit } from '@server/rateLimit'

const headers = { 'Cache-Control': 'private, no-store' }
export async function GET(req: Request) {
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  try {
    requireMongo()
    return NextResponse.json({ recent: await recentCodes(await getDb()) }, { headers })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(req: Request) {
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  try {
    requireMongo()
    if (!(await rateLimit('issue-cdk:' + clientIp(req), 10, MINUTE))) fail(429, '请稍后再试')
    const expected = Buffer.from(process.env.ADMIN_CDK_TOKEN?.trim() ?? '')
    const actual = Buffer.from(req.headers.get('x-cdk-token')?.trim() ?? '')
    if (expected.length < 16) fail(503, '请先配置至少 16 位的 ADMIN_CDK_TOKEN')
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) fail(403, '发码密钥不正确')
    return NextResponse.json(
      await issueCodes(await getDb(), await readJson<Parameters<typeof issueCodes>[1]>(req)),
      { headers },
    )
  } catch (e) {
    return errorResponse(e)
  }
}
