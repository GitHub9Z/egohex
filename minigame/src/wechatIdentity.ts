import type { IdentityProof } from '@/lib/miniGame'
import type { Game } from './game'
import type { Viewport } from './host'
import { cyan, ink, lavender, type Paint } from './paint'

type Failure = { errMsg?: string; errno?: number }
type Reply = Partial<IdentityProof> & Failure & { userInfo?: unknown }
type Button = { onTap(fn: (response: Reply) => void): void; destroy(): void }
type Call<T> = { success(value: T): void; fail(error?: Failure): void }

export interface ProfileHost {
  getPrivacySetting?(options: Call<{ needAuthorization?: boolean }>): void
  getSetting?(options: Call<{ authSetting?: Record<string, boolean> }>): void
  getUserInfo?(options: Call<Reply> & { withCredentials: true; lang?: 'zh_CN' }): void
  createUserInfoButton?(options: {
    type: 'text'
    text: string
    lang: 'zh_CN'
    withCredentials: boolean
    style: Record<string, string | number>
  }): Button
}

export function privacyIssue(error?: Failure) {
  const msg = error?.errMsg ?? ''
  const code = Number(error?.errno)
  if (code === 112 || /scope is not declared/i.test(msg)) return '游戏未声明头像昵称权限（112）'
  const suffix = code ? '（' + code + '）' : ''
  if (/announce your privacy/i.test(msg)) return '微信后台未声明个人信息用途' + suffix
  if (/implement the privacy/i.test(msg)) return '隐私弹窗未启用' + suffix
  if (code === 1025 || code === 1026) return '请检查微信隐私声明和弹窗' + suffix
  if (code === 104 || /privacy permission/i.test(msg)) return '需先同意隐私指引（104）'
}

function denied(error?: Failure) {
  return /deny|denied|cancel|refuse|reject|拒绝|取消/i.test(error?.errMsg ?? '')
}

function signed(res?: Reply): IdentityProof | undefined {
  if (
    res &&
    !/fail/i.test(res.errMsg ?? '') &&
    typeof res.rawData === 'string' &&
    res.rawData &&
    typeof res.signature === 'string' &&
    /^[a-f0-9]{40}$/i.test(res.signature)
  )
    return { rawData: res.rawData, signature: res.signature }
}

// Optional reads must not hold up a login if a host never invokes the callback.
function once<T>(start: (done: (value: T) => void) => void, fallback: T, ms = 2000) {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms)
    const done = (value: T) => {
      clearTimeout(timer)
      resolve(value)
    }
    try {
      start(done)
    } catch {
      done(fallback)
    }
  })
}

function hasPermission(sdk: ProfileHost) {
  return once<boolean>(
    (done) =>
      sdk.getSetting!({
        success: (res) => done(res.authSetting?.['scope.userInfo'] === true),
        fail: () => done(false),
      }),
    false,
    1200,
  )
}

// A pre-login button grants scope only. Read a fresh signature with the server's
// current wx.login session, never submit unsigned userInfo or an old signature.
function readProfile(sdk: ProfileHost): Promise<IdentityProof | string> {
  return once<IdentityProof | string>(
    (done) =>
      sdk.getUserInfo!({
        withCredentials: true,
        lang: 'zh_CN',
        success: (res) => done(signed(res) ?? privacyIssue(res) ?? '微信未返回签名，请重新登录'),
        fail: (err) =>
          done(
            privacyIssue(err) ??
              (denied(err)
                ? '未授权，继续使用当前资料'
                : /login|session/i.test(err?.errMsg ?? '')
                  ? '微信登录已过期，请重新登录'
                  : '微信头像读取失败，可稍后同步'),
          ),
      }),
    '读取头像超时，可稍后同步',
    3500,
  )
}

type Mode = 'checking' | 'privacy' | 'native' | 'granted' | 'unavailable'
export class WechatIdentity {
  private button?: Button
  private port?: Viewport
  private mode: Mode = 'checking'
  private generation = 0
  private privacyConfirmed = false
  private invitation?: string
  constructor(
    private g: Game,
    private sdk: ProfileHost,
  ) {}

  close() {
    this.generation++
    this.port = undefined
    this.removeButton()
  }

  removeButton() {
    const button = this.button
    this.button = undefined
    button?.destroy()
  }

