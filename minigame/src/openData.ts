// This bundle only runs in WeChat's isolated open data context. It draws
// directly onto the shared display and never transmits friend records.
import { landscape } from '@/components/star-beast/landscapes'
import { pilotArt } from '@/components/star-beast/pilotArt'
import { newRun } from '@/lib/jetRun'
import { rideById } from '@/lib/jetMounts'
import { cardById, RARITIES, partName, type Rarity } from '@/lib/starBeast'
import { pieceTiers, friendKey, readShowcase, type BoardMessage, type Showcase } from './showcase'
import { setId } from '@/lib/miniAlbum'
import { level } from '@/lib/miniPerks'
import { Paint, ink, blue, cyan, lavender, paper, gold, night } from './paint'
import { showStations } from './station'
import { sprites } from './icons'
import { rank, tint } from './foil'
import { registerFonts, type FontHost } from './type'
import type { Viewport } from './host'

type Friend = {
  nickname?: string
  nickName?: string
  openid?: string
  openId?: string
  KVDataList?: { key: string; value: string }[]
}
declare const wx: FontHost & {
  getSharedCanvas(): HTMLCanvasElement
  createCanvas(): HTMLCanvasElement
  getFriendCloudStorage(o: { keyList: string[]; success(res: { data: Friend[] }): void; fail(): void }): void
  onMessage(cb: (message: BoardMessage) => void): void
}
type Row = { name: string; meters: number; style: Showcase; tier: Rarity }
const create = () => wx.createCanvas()
const canvas = wx.getSharedCanvas()
registerFonts(wx)
const ctx = canvas.getContext('2d')!
const p = new Paint({ ctx } as Viewport, sprites(create))
let rows: Row[] = [],
  selected = 0,
  request = 0
const perPage = 4
function draw(note = '') {
  ctx.save()
  ctx.scale(2, 2)
  ctx.imageSmoothingEnabled = false
  p.fill(0, 0, 560, 196, ink)
  if (note || !rows.length) {
    p.icon('trophy', 280, 72, 55)
    p.text(note || '还没有同玩好友的航线纪录', 280, 123, 17, lavender)
    ctx.restore()
    return
  }
  const start = Math.floor(selected / perPage) * perPage
  rows.slice(start, start + perPage).forEach(({ name, meters, tier }, i) => {
    const n = start + i,
      y = i * 44 + 2,
      active = n === selected
    const color = [gold, '#cfdafb', '#ff9a63'][n] ?? lavender
    p.box(1, y, 267, 40, active ? cyan : blue)
    p.box(3, y + 2, 263, 36, active ? '#29496a' : night)
    p.fill(4, y + 5, 3, 30, color)
    p.text(String(n + 1).padStart(2, '0'), 24, y + 21, 15, color, 'center', 29)
    p.text(name, 45, y + 21, 14, paper, 'left', 92)
    rank(p, tier, 157, y + 15, 1)
    p.score(meters + ' m', 256, y + 21, 15, 'distance', 74, 'right')
  })
  p.text(
    1 +
      Math.floor(start / perPage) +
      ' / ' +
      Math.ceil(rows.length / perPage) +
      '  ·  ' +
      rows.length +
      ' 人',
    134,
    186,
    12,
    lavender,
  )
  const {
    style: { look, ride, stations },
    tier,
    name,
  } = rows[selected]
  const mount = rideById(ride)!
  p.box(278, 1, 281, 194, tint[tier])
  ctx.save()
  ctx.beginPath()
  ctx.rect(281, 4, 275, 136)
  ctx.clip()
  ctx.drawImage(landscape(look.scene, create), 281, -5, 275, 155)
  p.fill(281, 4, 275, 136, '#07062a47')
  showStations(p, stations, 317, 518, 111, 0.76)
  p.box(288, 10, 103, 22, ink)
  p.text(name, 339, 21, 13, paper, 'center', 92)
  p.box(398, 10, 77, 22, ink)
  p.text('#' + setId(look), 436, 21, 12, lavender)
  p.box(497, 10, 51, 22, ink)
  rank(p, tier, 522, 14, 1.35)
  const run = newRun(1, mount.model)
  run.mounted = true
  ctx.translate(mount.model === 'drake' ? 450 : 434, 94)
  const zoom = stations?.length ? 0.92 : 1.12
  ctx.scale(zoom, zoom)
  pilotArt(ctx, look, create).pilot(run, mount, 0, 0, 31, 0, false, 31)
  ctx.restore()
  p.fill(281, 140, 275, 52, night)
  p.icon('dragon', 301, 155, 21)
  p.text(mount.name, 315, 156, 13, cyan, 'left', 104)
  p.icon('flag', 441, 155, 19)
  p.text(cardById('scene-' + look.scene)!.name, 456, 156, 13, gold, 'left', 91)
  const pieces = ['head', 'body', 'back'] as const
  pieces.forEach((slot, i) =>
    p.text(partName(look, slot), 329 + 90 * i, 179, 12, tint[pieceTiers(look)[i]], 'center', 84),
  )
  ctx.restore()
}
wx.onMessage((msg) => {
  if (msg.op === 'close') {
    request++
    rows = []
    selected = 0
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  } else if (msg.op === 'load') {
    const id = ++request
    rows = []
    selected = 0
    draw('正在读取同玩好友')
    const fail = () => {
      if (id === request) draw('好友榜暂不可用 · 请刷新')
    }
    try {
      wx.getFriendCloudStorage({
        keyList: [friendKey],
        fail,
        success: (res) => {
          if (id !== request) return
          const seen = new Set<string>()
          for (const f of res.data ?? []) {
            const key = f.openid || f.openId
            if (key && seen.has(key)) continue
            const style = readShowcase(f.KVDataList?.find((k) => k.key === friendKey)?.value ?? '')
            if (!style || !style.best[msg.track]) continue
            if (key) seen.add(key)
            const name = Array.from(f.nickname || f.nickName || '好友')
              .slice(0, 9)
              .join('')
            const tier = RARITIES[Math.max(...pieceTiers(style.look).map((t) => level[t])) - 1] ?? 'N'
            rows.push({ name, meters: style.best[msg.track], tier, style })
          }
          rows.sort((a, b) => b.meters - a.meters || a.name.localeCompare(b.name))
          draw()
        },
      })
    } catch {
      fail()
    }
  } else if (rows.length) {
    const page = Math.floor(selected / perPage)
    const count = Math.ceil(rows.length / perPage)
    if (msg.op === 'page') selected = ((page + count + msg.index) % count) * perPage
    else if (rows[page * perPage + msg.index]) selected = page * perPage + msg.index
    draw()
  }
})
