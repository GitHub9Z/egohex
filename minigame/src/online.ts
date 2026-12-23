import { SEGMENT_TICKS, type GameReply, type RequestBody, type Segment } from '@/lib/miniGame'
import type { Action } from '@/lib/jetSkills'
import type { Run } from '@/lib/jetRun'
import { FriendBoard, type FriendHost } from './friends'
import type { Host } from './host'
import type { IdentityHost } from './identity'
import type { WechatPrivacyHost } from './wechatPrivacy'
import { privacyIssue } from './wechatIdentity'

declare const MINI_ENDPOINT: string
declare const MINI_PROVIDER: string
declare const MINI_WECHAT: boolean
export interface GameHost extends Host, FriendHost, IdentityHost, WechatPrivacyHost {
  openPrivacyContract?: (options: { fail(): void }) => void
  requirePrivacyAuthorize?: (options: {
    success(): void
    fail(error?: { errMsg?: string; errno?: number }): void
  }) => void
  login(options: {
    timeout?: number
    force?: boolean
    success(res: { code: string }): void
    fail(): void
  }): void
  request(options: {
    url: string
    method: 'POST'
    header: Record<string, string>
    timeout: number
    data: RequestBody
    success(res: { statusCode: number; data: GameReply & { error?: string } }): void
    fail(): void
  }): void
}

export class NetworkError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message)
  }
}

type Queue = { parts: Segment[]; sealed: boolean }
const pendingKey = (pilot: string) => 'jet.pending.v1.' + pilot

// Only successful input transitions are recorded. The game never waits for the network mid-flight.
export class OnlineGame {
  pilot = ''
  version = 0
  clockOffset = 0
  private token = ''
  private part?: Segment
  private queue: Queue = { parts: [], sealed: false }
  private uploading?: Promise<GameReply | undefined>
  private unsaved = new Map<string, Segment[]>()

  readonly friends?: FriendBoard
  constructor(readonly host: GameHost) {
    if (typeof MINI_WECHAT !== 'undefined' && MINI_WECHAT) this.friends = new FriendBoard(host)
  }

  get hasContract() {
    return !!this.host.openPrivacyContract
  }
  showContract(fail: () => void) {
    try {
      this.host.openPrivacyContract?.({ fail })
    } catch {
      fail()
    }
  }

  async requirePrivacy() {
    const sdk = this.host
    if (sdk.requirePrivacyAuthorize)
      await new Promise<void>((resolve, reject) =>
        sdk.requirePrivacyAuthorize!({
          success: () => resolve(),
          fail: (error) =>
            reject(new NetworkError((MINI_WECHAT && privacyIssue(error)) || '未同意授权，可本机试玩')),
        }),
      )
  }

