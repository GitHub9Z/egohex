import { timingSafeEqual } from 'node:crypto'

/**
 * 后台口令。默认固定为 admin（按产品要求），可用 ADMIN_OPS_TOKEN 覆盖。
 * 注意：默认口令极弱，公网暴露时请务必在 .env 设置强口令，或在网关层加 IP 白名单。
 */
const DEFAULT_ADMIN_TOKEN = 'admin'

export function adminExpectedToken(): string {
  return process.env.ADMIN_OPS_TOKEN?.trim() || DEFAULT_ADMIN_TOKEN
}

export function adminTokenConfigured(): boolean {
  // 有默认口令，始终可用；此函数保留给调用方判断「是否为显式配置」
  return Boolean(process.env.ADMIN_OPS_TOKEN?.trim())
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
