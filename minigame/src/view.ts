import { rule } from '@/lib/miniBalance'
import type { CanvasFactory } from '@/components/star-beast/canvas'
import { PARTS } from '@/lib/jetSets'
import { ability, type Trait } from '@/lib/miniPerks'
import { activeRide, equippedLook } from '@/lib/miniGame'
import { cardById, partName } from '@/lib/starBeast'
import { TRACKS } from '@/lib/jetRun'
import { RIDES, rideById } from '@/lib/jetMounts'
import { plotPages, pilotName } from '@/lib/miniPort'
import { RankArt, outfitTier } from './rankArt'
import { pieceTiers } from '@/lib/miniShowcase'
import { setId } from '@/lib/miniAlbum'
import { construction, seekRail } from './port'
import { wardrobe } from './wardrobe'
import { exhibitOrder } from '@/lib/miniVault'
import { reward } from '@/lib/miniKit'
import { hangar, outfitter, cabinet } from './inventory'
import { cockpit, interruption } from './cockpit'
import type { Game, Screen } from './game'
import { HEIGHT, type Viewport } from './host'
import { sprites, type Icon } from './icons'
import { Paint, blue, cyan, gold, ink, lavender, logo, paper } from './paint'
import { sparks } from './profile'
import { AlbumView } from './album'
import { AlbumArt, tint, rank } from './foil'
import { landscape } from '@/components/star-beast/landscapes'
import { IdentityView } from './identity'
import { WechatPrivacy } from './wechatPrivacy'
import { shortName } from './avatar'
import { World } from './world'

// Compile out platform-only panels in the Douyin local build.
declare const MINI_ONLINE: boolean
declare const MINI_WECHAT: boolean
declare const MINI_PROVIDER: string

const statIcon: Record<Trait, Icon> = {
  aim: 'rune',
  loot: 'bubble',
  coin: 'coin',
  magnet: 'magnet',
  charge: 'dragon',
  guard: 'shield',
  duration: 'slow',
  pickup: 'vault',
  rush: 'rush',
  skill: 'dragon',
  launch: 'up',
  miles: 'flag',
}
const wrap = (index: number, n: number) => (index + n) % n
const pad = (n: number) => String(n).padStart(2, '0')

