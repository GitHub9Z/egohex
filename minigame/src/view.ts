import type { CanvasFactory } from '@/components/star-beast/canvas'
import { PARTS } from '@/lib/jetSets'
import { ability, type Trait } from '@/lib/miniPerks'
import { equippedLook } from '@/lib/miniGame'
import { albumSet } from '@/lib/miniAlbum'
import { cardById } from '@/lib/starBeast'
import { TRACKS, HZ, START_POWER, type Starter } from '@/lib/jetRun'
import { RIDES } from '@/lib/jetMounts'
import { construction } from './port'
import { wardrobe } from './wardrobe'
import { treasure, TREASURE_IDS, vaultYield } from '@/lib/treasures'
import { cockpit, interruption } from './cockpit'
import type { Game, Screen } from './game'
import { HEIGHT, type Viewport } from './host'
import { sprites, type Icon } from './icons'
import { Paint, blue, cyan, gold, ink, lavender, logo, paper } from './paint'
import { sparks } from './profile'
import { AlbumView } from './album'
import { AlbumArt, tint } from './foil'
import { landscape } from '@/components/star-beast/landscapes'
import { World } from './world'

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
const starters: Starter[] = ['rush', 'magnet', 'double']
const wrap = (index: number, n: number) => (index + n) % n
const pad = (n: number) => String(n).padStart(2, '0')

