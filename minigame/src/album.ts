import { rule, currentBalance } from '@/lib/miniBalance'
import { landscape } from '@/components/star-beast/landscapes'
import { PARTS, rankedParts, setLook, combinationKey, type JetSet } from '@/lib/jetSets'
import { RIDES, rideById } from '@/lib/jetMounts'
import { ability } from '@/lib/miniPerks'
import { sparks } from '@/lib/miniGame'
import {
  nextPackDistance,
  odds,
  scenes,
  sceneGoal,
  sceneOpen,
  tradeRates,
  owned as owns,
  SHOP_PAGE,
} from '@/lib/miniAlbum'
import { cardById, SLOT_NAME, STARTER, wear } from '@/lib/starBeast'
import { PACKS, packById, packOdds, packPity, packPrice } from '@/lib/miniPacks'
import type { Game } from './game'
import { blue, cyan, gold, ink, lavender, night, paper, type Paint } from './paint'
import { AlbumArt, nightSky, rank, tint } from './foil'

declare const MINI_WEB: boolean

const tabs = ['packs', 'album', 'scenes', 'parts', 'shop', 'supplies'] as const
const labels = ['开包', '套装', '背景', '部件', '商店', '道具']
const perPage = SHOP_PAGE
function layout(p: Paint) {
  const { left, width, right } = p.port
  const cx = (left + width - right) / 2,
    span = Math.min(width - left - right - 26, 710)
  return { cx, span, l: cx - span / 2, r: cx + span / 2 }
}
let parts: ReturnType<typeof rankedParts> = []
let rankedAt = -1

