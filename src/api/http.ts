import { loadStoredToken } from '@/lib/authStorage'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public data: Record<string, unknown> = {},
  ) {
    super(message)
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** 已构造好的 FormData：不设置 Content-Type，交给浏览器带 boundary */
  form?: FormData
}

/** 新接口统一走这里：自动带登录态，非 2xx 抛出带服务端文案的 ApiError */
export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const token = loadStoredToken()
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
  let body: BodyInit | undefined
  if (opts.form) body = opts.form
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }
  const res = await fetch(path, { method: opts.method ?? (body ? 'POST' : 'GET'), headers, body })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    throw new ApiError(res.status, String(data.error || `请求失败 (${res.status})`), data)
  }
  if (
    typeof window !== 'undefined' &&
    body &&
    /^\/api\/(posts(\/[^/]+\/comments)?|automations|invite\/[^/]+\/accept|friend-requests\/[^/]+)$/.test(path)
  )
    window.dispatchEvent(new Event('egohex:check-tasks'))
  return data as T
}