export class View {
  private world: World
  private album: AlbumView
  private art: AlbumArt
  private sprite: ReturnType<typeof sprites>
  private hits: Paint['hits'] = []
  private rendered?: Screen
  constructor(
    private g: Game,
    private createCanvas: CanvasFactory,
  ) {
    this.sprite = sprites(createCanvas)
    this.art = new AlbumArt(createCanvas)
    this.album = new AlbumView(g, this.art)
    this.world = new World(createCanvas)
  }
  move(id: number, x: number) {
    this.album.move(id, x)
  }
  release(id?: number) {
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
    return this.album.press(x, y, id)
  }
  render(port: Viewport) {
    const p = new Paint(port, this.sprite)
    const g = this.g
    const { width: w, ctx } = port
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, w, HEIGHT)
    ctx.clip()
    switch (g.screen) {
      case 'flight':
      case 'gate':
      case 'paused':
      case 'fall':
      case 'result':
        this.world.flight(p, g)
        cockpit(p, g)
        if (g.screen !== 'flight') {
          p.hits.length = 0
          if (g.screen !== 'fall') interruption(p, g)
        }
        break
      default:
        this.world.sky(p, g)
        if (['packs', 'album', 'scenes', 'parts', 'shop', 'reveal'].includes(g.screen)) this.album.render(p)
        else if (g.screen === 'home') this.home(p)
        else if (g.screen === 'login') this.login(p)
        else if (g.screen === 'privacy') this.privacy(p)
        else if (g.screen === 'sync') this.sync(p)
        else {
          p.fill(0, 0, w, HEIGHT, '#090b2c82')
          this.header(p)
          if (g.screen === 'port') construction(p, g, this.createCanvas)
          else if (g.screen === 'vault') this.vault(p)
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
    p.text('云存档 · 航线榜', cx + 17, 101, 18, gold)
    p.text('用微信账号同步进度', cx, 137, 14, paper)
    p.text('航线榜 · 好友榜自愿加入', cx, 160, 13, lavender)
    p.button(x + 21, 186, panelWidth - 42, 48, '微信登录', () => g.login(), cyan, 19)
    p.button(x + 21, 249, panelWidth - 42, 34, '本机试玩', () => g.local(), blue)
    p.button(hero - 54, 298, 108, 30, '隐私指引', () => g.show('privacy'), blue, 13)
    if (g.problem) {
      p.box(cx - panelWidth / 2, 311, panelWidth, 26, ink)
      p.text(g.problem, cx, 324, 13, gold, 'center', panelWidth - 12)
    }
  }
  private privacy(p: Paint) {
    const g = this.g
    const x = (p.port.width + p.port.left - p.port.right) / 2
    p.panel(x - 211, 53, 422, 260)
    p.text('小喷友 · 隐私指引', x, 87, 20, gold)
    const rows = [
      '微信登录后，用账号标识保存游戏进度。',
      '飞行记录用于核验成绩、访客人数和奖励。',
      '航线榜和共享航站展示飞行员编号、纪录或建筑。',
      '加入好友榜后，向同玩好友展示昵称、纪录和造型。',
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
        () => api.showContract(() => g.message('请在微信设置中查看隐私指引')),
        cyan,
      )
  }
  private sync(p: Paint) {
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
    const g = this.g,
      board = g.online!.friends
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
      p.text('微信昵称、各航线纪录、最稀有套装、龙骑和背景', x, 198, 14, lavender, 'center', w - 20)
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
    const g = this.g
    const x = (p.port.width + p.port.left - p.port.right) / 2
    p.panel(x - 206, 61, 412, 264)
    p.icon('trophy', x - 167, 90, 34)
    p.text(TRACKS[g.track].name, x - 139, 91, 18, gold, 'left')
    p.text('TOP 5', x + 52, 91, 16, gold, 'right')
    p.button(x + 66, 75, 118, 30, '好友榜', () => g.openFriends(), cyan, 14)
    if (!g.leaders.length) p.text('还没有纪录，抢下第一名', x, 188, 16, paper)
    g.leaders.forEach(({ pilot, meters }, i) => {
      const y = 126 + i * 33
      const mine = pilot === g.online?.pilot
      p.box(x - 185, y - 14, 370, 28, mine ? blue : ink)
      p.text(pad(i + 1), x - 158, y, 15, i === 0 ? gold : lavender)
      p.text(mine ? '我' : '#' + pilot, x - 120, y, 15, mine ? cyan : paper, 'left')
      p.text(meters + ' m', x + 168, y, 16, mine ? cyan : paper, 'right')
    })
    p.fill(x - 180, 279, 360, 2, blue)
    p.text('我  #' + g.online!.pilot, x - 168, 301, 14, cyan, 'left')
    p.text(g.profile.best[g.track] + ' m', x + 168, 301, 15, cyan, 'right')
  }
  private balance(p: Paint, x: number) {
    p.box(x, 12, 122, 34, ink)
    p.icon('spark', x + 19, 29, 28)
    p.text(sparks(this.g.profile.units), x + 38, 30, 16, gold, 'left', 77)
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
          : g.screen === 'vault'
            ? '展示柜'
            : g.screen === 'help'
              ? '玩法'
              : g.screen === 'dragons'
                ? '龙骑'
                : '换装'
    const middle = (left + 200 + w - p.port.capsule) / 2
    p.text('小喷友', middle - 10, 29, 16, gold, 'right')
    p.fill(middle, 22, 2, 14, lavender)
    p.text(title, middle + 12, 29, 16, paper, 'left')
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
    if (g.online) {
      const badge = g.connected ? { icon: 'trophy' as const, text: '航线榜' } : '试玩 · 登录'
      const bw = Math.min(100, w - p.port.capsule - left - 249)
      p.button(
        left + 244,
        13,
        bw,
        31,
        badge,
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
    this.world.hero(p, g, center + 36 * radius, 232, 1.35 * radius, RIDES[2])
    const look = equippedLook(g.profile)
    let launch = 0
    const step = Math.min(104, (x - left - 14) / 3)
    PARTS.forEach((slot, i) => {
      const card = cardById(slot + '-' + look[slot])!
      const stat = ability(card)
      if (!stat) return
      if (stat.key === 'launch') launch = stat.value / HZ
      const u = center + (i - 1) * step
      p.box(u - step / 2 + 2, 143, step - 4, 24, ink)
      p.icon(statIcon[stat.key], u - step / 2 + 16, 155, 22)
      p.text(stat.amount, u + 10, 156, 13, tint[card.tier], 'center', step - 33)
      p.zone(u - step / 2, 139, step, 33, () => {
        const { worn } = g.profile.album
        if (worn) g.viewSet(albumSet(worn))
        else {
          g.outfit = g.profile.equipped
          g.show('closet')
        }
      })
    })
    const size = Math.min(62, (x - left - 46) / 5)
    const shortcuts = ['closet', 'dragons', 'packs', 'vault', 'port'] as const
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
          g.outfit = g.profile.equipped
          if (screen === 'vault') {
            const first = TREASURE_IDS.findIndex((id) => g.profile.vault.stock[id])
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
    p.text(g.profile.best[g.track] + ' m', x + pw - 17, 82, 14, paper, 'right', 64)
    if (g.connected) p.zone(x + pw - 114, 65, 109, 38, () => g.ranking())
    p.button(x + 16, 108, 36, 38, { icon: 'back' }, () => {
      g.track = wrap(g.track - 1, TRACKS.length)
    })
    p.button(x + pw - 52, 108, 36, 38, { icon: 'next' }, () => {
      g.track = wrap(g.track + 1, TRACKS.length)
    })
    p.text(track.name, cx + 1, 125, 24, ink, 'center', pw - 118)
    p.text(track.name, cx, 122, 24, paper, 'center', pw - 118)
    p.box(cx - 73, 146, 146, 26, ink)
    for (let i = 0; i < TRACKS.length; i++)
      p.fill(cx - 65 + i * 7, 163 - i * 3, 6, 5 + i * 3, i <= g.track ? cyan : blue)
    p.text(track.difficulty, cx - 20, 160, 11, paper)
    p.icon('spark', cx + 12, 159, 24)
    p.text('×' + track.rate, cx + 25, 160, 14, gold, 'left')
    p.fill(x + 16, 183, pw - 32, 2, blue)
    const sw = (pw - 46) / 3
    starters.forEach((power, i) => {
      const selected = power === g.starter
      const tx = x + 16 + i * (sw + 7)
      p.button(
        tx,
        202,
        sw,
        45,
        { icon: power },
        () => {
          g.starter = power
        },
        selected ? cyan : blue,
      )
      if (selected) {
        p.box(tx + sw - 31, 195, 37, 17, ink, 3)
        p.text(START_POWER[power] + launch + 's', tx + sw - 13, 204, 11, launch ? gold : cyan)
      }
    })
    p.button(x + 16, b - 72, pw - 32, 49, { icon: 'play', text: '起飞' }, () => g.start(), gold, 21)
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
      ['pack', '每 200 m 送一包'],
    ]
    tiles.forEach(([icon, detail], i) => {
      const u = x + ((i % 3) - 1) * 146,
        v = 101 + Math.floor(i / 3) * 81
      p.icon(icon, u, v, 44)
      p.text(detail, u, v + 29, 14)
    })
  }
  private vault(p: Paint) {
    const g = this.g,
      { width: w, left, right } = p.port
    const x = (w + left - right) / 2
    const v = g.profile.vault
    const income = vaultYield(v, g.now)
    p.panel(x - 234, 61, 468, 267)
    p.icon('spark', x - 199, 94, 31)
    p.text('+' + sparks(income.daily) + '/天', x - 176, 96, 14, gold, 'left', 99)
    for (let i = 0; i < 3; i++) {
      const id = v.shelf[i],
        at = x - 54 + i * 44
      p.box(at - 20, 76, 40, 40, ink)
      if (id) p.relic(id, at, 96, 2)
      else p.text('+', at, 96, 18, blue)
    }
    p.button(
      x + 83,
      77,
      134,
      35,
      { icon: 'spark', text: '领取 ' + sparks(income.units) },
      () => g.updateVault({ action: 'claim' }),
      income.units ? gold : blue,
      14,
    )
    p.fill(x - 216, 128, 432, 2, blue)
    TREASURE_IDS.forEach((id, i) => {
      const tx = x - 215 + (i % 5) * 46,
        ty = 144 + Math.floor(i / 5) * 56
      const owned = v.stock[id] ?? 0
      const color = treasure(id).color
      p.box(tx, ty, 41, 50, i === g.relic ? color : ink)
      p.box(tx + 2, ty + 2, 37, 46, i === g.relic ? blue : ink)
      if (!owned) p.ctx.globalAlpha = 0.38
      p.relic(id, tx + 21, ty + 19, 1.75)
      p.ctx.globalAlpha = 1
      p.text(
        v.shelf.includes(id) ? '展出' : owned ? '×' + owned : '—',
        tx + 21,
        ty + 41,
        11,
        owned ? color : lavender,
      )
      p.zone(tx, ty, 43, 52, () => {
        g.relic = i
      })
    })
    const id = TREASURE_IDS[g.relic],
      item = treasure(id)
    const active = v.shelf.includes(id),
      owned = v.stock[id] ?? 0
    p.text(item.name, x + 117, 162, 20, item.color)
    p.icon('spark', x + 80, 190, 23)
    p.text('+' + sparks(item.daily) + '/天', x + 129, 191, 14, gold)
    if (owned) {
      p.button(
        x + 38,
        216,
        162,
        36,
        active ? '取下' : '展出',
        () => g.updateVault({ action: active ? 'remove' : 'display', id }),
        cyan,
      )
      p.button(x + 38, 266, 162, 36, '卖出 +' + sparks(item.price), () =>
        g.updateVault({ action: 'sell', id }),
      )
    } else {
      p.icon('lock', x + 117, 247, 52)
    }
  }
}