export class AlbumView {
  private grip?: { id: number; x: number }
  private zone?: { x: number; y: number }
  private pull = 0
  private lastCollection?: JetSet[]
  private found = new Set<string>()
  constructor(
    private g: Game,
    private art: AlbumArt,
  ) {}
  press(x: number, y: number, id: number) {
    if (
      this.g.screen !== 'packs' ||
      !this.zone ||
      !this.g.packs ||
      Math.abs(x - this.zone.x) > 89 ||
      Math.abs(y - this.zone.y) > 117
    )
      return false
    this.grip = { id, x }
    return true
  }
  move(id: number, x: number) {
    if (!this.grip || id !== this.grip.id || this.g.screen !== 'packs' || !this.g.accepting) return
    this.pull = Math.min(1, Math.max(-1, (x - this.grip.x) / 103))
    if (Math.abs(this.pull) > 0.75) {
      this.g.open(1, this.pull)
      this.release()
    }
  }
  release(id?: number) {
    if (id === undefined || this.grip?.id === id) {
      this.grip = undefined
      this.pull = 0
    }
  }
  render(p: Paint) {
    const g = this.g,
      { cx, span, l } = layout(p)
    this.zone = undefined
    nightSky(p, g.elapsed)
    p.title('小喷友', MINI_WEB ? l + 12 : l + 78, 25, 16, gold)
    if (g.screen === 'reveal') {
      this.reveal(p)
      return
    }
    const right = p.port.width - p.port.capsule - 8
    p.button(MINI_WEB ? right - 43 : l, 10, 43, 32, { icon: 'back' }, () => g.show('home'))
    const tw = MINI_WEB
      ? Math.min(84, (right - 43 - 8 - (l + 84)) / tabs.length)
      : Math.min(88, (right - l - 111) / tabs.length)
    const x = MINI_WEB
      ? right - 43 - 8 - tabs.length * tw
      : Math.max(l + 111, Math.min(right - tabs.length * tw, cx - (tabs.length * tw) / 2))
    tabs.forEach((tab, i) => {
      p.button(
        x + i * tw,
        10,
        tw - 7,
        31,
        labels[i],
        () => {
          if (tab === 'shop') return g.visitShop()
          g.show(tab)
          if (tab === 'scenes')
            g.selection = Math.max(
              0,
              scenes.findIndex((c) => c.skin === g.profile.album.scene),
            )
        },
        g.screen === tab ? cyan : blue,
      )
    })
    if (g.screen === 'packs') {
      const pack = packById(g.pack),
        rates = packOdds(g.pack),
        w = Math.min(333, span * 0.52),
        x = cx + span * 0.209,
        y = 192
      this.zone = { x: cx - span * 0.278, y }
      this.art.draw(p, this.zone.x, y, g.elapsed, this.pull, 0, undefined, g.pack)
      if (g.packs) p.text('横划撕开', this.zone.x, 317, 13, paper)
      p.panel(x - w / 2, 65, w, 259, '#11183bed', '#44559c')
      p.icon('pack', x - 67, 96, 38)
      p.title(pack.name, x - 43, 97, 20, paper, w - 68, 'left')
      const margin = w / 2 - 17,
        available = g.packs,
        pity = packPity()
      p.text('可开  ' + available + ' 包', x - margin, 135, 14, gold, 'left', margin - 10)
      if (pack.free) {
        const remaining = nextPackDistance(g.profile.album)
        p.text('再飞 ' + remaining + ' m', x + margin, 135, 13, lavender, 'right', margin)
        p.fill(x - margin, 151, margin * 2, 7, ink)
        p.fill(x - margin, 151, margin * 2 * Math.max(0, 1 - remaining / rule('pack')), 7, cyan)
      } else {
        p.text('售价 ' + packPrice(g.pack) + ' 火花', x + margin, 135, 13, cyan, 'right', margin)
        p.fill(x - margin, 151, margin * 2, 7, ink)
        p.fill(
          x - margin,
          151,
          margin * 2 * Math.min(1, (g.profile.album.srPity ?? 0) / pity.sr),
          7,
          gold,
        )
      }
      p.text(pack.free ? '初始概率' : 'SR 保底进度', x, 166, 11, lavender)
      ;(['R', 'SR', 'SSR'] as const).forEach((tier, i) => {
        const xx = x + ((i - 1) * (w - 25)) / 3
        rank(p, tier, xx, 181, 1.4)
        p.text(rates[tier] + '%', xx, 210, 13, tint[tier])
      })
      p.text('额外龙骑皮肤 ' + rule('rideChance') + '% · 集齐后停止', x, 232, 12, lavender, 'center', w - 26)
      if (available) {
        p.button(x - margin, 254, margin - 4, 41, '开一包', () => g.open(1), gold, 16)
        p.button(x + 4, 254, margin - 4, 41, '开十包', () => g.open(10), available >= 10 ? cyan : blue, 16)
      } else if (pack.free)
        p.button(
          x - margin,
          254,
          margin * 2,
          41,
          { icon: 'play', text: '去飞行' },
          () => g.show('home'),
          gold,
          16,
        )
      else
        p.button(
          x - margin,
          254,
          margin * 2,
          41,
          '购买 · ' + packPrice(g.pack) + ' 火花',
          () => g.buyPack(g.pack),
          gold,
          16,
        )
      p.text(pack.free ? '每 ' + rule('pack') + ' m 送一包 · 不消耗火花' : '购买后库存 +1 · 概率公开', x, 312, 11, lavender)
      const gap = 4,
        width = (span - gap * (PACKS.length - 1)) / PACKS.length
      PACKS.forEach((meta, i) => {
        const active = g.pack === meta.id
        p.button(
          l + i * (width + gap),
          330,
          width,
          24,
          meta.short,
          () => g.selectPack(meta.id),
          active ? (meta.free ? gold : cyan) : blue,
          11,
        )
      })
      return
    }
    this.gallery(p)
    const order = g.confirmOrder
    if (order) {
      p.hits.length = 0
      p.fill(0, 0, p.port.width, 360, '#040620c9')
      const item = order.item,
        sell = order.kind === 'sell',
        rate = tradeRates[item.tier]
      p.title('小喷友', l + 78, 25, 16, gold)
      p.panel(cx - 175, 56, 350, 250, night, tint[item.tier])
      this.art.portrait(p, setLook(item), cx, 122, 109)
      rank(p, item.tier, cx - 120, 77, 1.8)
      p.text('余额 ' + sparks(g.profile.units), cx + 152, 87, 13, gold, 'right', 108)
      p.text(
        sell
          ? '回收 #' + item.id + '  +' + rate.sell + ' 火花'
          : '购买 #' + item.id + '  −' + rate.buy + ' 火花',
        cx,
        192,
        18,
        paper,
      )
      p.text(
        sell ? '退出奖池 · 商店购回需 ' + rate.buy + ' 火花' : '固定款式 · 仅限本人使用',
        cx,
        221,
        13,
        lavender,
      )
      p.button(cx - 150, 248, 139, 38, '取消', () => {
        g.confirmOrder = undefined
      })
      p.button(cx + 11, 248, 139, 38, sell ? '确认回收' : '确认购买', () => g.order(), gold)
    }
  }
  private tile(p: Paint, item: JetSet, x: number, y: number, w: number, h: number, selected = false) {
    const color = tint[item.tier]
    p.box(x, y, w, h, selected ? paper : color, 4)
    p.box(x + 2, y + 2, w - 4, h - 4, selected ? blue : ink, 3)
    p.box(x + 4, y + 4, w - 8, h - 8, color + (selected ? '44' : '1e'))
    this.art.portrait(p, setLook(item), x + w / 2, y + h * 0.46, Math.min(w * 1.04, h * 0.74))
    rank(p, item.tier, x + 18, y + 4, 1)
    p.text(
      this.g.screen === 'shop'
        ? owns(this.g.profile.album, combinationKey(item.parts))
          ? '已拥有'
          : tradeRates[item.tier].buy + ' 火花'
        : '#' + item.id,
      x + w / 2,
      y + h - 10,
      11,
      color,
      'center',
      w - 5,
    )
    if (this.g.profile.album.worn === combinationKey(item.parts)) p.icon('check', x + w - 12, y + 11, 19)
  }
  private gallery(p: Paint) {
    const g = this.g,
      { l, r, cx, span } = layout(p),
      a = g.profile.album
    const scene = g.screen === 'scenes',
      part = g.screen === 'parts'
    const shop = g.screen === 'shop'
    const list = shop ? g.shopItems : g.collection
    const filter = cardById(g.shopFilter)
    const restricted = shop && !!g.shopFilter
    if (this.lastCollection !== list) {
      this.found = new Set(list.flatMap((item) => PARTS.map((slot) => slot + '-' + item.parts[slot])))
      this.lastCollection = list
    }
    if (part && rankedAt !== currentBalance().revision) {
      parts = rankedParts(odds).filter((row) => row.card.tier !== 'N')
      rankedAt = currentBalance().revision
    }
    const n = scene ? scenes.length : part ? parts.length : list.length
    if (!n) {
      this.art.draw(p, cx - 115, 192, g.elapsed, 0, 0, undefined, g.pack)
      p.text(
        restricted ? (filter ? filter.name : '暂无回收') : shop ? '商店待上新' : '还没有套装',
        cx + 92,
        140,
        20,
        paper,
      )
      if (shop) p.text(filter ? '暂时没有含此部件的套装' : '回收后，官方上架同款', cx + 92, 177, 13, lavender)
      p.button(
        cx + 24,
        207,
        136,
        43,
        restricted ? '全部款式' : shop ? '我的套装' : '去开包',
        () => (restricted ? g.visitShop() : g.show(shop ? 'album' : 'packs')),
        gold,
      )
      if (!shop) p.button(cx + 24, 267, 136, 36, '逛商店', () => g.visitShop(), cyan, 14)
      return
    }
    const index = Math.min(n - 1, g.selection),
      page = shop ? g.shopIndex : Math.floor(index / perPage)
    const w = Math.floor((span * 0.56) / 4),
      detail = r - l - 4 * w - 15,
      x = r - detail / 2
    const pages = Math.ceil((shop ? g.shopTotal : n) / perPage)
    for (let j = 0; j < perPage; j++) {
      const i = shop ? j : page * perPage + j
      if (i >= n) break
      const tx = l + (j % 4) * w,
        ty = 68 + Math.floor(j / 4) * 107,
        selected = i === index
      if (!part && !scene) this.tile(p, list[i], tx, ty, w - 7, 99, selected)
      else {
        const card = scene ? scenes[i] : parts[i].card,
          color = tint[card.tier]
        const owned = scene ? sceneOpen(a, i) : this.found.has(card.id)
        p.box(tx, ty, w - 7, 99, selected ? cyan : blue)
        p.box(tx + 2, ty + 2, w - 11, 95, selected ? blue : night)
        if (card.slot === 'scene')
          p.ctx.drawImage(landscape(card.skin, this.art.create), tx + 4, ty + 21, w - 15, 52)
        else
          this.art.portrait(p, wear(STARTER, card), tx + (w - 7) / 2, ty + 48, Math.min(70, w - 8), card.slot)
        rank(p, card.tier, tx + 17, ty + 5, 1)
        if (!owned) p.icon('lock', tx + w - 20, ty + 12, 21)
        else if (scene && a.scene === card.skin) p.icon('check', tx + w - 19, ty + 12, 21)
        p.text(card.name, tx + (w - 7) / 2, ty + 86, 11, color, 'center', w - 13)
      }
      p.zone(tx, ty, w - 7, 99, () => {
        g.selection = i
      })
    }
    p.button(l, 290, 46, 35, { icon: 'back' }, () => {
      if (shop) return g.visitShop((page + pages - 1) % pages, g.shopFilter)
      g.selection = ((page + pages - 1) % pages) * perPage
    })
    if (shop) {
      const space = 4 * w - 114
      p.text(page + 1 + ' / ' + pages, l + 56 + space * 0.21, 309, 13, paper, 'center', space * 0.39)
      p.button(
        l + 57 + space * 0.45,
        292,
        space * 0.55,
        30,
        restricted ? (filter ? filter.name + ' ×' : '全部款式') : '我的回收',
        () => g.visitShop(0, restricted ? '' : 'mine'),
        restricted ? cyan : blue,
        12,
      )
    } else p.text(page + 1 + '  /  ' + pages, l + w * 2 - 4, 309, 15, paper)
    p.button(l + w * 4 - 53, 290, 46, 35, { icon: 'next' }, () => {
      if (shop) return g.visitShop((page + 1) % pages, g.shopFilter)
      g.selection = ((page + 1) % pages) * perPage
    })
    const start = x - detail / 2,
      inner = detail - 28
    p.panel(start, 66, detail, 259)
    if (scene) {
      const card = scenes[index],
        goal = sceneGoal(index)
      const sw = Math.min(detail - 22, 242)
      p.ctx.drawImage(landscape(card.skin, this.art.create), x - sw / 2, 146 - sw * 0.28125, sw, sw * 0.5625)
      p.text(card.name, x, 238, 19, tint[card.tier])
      if (a.scene === card.skin) p.button(start + 14, 266, inner, 40, '改为跟随航线', () => g.scene(-1))
      else if (!sceneOpen(a, index)) p.text('再飞 ' + (goal - a.meters) + ' m', x, 286, 15, lavender)
      else p.button(start + 14, 266, inner, 40, '设为背景', () => g.scene(index), cyan)
    } else if (part) {
      const { card, rank: order, chance } = parts[index]
      const owned = this.found.has(card.id)
      rank(p, card.tier, x, 81, 2)
      if (card.slot === 'back') this.art.testFire(p, wear(STARTER, card), x, 145, inner, g.elapsed, true)
      else this.art.portrait(p, wear(STARTER, card), x, 147, 81, card.slot)
      p.text(card.name, x, 196, 17, tint[card.tier])
      p.text(SLOT_NAME[card.slot] + '  /  排名 ' + order, x, 217, 12, paper)
      p.text('初始概率 ' + chance.toFixed(3) + '%', x, 237, 12, lavender)
      p.text(ability(card, true)?.label ?? '基础款', x, 258, 14, owned ? cyan : gold)
      p.button(start + 14, 279, inner, 32, '商店找同款', () => g.visitShop(0, card.id), blue, 13)
    } else this.detail(p, list[index], x, inner)
  }
  private detail(p: Paint, item: JetSet, x: number, w: number) {
    const g = this.g
    const single = g.screen === 'reveal'
    const shop = g.screen === 'shop'
    if (!single) this.art.testFire(p, setLook(item), x, 129, w, g.elapsed)
    if (!single && !shop)
      p.text('价值 ' + tradeRates[item.tier].buy, x + w / 2, 110, 12, gold, 'right', w * 0.31)
    if (shop) p.text('#' + item.id, x + w / 2, 109, 11, lavender, 'right', w * 0.35)
    rank(p, item.tier, x - w * 0.34, 76, 1.5)
    p.text(
      shop ? '余额 ' + sparks(g.profile.units) : '#' + item.id,
      x + w / 2,
      85,
      13,
      tint[item.tier],
      'right',
      w * 0.56,
    )
    PARTS.forEach((slot, i) => {
      const c = cardById(slot + '-' + item.parts[slot])!,
        y = single ? 135 + i * 44 : 191 + i * 26
      if (single) {
        p.box(x - w / 2, y - 19, w, 38, ink)
        this.art.portrait(p, setLook(item), x - w / 2 + 24, y, 41, slot)
        p.text(c.name, x - w / 2 + 51, y - 7, 13, tint[c.tier], 'left', w - 102)
        p.text(ability(c, true)?.label ?? '', x - w / 2 + 51, y + 8, 11, paper, 'left', w - 97)
        rank(p, c.tier, x + w / 2 - 24, y - 7, 1.3)
        return
      }
      p.text(c.name, x - w / 2, y, 12, tint[c.tier], 'left', w * 0.41)
      p.text(ability(c, true)?.label ?? '', x + w / 2, y, 12, paper, 'right', w * 0.56)
    })
    const key = combinationKey(item.parts)
    if (shop) {
      if (owns(g.profile.album, key)) p.text('已拥有', x, 289, 16, cyan)
      else
        p.button(
          x - w / 2,
          268,
          w,
          40,
          { icon: 'spark', text: tradeRates[item.tier].buy + ' 购买' },
          () => {
            g.confirmOrder = { kind: 'buy', item }
          },
          gold,
          15,
        )
    } else if (g.profile.album.worn === key) {
      p.text('穿戴中', x - w * 0.27, 289, 14, cyan)
      p.button(x - 0.02 * w, 268, 0.52 * w, 40, '换下', () => g.removeSet(), blue, 14)
    } else if (single) p.button(x - w / 2, 268, w, 40, '穿戴', () => g.wear(item), cyan, 16)
    else {
      p.button(
        x - w / 2,
        268,
        w * 0.55 - 5,
        40,
        '回收 +' + tradeRates[item.tier].sell,
        () => {
          g.confirmOrder = { kind: 'sell', item }
        },
        blue,
        13,
      )
      p.button(x + w * 0.05 + 5, 268, w * 0.45 - 5, 40, '穿戴', () => g.wear(item), cyan, 15)
    }
  }
  private spread(p: Paint, items: JetSet[], progress: number) {
    const { span, cx } = layout(p)
    const w = Math.min(105, span / 5)
    items.forEach((item, i) => {
      const x = cx + ((i % 5) - 2.5) * w + 4,
        y = 56 + Math.floor(i / 5) * 111
      const t = Math.min(1, Math.max(0, (progress - 0.039 * i) / 0.64))
      if (!t) return
      const u = 1 - (1 - t) ** 3
      const c = p.ctx
      c.save()
      c.translate(cx + (x + (w - 8) / 2 - cx) * u, 180 + (y + 51 - 180) * u)
      c.scale(u, u)
      c.translate(-x - (w - 8) / 2, -y - 51)
      this.tile(p, item, x, y, w - 8, 103)
      c.restore()
      if (progress === 1) p.zone(x, y, w - 8, 103, () => this.g.viewSet(item))
    })
  }
  private reveal(p: Paint) {
    const g = this.g,
      { cx, l, span } = layout(p)
    const result = g.opened,
      first = result[0]
    if (!result.length) return
    const complete = g.revealComplete
    const bonus = g.bonusRides
    const heading = complete
      ? bonus.length
        ? '龙骑皮肤  +' + bonus.length + '  ' + rideById(bonus[0])?.name
        : '套装已收集'
      : result.length === 1
        ? '点击卡背翻开'
        : '点击卡背翻开 · ' + g.flipped.filter(Boolean).length + '/' + result.length
    p.title(heading, cx, 26, 18, gold, Math.min(span - 222, 2 * (p.port.width - p.port.capsule - cx - 6)))
    if (complete && bonus.length)
      p.zone(cx - 100, 5, 200, 41, () => {
        g.dragon = RIDES.findIndex((r) => r.id === bonus[0])
        g.show('dragons')
      })
    p.button(MINI_WEB ? p.port.width - p.port.capsule - 8 - 44 : l, 10, 44, 31, { icon: 'back' }, () => g.show('packs'))

    if (!complete) {
      if (result.length === 1) {
        const w = 168,
          y = 174
        this.art.drawBack(p, cx, y, w, first.tier)
        p.text('点击卡背翻开', cx, 326, 13, lavender)
        p.zone(0, 48, p.port.width, 280, () => g.flip(0))
      } else {
        const cell = Math.min(105, span / 5),
          cardW = Math.min(80, cell - 16),
          h = cardW * 1.38
        result.forEach((item, i) => {
          const x = cx + ((i % 5) - 2.5) * cell + 4 + (cell - 8) / 2,
            y = 56 + Math.floor(i / 5) * 111 + 51
          if (g.flipped[i]) {
            this.tile(p, item, x - cardW / 2, y - h / 2, cardW, h)
            p.zone(x - cardW / 2, y - h / 2, cardW, h, () => g.viewSet(item))
          } else {
            this.art.drawBack(p, x, y, cardW, item.tier)
            p.zone(x - cardW / 2, y - h / 2, cardW, h, () => g.flip(i))
          }
        })
        p.text('点击卡背逐张翻开', cx, 332, 12, lavender)
      }
      return
    }

    if (result.length === 1) {
      const x = cx + span * 0.198,
        w = Math.min(267, span * 0.456)
      this.art.draw(p, cx - span * 0.26, 187, g.elapsed, 0, 1, first, g.openedPack)
      p.panel(x - w / 2, 60, w, 260, night, tint[first.tier])
      this.detail(p, first, x, w - 30)
      p.button(cx - span * 0.26 - 87, 316, 80, 28, '套装', () => g.viewSet(first), blue, 13)
      p.button(
        cx - span * 0.26 + 6,
        316,
        80,
        28,
        g.packs ? '再开一包' : '返回',
        () => (g.packs ? g.open(1) : g.show('home')),
        g.packs ? gold : blue,
        13,
      )
    } else {
      this.spread(p, result, 1)
      p.button(cx - 157, 290, 145, 36, '查看套装', () => g.show('album'))
      p.button(
        cx + 12,
        290,
        145,
        36,
        g.packs >= 10 ? '再开十包' : '完成',
        () => (g.packs >= 10 ? g.open(10) : g.show('home')),
        gold,
      )
    }
  }
}
