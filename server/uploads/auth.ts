import { optionalUser } from '@server/http'
import { fail } from '@server/errors'
import { userByApiKey } from '@server/apiKeys/store'

function rawKey(req: Request): string {
  const auth = req.headers.get('authorization') ?? ''
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return (req.headers.get('x-api-key') ?? '').trim()
}

/** 直传接口同时接受登录会话和 Agent/自动化 AccessKey */
export async function requireUploadUser(req: Request): Promise<{ id: string }> {
  const session = await optionalUser(req)
  if (session) return { id: session.id }
  const key = rawKey(req)
  const keyUser = key ? await userByApiKey(key) : null
  if (keyUser) return { id: keyUser.userId }
  fail(401, '未登录或 AccessKey 无效')
}