  private async prepare(id: number, continueLogin = false) {
    const host = this.g.online!.host
    if (host.getPrivacySetting && host.requirePrivacyAuthorize && !this.privacyConfirmed) {
      const needed = await once<boolean>(
        (done) =>
          host.getPrivacySetting!({
            success: (r) => done(!!r.needAuthorization),
            fail: () => done(true),
          }),
        true,
        1200,
      )
      if (id !== this.generation) return
      if (needed) {
        this.mode = 'privacy'
        return
      }
    }
    const granted = this.sdk.getSetting && (await hasPermission(this.sdk))
    if (id !== this.generation) return
    this.mode = granted ? 'granted' : 'native'
    if (continueLogin && granted) this.proceed()
  }

  private async privacy() {
    const id = this.generation
    this.mode = 'checking'
    try {
      await this.g.online!.requirePrivacy()
      if (id !== this.generation) return
      this.privacyConfirmed = true
      await this.prepare(id, true)
    } catch (e) {
      if (id !== this.generation) return
      this.mode = 'privacy'
      if (this.g.screen === 'login') {
        this.close()
        this.g.loginCode = undefined
      }
      this.g.message(e instanceof Error ? e.message : '需先同意隐私指引')
    }
  }

  private proceed(response?: Reply) {
    const g = this.g
    if (g.hidden || g.busy || (g.screen !== 'login' && g.screen !== 'identity')) return
    const login = g.screen === 'login'
    if (login && (g.loginCode === undefined || (g.loginCode || undefined) !== this.invitation)) return
    const failed = (reason: string) => {
      if (login) g.login(undefined, reason, this.invitation)
      else g.message(reason)
    }
    const privacy = privacyIssue(response)
    if (privacy) return failed(privacy)
    if (denied(response)) return failed('未授权，继续使用当前资料')
    const accepted =
      this.mode === 'granted' ||
      (!/fail/i.test(response?.errMsg ?? '') &&
        (!!response?.userInfo || !!response?.rawData || /:ok/i.test(response?.errMsg ?? '')))
    const read = async () => {
      if (!accepted && (!this.sdk.getSetting || !(await hasPermission(this.sdk))))
        return '微信未确认授权，可稍后同步'
      return (!login && signed(response)) || readProfile(this.sdk)
    }
    if (login) g.login(read, '', this.invitation)
    else g.syncIdentity(read)
  }

  draw(p: Paint, x: number, y: number, w: number, h: number, text: string) {
    const g = this.g
    const login = g.screen === 'login'
    const label = login && this.privacyConfirmed ? '授权头像并登录' : text
    const invitation = login ? g.loginCode || undefined : undefined
    if (g.busy || g.hidden) {
      if (this.port) this.close()
      if (!g.hidden) p.button(x, y, w, h, text, () => {}, cyan, login ? 19 : 16)
      return
    }
    if (this.port !== p.port || this.invitation !== invitation) {
      this.invitation = invitation
      this.close()
      this.port = p.port
      this.mode = 'checking'
      if (!this.sdk.getUserInfo && login) this.mode = 'unavailable'
      else void this.prepare(this.generation)
    }
    if (this.mode === 'checking') return p.text('正在确认权限', x + w / 2, y + h / 2, 14, lavender)
    if (this.mode === 'privacy' || this.mode === 'granted') {
      const privacy = this.mode === 'privacy'
      return p.button(
        x,
        y,
        w,
        h,
        text,
        () => (privacy ? void this.privacy() : this.proceed()),
        cyan,
        login ? 19 : 16,
      )
    }
    if (this.mode === 'native' && !this.button) {
      const rect = p.port.nativeRect(x, y, w, h)
      if (rect && this.sdk.createUserInfoButton) {
        try {
          const button = this.sdk.createUserInfoButton({
            type: 'text',
            text: label,
            lang: 'zh_CN',
            withCredentials: !login,
            style: {
              ...rect,
              lineHeight: rect.height,
              fontSize: Math.round(rect.height * 0.4),
              textAlign: 'center',
              backgroundColor: cyan,
              color: ink,
              borderRadius: 5,
            },
          })
          this.button = button
          button.onTap((res) => {
            if (this.button === button && g.screen === (login ? 'login' : 'identity')) this.proceed(res)
          })
        } catch {
          this.button?.destroy()
          this.button = undefined
        }
      }
      if (!this.button) this.mode = 'unavailable'
    }
    if (this.mode === 'unavailable') {
      if (login) p.button(x, y, w, h, text, () => g.login(undefined, '', this.invitation), cyan, 19)
      else p.text('请在新版微信横屏授权', x + w / 2, y + h / 2, 15, lavender)
    }
  }
}
