import { blue, cyan, gold, lavender, paper, type Paint } from './paint'
import type { OnlineGame } from './online'

type ResolvePrivacy = (decision: { event: 'exposureAuthorization' | 'agree' | 'disagree' }) => void

export interface WechatPrivacyHost {
  onNeedPrivacyAuthorization?(listener: (resolve: ResolvePrivacy) => void): void
}

// The SDK pauses each requesting API until its own resolver receives a decision.
// Only report exposure once the dialog is visible, and decide inside a real touch.
export class WechatPrivacy {
  private requests = new Map<ResolvePrivacy, boolean>()
  private hits: Paint['hits'] = []
  private notice = ''
  private touch?: { id: number; index: number }

  constructor(private api: OnlineGame) {
    if (!api.hasContract) return
    api.host.onNeedPrivacyAuthorization?.((resolve) => {
      if (!this.requests.has(resolve)) this.requests.set(resolve, false)
    })
  }

  get active() {
    return this.requests.size > 0
  }

  private hit(x: number, y: number) {
    return this.hits.findIndex((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
  }

  press(id: number, x: number, y: number) {
    if (!this.touch) this.touch = { id, index: this.hit(x, y) }
  }

  cancel() {
    this.touch = undefined
  }

  release(id: number, x: number, y: number) {
    const touch = this.touch
    if (!touch || touch.id !== id) return
    this.cancel()
    if (touch.index >= 0 && touch.index === this.hit(x, y)) this.hits[touch.index].action()
  }

  private choose(event: 'agree' | 'disagree') {
    this.hits = []
    this.notice = ''
    for (const [resolve, shown] of [...this.requests]) {
      if (!shown) continue
      this.requests.delete(resolve)
      resolve({ event })
    }
  }

  draw(p: Paint) {
    const { width, left, right } = p.port
    const cx = (width + left - right) / 2
    p.fill(0, 0, width, 360, '#090b2c99')
    p.panel(cx - 210, 40, 420, 280)
    p.icon('shield', cx - 89, 75, 30)
    p.title('小喷友隐私保护', cx + 18, 75, 20, gold)
    p.fill(cx - 180, 100, 360, 1, blue)
    p.text('微信账号标识用于保存游戏进度和纪录。', cx, 123, 15, paper)
    p.text('另行授权后，微信和抖音玩家及运营可见头像昵称。', cx, 149, 14, paper, 'center', 370)
    p.text('加入好友榜时，微信朋友关系仅用于好友排名。', cx, 175, 14, paper, 'center', 370)
    p.text('《小喷友隐私保护指引》', cx, 207, 16, cyan)
    p.fill(cx - 88, 218, 176, 1, cyan)
    p.zone(cx - 121, 190, 242, 36, () =>
      this.api.showContract(() => {
        if (this.active) this.notice = '指引暂时无法打开，请稍后重试'
      }),
    )
    p.text(this.notice || '不同意仍可本机试玩', cx, 240, 13, this.notice ? gold : lavender)
    p.button(cx - 174, 261, 162, 38, '不同意', () => this.choose('disagree'), blue, 16)
    p.button(cx + 12, 261, 162, 38, '同意', () => this.choose('agree'), cyan, 16)
    this.hits = p.hits
    for (const [resolve, shown] of this.requests) {
      if (shown) continue
      this.requests.set(resolve, true)
      resolve({ event: 'exposureAuthorization' })
    }
  }
}