export class View {
  readonly identity: IdentityView
  readonly consent?: WechatPrivacy
  private world: World
  private rankArt: RankArt
  private album: AlbumView
  private art: AlbumArt
  private sprite: ReturnType<typeof sprites>
  private hits: Paint['hits'] = []
  private rail?: { id: number; x: number; w: number }
  private port?: Viewport
  private rendered?: Screen
  constructor(
    private g: Game,
    private createCanvas: CanvasFactory,
  ) {
    if (MINI_WECHAT && g.online) this.consent = new WechatPrivacy(g.online)
    this.identity = new IdentityView(g)
    this.sprite = sprites(createCanvas)
    this.art = new AlbumArt(createCanvas)
    this.album = new AlbumView(g, this.art)
    this.world = new World(createCanvas, this.identity.portraits)
    this.rankArt = new RankArt(createCanvas)
  }
  move(id: number, x: number) {
    const g = this.g,
      bar = this.rail
    if (bar?.id === id && g.screen === 'port' && !g.building && g.rename === undefined && g.accepting) {
      g.landPage = Math.round(Math.max(0, Math.min(1, (x - bar.x) / bar.w)) * (plotPages - 1))
      return
    }
    this.album.move(id, x)
  }
  release(id?: number) {
    if (this.rail?.id === id) this.rail = undefined
    this.album.release(id)
  }
  press(x: number, y: number, id = 0) {
    if (this.rendered !== this.g.screen) return true
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const b = this.hits[i]
      if (x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h) {
        if (this.g.screen !== 'flight') this.g.sound('tap')
        b.action()
        return true
      }
    }
    const g = this.g
    if (g.screen === 'port' && this.port && !g.building && g.rename === undefined && y >= 300 && y <= 347) {
      const { width, left, right } = this.port
      const bar = seekRail(width, left, right)
      if (x >= bar.x - 10 && x <= bar.x + bar.w + 10) {
        this.rail = { ...bar, id }
        this.move(id, x)
        return true
      }
    }
    return this.album.press(x, y, id)
  }
  render(port: Viewport) {
    this.port = port
    const p = new Paint(port, this.sprite)
    const g = this.g
    const { width: w, ctx } = port
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, w, HEIGHT)
    ctx.clip()
    if (this.consent?.active) {
      this.identity.wechat?.removeButton()
      this.hits = []
      this.world.sky(p, g)
      if (!g.hidden) this.consent.draw(p)
      ctx.restore()
      return
    }
    if ((this.rendered === 'identity' || this.rendered === 'login') && this.rendered !== g.screen) {
      this.identity.close()
      if (!g.identity) this.identity.portraits.clear()
    }
    if (!g.connected && this.rendered !== g.screen) this.identity.portraits.clear()
    switch (g.screen) {
      case 'flight':
      case 'gate':
      case 'paused':
      case 'fall':
      case 'result':
        this.world.flight(p, g)
        cockpit(p, g, this.identity.portraits)
        if (g.screen !== 'flight') {
          p.hits.length = 0
          if (g.screen !== 'fall') interruption(p, g)
        }
        break
      default:
        this.world.sky(p, g)
        if (['packs', 'album', 'scenes', 'parts', 'shop', 'reveal'].includes(g.screen)) this.album.render(p)
        else if (g.screen === 'home') this.home(p)
        else if (MINI_ONLINE && g.screen === 'identity') this.identity.panel(p)
        else if (g.screen === 'login') this.login(p)
        else if (g.screen === 'privacy') this.privacy(p)
        else if (g.screen === 'sync') this.sync(p)
        else {
          p.fill(0, 0, w, HEIGHT, '#090b2c82')
          this.header(p)
          if (g.screen === 'port') construction(p, g, this.createCanvas, this.identity.portraits)
          else if (g.screen === 'vault') cabinet(p, g)
          else if (g.screen === 'supplies') outfitter(p, g)
          else if (g.screen === 'leaders') this.leaders(p)
          else if (g.screen === 'friends') this.friends(p)
          else if (g.screen === 'help') this.help(p)
          else wardrobe(p, g, this.art, this.world)
        }
    }
    if (g.busy && g.screen !== 'fall') {
      p.hits.length = 0
      if (g.screen !== 'sync') {
        p.fill(0, 0, w, HEIGHT, '#08092380')
        p.panel(w / 2 - 79, 154, 158, 49)
        p.text(g.busy + '·'.repeat(1 + (Math.floor(g.elapsed / 250) % 3)), w / 2, 180, 17, cyan)
      }
    } else if (g.notice && g.elapsed < g.noticeUntil) {
      p.box(w / 2 - 170, 8, 340, 34, ink)
      p.text(g.notice, w / 2, 26, 14, gold)
    }
    ctx.restore()
    this.rendered = g.screen
    this.hits = p.hits
  }
  private login(p: Paint) {
    if (!MINI_ONLINE) return
    const g = this.g
    const { width, left, right } = p.port
    const span = width - left - right
    const panelWidth = Math.min(298, span * 0.48)
    const x = width - right - panelWidth - 18
    const cx = x + panelWidth / 2
    const hero = (x + left) / 2
    const scale = Math.min(1, (x - left) / 356)
    p.fill(0, 0, width, 55, '#0b102ee8')
    const widthLimit = Math.min(520, width - left - p.port.capsule - 15)
    const top = left + 10 + widthLimit / 2
    p.text('健康游戏忠告', top, 11, 11, gold)
    p.text(
      '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。',
      top,
      27,
      12,
      paper,
      'center',
      widthLimit,
    )
    p.text(
      '适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
      top,
      43,
      12,
      paper,
      'center',
      widthLimit,
    )
    logo(p, hero + 5, 73, 4.54 * scale)
    for (let i = 0; i < 12; i++) {
      const phase = (i * 43 + g.elapsed * 0.045) % 256
      p.star(hero + (128 - phase) * scale, 152 + ((i * 41) % 134), 2 + (i % 4), i % 3 ? gold : cyan)
    }
    this.world.hero(p, g, hero + 35 * scale, 240, 1.52 * scale, RIDES[2])
    p.panel(x, 64, panelWidth, 238)
    p.icon('trophy', cx - 64, 99, 34)
    p.title('云存档 · 航线榜', cx + 17, 100, 18, gold)
    if (MINI_WECHAT) {
      const half = (panelWidth - 52) / 2
      p.text('登录同步进度，可授权头像昵称', cx, 135, 14, paper, 'center', panelWidth - 20)
      p.text('授权后供两端玩家和运营查看', cx, 159, 13, lavender, 'center', panelWidth - 20)
      this.identity.wechat!.draw(p, x + 21, 186, panelWidth - 42, 48, '微信登录')
      p.button(x + 21, 249, half, 34, '仅登录', () => g.login(), blue)
      p.button(cx + 5, 249, half, 34, '本机试玩', () => g.local(), blue)
    } else {
      p.text('用' + MINI_PROVIDER + '账号同步进度', cx, 137, 14, paper)
      p.text('昵称头像可选 · 支持本机试玩', cx, 160, 13, lavender)
      p.button(x + 21, 186, panelWidth - 42, 48, MINI_PROVIDER + '登录', () => g.login(), cyan, 19)
      p.button(x + 21, 249, panelWidth - 42, 34, '本机试玩', () => g.local(), blue)
    }
    p.button(hero - 54, 298, 108, 30, '隐私指引', () => g.show('privacy'), blue, 13)
    if (g.problem) {
      p.box(cx - panelWidth / 2, 311, panelWidth, 26, ink)
      p.text(g.problem, cx, 324, 13, gold, 'center', panelWidth - 12)
    }
  }
  private privacy(p: Paint) {
    if (!MINI_ONLINE) return
    const g = this.g
    const x = (p.port.width + p.port.left - p.port.right) / 2
    p.panel(x - 211, 53, 422, 260)
    p.text('小喷友 · 隐私指引', x, 87, 20, gold)
    const rows = [
      MINI_PROVIDER + '登录后，用账号标识保存进度和飞行纪录。',
      '授权后保存昵称和头像，供运营及两端玩家查看。',
      '航线榜和航站展示昵称、头像、纪录及外观。',
      MINI_WECHAT ? '好友榜单独授权，可退出并清除好友展示。' : '通过大厅头像可删除昵称和头像。',
      '试玩进度仅保留在本机，不同步到云端。',
    ]
    rows.forEach((line, i) => {
      p.star(x - 175, 119 + i * 26, 4, cyan)
      p.text(line, x - 155, 119 + i * 26, 15, paper, 'left', 330)
    })
    const api = g.online!
    p.button(x - (api.hasContract ? 181 : 86), 250, 172, 39, '返回', () => g.show('login'))
    if (api.hasContract)
      p.button(
        x + 9,
        250,
        172,
        39,
        '完整指引',
        () => api.showContract(() => g.message('请在平台设置中查看隐私指引')),
        cyan,
      )
  }
  private sync(p: Paint) {
    if (!MINI_ONLINE) return
    const x = p.port.width / 2,
      g = this.g
    p.panel(x - 158, 87, 316, 185)
    p.icon('vault', x, 126, 48)
    p.text(g.problem || '正在结算', x, 169, 17, gold, 'center', 285)
    if (g.problem) {
      p.button(x - 132, 208, 116, 40, '稍后登录', () => g.local('login'))
      p.button(x + 16, 208, 116, 40, '重试', () => g.sync(), cyan)
    } else {
      for (let i = 0; i < 3; i++) p.star(x - 26 + i * 26, 223, 4 + 2 * Math.sin(g.elapsed / 135 - i), cyan)
    }
  }
  private friends(p: Paint) {
    if (!MINI_WECHAT) return
    const g = this.g,
      board = g.online!.friends!
    const { left, right, width } = p.port
    const x = (left + width - right) / 2
    const w = Math.min(560, width - left - right - 42),
      l = x - w / 2,
      scale = w / 560
    const top = 185 - 98 * scale
    p.panel(l - 9, 56, w + 18, 269)
    p.text('好友榜 · ' + TRACKS[g.track].name, l + 7, 72, 15, gold, 'left')
    p.text('实飞距离', l + w - 8, 73, 12, lavender, 'right')
    if (g.friendsVisible && board.canvas) {
      p.ctx.drawImage(board.canvas, l, top, w, 196 * scale)
      for (let i = 0; i < 4; i++)
        p.zone(l, top + i * 44 * scale, 268 * scale, 44 * scale, () => board.move('select', i))
      p.button(l, 289, 42, 28, { icon: 'back' }, () => board.move('page', -1))
      p.button(l + 52, 289, 42, 28, { icon: 'next' }, () => board.move('page', 1))
      p.text(
        '我的纪录  ' + g.profile.best[g.track] + ' m',
        l + 104 + (w - 303) / 2,
        304,
        13,
        cyan,
        'center',
        w - 326,
      )
      p.button(l + w - 199, 289, 75, 28, '刷新', () => g.syncFriends(), blue, 13)
      p.button(l + w - 114, 289, 114, 28, '退出并清除', () => g.syncFriends(true), blue, 13)
    } else {
      p.icon('trophy', x, 124, 57)
      p.text('同玩好友可见', x, 166, 18, paper)
      p.text('微信昵称、头像、航线纪录、套装、龙骑、背景及航站外观', x, 198, 14, lavender, 'center', w - 20)
      p.text('数据托管在微信，可随时退出并删除展示', x, 222, 13, lavender, 'center', w - 20)
      if (board.supported) p.button(x - 101, 246, 202, 39, '同意并加入', () => g.syncFriends(), cyan, 16)
      else p.text('请在新版微信中打开', x, 263, 15, gold)
      if (board.supported) {
        p.text('退出并清除', x, 306, 13, lavender)
        p.zone(x - 78, 290, 156, 32, () => g.syncFriends(true))
      }
    }
  }
  private leaders(p: Paint) {
    if (!MINI_ONLINE) return
    const g = this.g
    const x = (p.port.width + p.port.left - p.port.right) / 2
    const w = Math.min(p.port.width - p.port.left - p.port.right - 36, 664)
    const left = x - w / 2,
      right = x + w / 2
    const split = left + w * 0.48
    p.panel(left, 60, w, 270)
    p.icon('trophy', left + 26, 85, 30)
    p.text(TRACKS[g.track].name, left + 50, 87, 16, gold, 'left')
    p.text('TOP 5', split - 16, 87, 14, gold, 'right')
    if (MINI_WECHAT) p.button(right - 108, 70, 96, 28, '好友榜', () => g.openFriends(), cyan, 14)
    if (!g.leaders.length) p.text('还没有纪录，抢下第一名', x, 188, 16, paper)
    g.leaders.forEach(({ pilot, name, meters, avatarUrl }, i) => {
      const y = 124 + i * 34,
        active = g.selection === i
      p.box(left + 11, y - 15, split - left - 18, 30, active ? '#29496a' : ink)
      if (active) p.fill(left + 12, y - 11, 3, 22, cyan)
      p.text(pad(i + 1), left + 32, y, 13, i === 0 ? gold : lavender)
      this.identity.portraits.draw(p, avatarUrl, left + 59, y, 24)
      p.text(
        pilot === g.pilot ? '我' : shortName(name || pilotName(pilot), 7),
        left + 78,
        y,
        14,
        active ? cyan : paper,
        'left',
        Math.max(34, split - left - 176),
      )
      p.score(meters + ' m', split - 18, y, 14, 'distance', 76, 'right')
      p.zone(left + 10, y - 16, split - left - 15, 32, () => {
        g.selection = i
      })
    })
    const leader = g.leaders[g.selection]
    if (leader) {
      const cw = right - split - 20
      const sx = split + 8
      const look = leader.look
      const ride = rideById(leader.ride)
      p.text(
        shortName(leader.name || pilotName(leader.pilot), 10),
        sx + 3,
        MINI_WECHAT ? 81 : 87,
        14,
        cyan,
        'left',
        cw - (MINI_WECHAT ? 104 : 95),
      )
      p.text(
        '#' + leader.pilot,
        MINI_WECHAT ? sx + 3 : right - 14,
        MINI_WECHAT ? 98 : 87,
        11,
        lavender,
        MINI_WECHAT ? 'left' : 'right',
        90,
      )
      if (look && ride) {
        const tier = outfitTier(look)
        const tiers = pieceTiers(look)
        p.box(sx - 2, 109, cw + 4, 169, tint[tier])
        this.rankArt.draw(p, look, ride, leader.stations, sx, 111, cw, 139, g.elapsed)
        p.box(sx + 5, 116, 48, 22, ink)
        rank(p, tier, sx + 29, 120, 1.3)
        p.box(sx + cw - 78, 116, 73, 22, ink)
        p.text('#' + setId(look), sx + cw - 42, 127, 12, paper)
        p.box(sx + cw / 2 - 52, 228, 104, 20, ink)
        p.icon('dragon', sx + cw / 2 - 38, 238, 19)
        p.text(ride.name, sx + cw / 2 + 10, 239, 12, cyan, 'center', 74)
        p.fill(sx, 250, cw, 26, ink)
        PARTS.forEach((slot, i) => {
          const cell = cw / 3
          if (i) p.fill(sx + i * cell, 256, 1, 13, blue)
          p.text(partName(look, slot), sx + (i + 0.5) * cell, 264, 12, tint[tiers[i]], 'center', cell - 6)
        })
      } else p.text('套装暂未同步', sx + cw / 2, 194, 14, lavender)
    }
    p.fill(left + 13, 286, w - 26, 2, blue)
    this.identity.portraits.draw(p, g.identity?.avatarUrl, left + 32, 307, 26)
    p.text('我  ·  ' + shortName(g.name, 12), left + 54, 307, 14, cyan, 'left', w - 200)
    p.zone(left + 14, 289, w - 166, 36, () => g.show('identity'))
    p.score(g.profile.best[g.track] + ' m', right - 23, 307, 15, 'distance', 105, 'right')
  }
  private balance(p: Paint, x: number) {
    p.box(x, 12, 122, 34, ink)
    p.icon('spark', x + 19, 29, 28)
    p.score(sparks(this.g.profile.units), x + 38, 28, 17, 'spark', 75)
  }
  private header(p: Paint) {
    const { left, width: w } = p.port
    const g = this.g
    p.button(left + 14, 13, 46, 31, { icon: 'back' }, () =>
      g.show(g.screen === 'friends' ? 'leaders' : 'home'),
    )
    this.balance(p, left + 70)
    const title =
      g.screen === 'port'
        ? '航站'
        : g.screen === 'leaders' || g.screen === 'friends'
          ? '航线榜'
          : g.screen === 'supplies'
            ? '道具商店'
            : g.screen === 'vault'
              ? '展示柜'
              : g.screen === 'help'
                ? '玩法'
                : '龙骑'
    const middle = (left + 200 + w - p.port.capsule) / 2
    p.title('小喷友', middle - 12, 28, 18, gold, 0, 'right')
    p.fill(middle, 22, 2, 14, lavender)
    p.title(title, middle + 12, 28, 18, paper, w - p.port.capsule - middle - 16, 'left')
  }
  private home(p: Paint) {
    const g = this.g
    const { width: w, left, right, bottom } = p.port
    const track = TRACKS[g.track]
    const usable = w - left - right
    const pw = Math.min(316, Math.round(usable * 0.46))
    const x = w - right - pw - 17,
      cx = x + pw / 2
    const center = (left + x) / 2
    const b = HEIGHT - Math.max(bottom, 18)
    this.balance(p, left + 12)
    p.button(left + 144, 13, 40, 31, { icon: g.profile.sound ? 'sound' : 'muted' }, () => g.toggleSound())
    p.button(left + 194, 13, 40, 31, { icon: 'help' }, () => g.show('help'))
    p.button(left + 244, 13, 40, 31, { icon: g.profile.music ? 'music' : 'quiet' }, () => g.toggleMusic())
    if (g.online) {
      const badge = g.connected ? { icon: 'trophy' as const, text: '航线榜' } : '试玩 · 登录'
      const available = w - p.port.capsule - left - 299
      const bw = Math.max(36, Math.min(100, available - (g.connected ? 92 : 0)))
      if (g.connected) {
        const u = left + 304 + bw
        const room = Math.max(34, Math.min(150, available - bw - 10))
        p.box(u, 12, room, 34, ink)
        this.identity.portraits.draw(p, g.identity?.avatarUrl, u + 17, 29, 30)
        if (room >= 76) {
          const max = Math.min(7, Math.floor((room - 41) / 12))
          const text = g.identity ? shortName(g.name, max) : room >= 94 ? '同步头像' : '同步'
          p.text(text, u + 38, 30, 13, cyan, 'left', room - 42)
        }
        p.zone(u, 10, room, 39, () => g.show('identity'))
      }
      p.button(
        left + 294,
        13,
        bw,
        31,
        g.connected && bw < 70 ? { icon: 'trophy' } : badge,
        () => {
          if (g.connected) g.ranking()
          else g.local('login')
        },
        g.connected ? cyan : blue,
        14,
      )
    }
    const radius = Math.min(1, (center - left) / 153)
    logo(p, center + 6, 71, 4.05 * radius)
    const t = g.elapsed / 1000
    for (let i = 0; i < 8; i++) {
      const dx = (i * 41 + t * 65) % 214
      const dy = 166 + i * 14 + Math.sin(t * 3 + i) * 4
      p.star(center + 107 - dx, dy, 3 + (i % 4), i % 2 ? gold : cyan)
    }
    this.world.hero(
      p,
      g,
      center + 36 * radius,
      232,
      1.35 * radius,
      activeRide(g.profile, RIDES[g.dragon].model),
    )
    const look = equippedLook(g.profile)
    const step = Math.min(104, (x - left - 14) / 3)
    PARTS.forEach((slot, i) => {
      const card = cardById(slot + '-' + look[slot])!
      const stat = ability(card)
      if (!stat) return
      const u = center + (i - 1) * step
      p.box(u - step / 2 + 2, 143, step - 4, 24, ink)
      p.icon(statIcon[stat.key], u - step / 2 + 16, 155, 22)
      p.text(stat.amount, u + 10, 156, 13, tint[card.tier], 'center', step - 33)
      p.zone(u - step / 2, 139, step, 33, () => g.show('album'))
    })
    const size = Math.min(62, (x - left - 46) / 5)
    const shortcuts = ['album', 'dragons', 'packs', 'vault', 'port'] as const
    const icons = ['shirt', 'dragon', 'pack', 'vault', 'port'] as const
    shortcuts.forEach((screen, i) => {
      const at = center + (i - 2) * (size + 7)
      const active = i === 2 && !!g.packs
      p.button(
        at - size / 2,
        b - 52,
        size,
        48,
        '',
        () => {
          if (screen === 'dragons') g.selectFamily(RIDES[g.dragon].model)
          if (screen === 'vault') {
            g.shelfPage = 0
            const first = exhibitOrder().findIndex((id) => g.profile.vault.stock[id])
            g.relic = Math.max(first, 0)
          }
          if (screen === 'port') return g.visitLand()
          g.show(screen)
        },
        active ? gold : blue,
      )
      p.icon(icons[i], at, b - 36, 31)
      p.text(['换装', '龙骑', '卡包', '展柜', '航站'][i], at, b - 14, 11, active ? ink : paper)
      if (active) {
        p.box(at + size / 2 - 17, b - 59, 24, 17, ink, 3)
        p.text(String(Math.min(99, g.packs)), at + size / 2 - 5, b - 50, 11, gold)
      }
    })
    p.panel(x, 61, pw, b - 65)
    const c = p.ctx
    c.save()
    c.beginPath()
    c.rect(x + 4, 65, pw - 8, 113)
    c.clip()
    const img = landscape(track.scene, this.createCanvas)
    c.drawImage(img, x + 4, 58, pw - 8, Math.max(125, (pw - 8) * 0.56))
    p.fill(x + 4, 65, pw - 8, 113, '#0a10366e')
    p.fill(x + 4, 65, pw - 8, 32, '#07103699')
    c.restore()
    p.icon('flag', x + 26, 82, 22)
    p.text(pad(g.track + 1) + ' / ' + pad(TRACKS.length), x + 43, 82, 13, cyan, 'left')
    p.icon('trophy', x + pw - 96, 82, 24)
    p.score(g.profile.best[g.track] + ' m', x + pw - 17, 81, 15, 'distance', 62, 'right')
    if (g.connected) p.zone(x + pw - 114, 65, 109, 38, () => g.ranking())
    p.button(x + 16, 108, 36, 38, { icon: 'back' }, () => {
      g.track = wrap(g.track - 1, TRACKS.length)
    })
    p.button(x + pw - 52, 108, 36, 38, { icon: 'next' }, () => {
      g.track = wrap(g.track + 1, TRACKS.length)
    })
    p.title(track.name, cx, 120, 27, '#fff7b7', pw - 119)
    p.box(cx - 73, 146, 146, 26, ink)
    for (let i = 0; i < TRACKS.length; i++)
      p.fill(cx - 65 + i * 7, 163 - i * 3, 6, 5 + i * 3, i <= g.track ? cyan : blue)
    p.text(track.difficulty, cx - 20, 160, 11, paper)
    p.icon('spark', cx + 12, 159, 24)
    p.text('×' + reward(g.track), cx + 25, 160, 14, gold, 'left')
    p.fill(x + 16, 183, pw - 32, 2, blue)
    hangar(p, g, x, pw, b)
  }
  private help(p: Paint) {
    const x = (p.port.width + p.port.left - p.port.right) / 2
    p.panel(x - 234, 61, 468, 267)
    const tiles: [Icon, string][] = [
      ['up', '按住升，松开降'],
      ['bubble', '撞泡寻宝'],
      ['gate', '进门带走宝物'],
      ['rune', '集三枚 · 越准越远'],
      ['dragon', '随机龙骑'],
      ['rush', '满能量点大招'],
      ['discard', '双击丢弃'],
      ['vault', '展出赚火花'],
      ['pack', '每 ' + rule('pack') + ' m 送一包'],
    ]
    tiles.forEach(([icon, detail], i) => {
      const u = x + ((i % 3) - 1) * 146,
        v = 101 + Math.floor(i / 3) * 81
      p.icon(icon, u, v, 44)
      p.text(detail, u, v + 29, 14)
    })
  }
}
