import type { IdentityProof } from '@/lib/miniGame'
import { Portraits, shortName, type ImageHost } from './avatar'
import { blue, cyan, ink, lavender, paper, rose, type Paint } from './paint'
import type { Game } from './game'
import type { Viewport } from './host'

declare const MINI_WECHAT: boolean
declare const MINI_PROVIDER: string
type Reply = Partial<IdentityProof> & { errMsg?: string }
type NativeButton = { onTap(fn: (r: Reply) => void): void; destroy(): void }
export interface IdentityHost extends ImageHost {
  createUserInfoButton?(opts: {
    type: 'text'
    text: string
    lang: 'zh_CN'
    withCredentials: true
    style: Record<string, string | number>
  }): NativeButton
  getUserInfo?(opts: { withCredentials: true; success(res: Reply): void; fail(): void }): void
}

export class IdentityView {
  private pending?: object
  private button?: NativeButton
  private port?: Viewport
  readonly portraits: Portraits
  constructor(private g: Game) {
    this.portraits = new Portraits(g.online?.host ?? {})
  }
  close() {
    this.pending = undefined
    const button = this.button
    this.port = this.button = undefined
    button?.destroy()
  }
  private receive(res?: Reply) {
    const g = this.g
    if (g.screen !== 'identity' || !g.connected || g.busy) return
    if (!res?.rawData || !res.signature || res.errMsg?.includes('fail')) {
      g.message('未授权，继续使用当前资料')
      return
    }
    g.syncIdentity({ rawData: res.rawData, signature: res.signature })
  }
  private authorize(p: Paint, x: number) {
    const sdk = this.g.online!.host
    const label = (this.g.identity ? '更新' : '同步') + MINI_PROVIDER + '头像昵称'
    if (!MINI_WECHAT) {
      p.button(
        x - 128,
        205,
        256,
        40,
        label,
        () => {
          if (!sdk.getUserInfo) return this.g.message('请升级抖音后重试')
          if (this.pending) return
          const request = {}
          this.pending = request
          const finish = (res?: Reply) => {
            if (request !== this.pending) return
            this.pending = undefined
            this.receive(res)
          }
          try {
            sdk.getUserInfo({ withCredentials: true, success: finish, fail: () => finish() })
          } catch {
            finish()
          }
        },
        cyan,
        16,
      )
      return
    }
    if (this.g.busy || this.g.hidden) return this.close()
    // Native buttons use window coordinates, not backing canvas pixels.
    if (this.port !== p.port) {
      this.close()
      this.port = p.port
      const rect = p.port.nativeRect(x - 128, 205, 256, 40)
      if (rect && sdk.createUserInfoButton) {
        try {
          const button = sdk.createUserInfoButton({
            type: 'text',
            text: label,
            lang: 'zh_CN',
            withCredentials: true,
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
            if (this.button === button) this.receive(res)
          })
        } catch {
          this.button?.destroy()
          this.button = undefined
        }
      }
    }
    if (!this.button) p.text('请在新版微信横屏授权', x, 225, 15, lavender)
  }
  panel(p: Paint) {
    const g = this.g
    const x = (p.port.width + p.port.left - p.port.right) / 2
    p.panel(x - 200, 49, 400, 260)
    this.portraits.draw(p, g.identity?.avatarUrl, x - 113, 100, 54)
    p.title(shortName(g.name, 14), x - 68, 89, 18, paper, 209, 'left')
    p.text(MINI_PROVIDER + '  ·  游戏 ID  ' + g.pilot, x - 68, 114, 13, cyan, 'left')
    p.fill(x - 170, 141, 340, 1, blue)
    p.text('同步后保存昵称与头像，展示给两端玩家和运营', x, 162, 14, paper, 'center', 354)
    p.text('用于航线榜和航站，可随时删除，不影响进度', x, 184, 13, lavender, 'center', 354)
    this.authorize(p, x)
    p.button(
      x - (g.identity ? 145 : 66),
      260,
      132,
      31,
      '返回',
      () => {
        this.close()
        g.show('home')
      },
      blue,
    )
    if (g.identity) p.button(x + 13, 260, 132, 31, '删除资料', () => g.syncIdentity(null), rose)
  }
}
