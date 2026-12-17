import { timingSafeEqual } from 'node:crypto'

/**
 * 后台口令固定为 admin1997（产品要求），不读环境变量，避免服务器 .env 里残留的
 * ADMIN_OPS_TOKEN 把口令改掉导致后台一直「未授权」。
 * 注意：该口令较弱，公网暴露时必须配合 IP 白名单或网关鉴权。
 */
const ADMIN_TOKEN = 'admin1997'

export function adminExpectedToken(): string {
  return ADMIN_TOKEN
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ba.length !== bb.length) return false
  return timingSafeEqual(ba, bb)
}

export function verifyAdminRequest(req: Request): boolean {
  const header = req.headers.get('authorization')?.trim()
  if (!header?.toLowerCase().startsWith('bearer ')) return false
  const token = header.slice(7).trim()
  return token.length > 0 && safeEqual(token, adminExpectedToken())
}

export function adminUnauthorized() {
  return new Response(JSON.stringify({ error: '未授权' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  })
}