  async connect(apprenticeCode?: string) {
    this.friends?.reset()
    const sdk = this.host
    if (!sdk.login || !sdk.request) throw new NetworkError('请在' + MINI_PROVIDER + '内登录')
    await this.requirePrivacy()
    const code = await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new NetworkError('无法获取' + MINI_PROVIDER + '登录凭证'))
      sdk.login({
        ...(MINI_WECHAT ? { timeout: 8000 } : { force: true }),
        success: (r) => (r.code ? resolve(r.code) : fail()),
        fail,
      })
    })
    const reply = await this.send({ op: 'login', code, ...(apprenticeCode && { apprenticeCode }) })
    if (!reply.token) throw new NetworkError('登录失败，请重试')
    this.token = reply.token
    this.pilot = reply.pilot
    this.version = reply.version
    this.part = undefined
    let pending: unknown = this.unsaved.get(this.pilot)
    if (!pending) {
      try {
        pending = sdk.getStorageSync(pendingKey(this.pilot))
      } catch {
        /* Empty or unavailable local storage. */
      }
    }
    const parts: Segment[] =
      Array.isArray(pending) &&
      pending.length &&
      pending.every(
        (p) => p && typeof p.id === 'string' && Array.isArray(p.edges) && Array.isArray(p.actions),
      )
        ? pending
        : []
    this.queue = { parts, sealed: parts.length > 0 }
    return reply
  }

  async send(body: RequestBody): Promise<GameReply> {
    const login = body.op === 'login'
    const header: Record<string, string> = { 'content-type': 'application/json', 'x-mini-income': '1' }
    if (!login) header.Authorization = 'Bearer ' + this.token
    const reply = await new Promise<GameReply>((resolve, reject) =>
      this.host.request({
        url: typeof MINI_ENDPOINT === 'undefined' ? '' : MINI_ENDPOINT,
        method: 'POST',
        data: body,
        header,
        timeout: 10000,
        fail: () => reject(new NetworkError('网络连接失败')),
        success: ({ statusCode, data }) => {
          if (statusCode !== 200) return reject(new NetworkError(data?.error || '服务暂不可用', statusCode))
          if (
            !data?.profile ||
            !data.pilot ||
            !Number.isSafeInteger(data.version) ||
            !Number.isFinite(data.now) ||
            (!login && data.pilot !== this.pilot)
          )
            return reject(new NetworkError('存档响应异常'))
          resolve(data)
        },
      }),
    )
    this.clockOffset = reply.now - Date.now()
    if (!login) this.version = Math.max(this.version, reply.version)
    return reply
  }

  begin(id: string, from = 0) {
    this.part = { id, from, ticks: from, edges: [], actions: [], mode: 'save' }
    return this.part
  }

  record(run: Run, held: boolean, action?: Action) {
    let part = this.part
    if (!part) return
    // Split before the next step so a gate or crash on the last tick can end this exact segment.
    if (run.tick - part.from === SEGMENT_TICKS) {
      part.ticks = run.tick
      this.queue.parts.push(part)
      part = this.begin(part.id, run.tick)
      if (this.queue.parts.length === 1)
        void this.flush().catch(() => {
          /* Retry at settlement. */
        })
    }
    if (held !== run.pressed) part.edges.push(run.tick)
    if (action) part.actions!.push(action)
  }

  finish(ticks: number, extract: boolean) {
    if (!this.part) return
    this.queue.parts.push({ ...this.part, ticks, mode: extract ? 'extract' : 'crash' })
    this.part = undefined
    this.queue.sealed = true
    this.persist()
  }

  get pending() {
    return this.queue.sealed && this.queue.parts.length > 0
  }

  private persist() {
    const { parts } = this.queue
    const key = pendingKey(this.pilot)
    try {
      if (!parts.length && this.host.removeStorageSync) this.host.removeStorageSync(key)
      else this.host.setStorageSync(key, parts)
      this.unsaved.delete(this.pilot)
    } catch {
      this.unsaved.set(this.pilot, parts)
    }
  }

  // One request in flight, in order. Retain the last unacknowledged part on timeout.
  private async drain(queue: Queue) {
    let reply: GameReply | undefined
    while (queue === this.queue && queue.parts.length) {
      const part = queue.parts[0]
      reply = await this.send({ op: 'segment', segment: part })
      if (part.mode !== 'save' && !reply.receipt) throw new NetworkError('结算未确认')
      queue.parts.shift()
      if (queue.sealed) this.persist()
    }
    return reply
  }

  async flush(): Promise<GameReply | undefined> {
    if (this.uploading) {
      const result = await this.uploading
      if (result?.receipt || !this.queue.parts.length) return result
    }
    this.uploading = this.drain(this.queue)
    try {
      return await this.uploading
    } finally {
      this.uploading = undefined
    }
  }

  async abandon() {
    const sealed = this.queue.sealed
    this.part = undefined
    this.queue = { parts: [], sealed: false }
    if (sealed) this.persist()
    // Wait for any outstanding checkpoint version before the next purchase or launch.
    await this.uploading?.catch(() => undefined)
  }
}
