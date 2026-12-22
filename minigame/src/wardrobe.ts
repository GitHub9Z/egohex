import { landscape } from '@/components/star-beast/landscapes'
import { mountFrame } from '@/components/star-beast/mountArt'
import { TRACKS } from '@/lib/jetRun'
import { RIDES, FAMILIES, handling } from '@/lib/jetMounts'
import { ability } from '@/lib/miniPerks'
import { PARTS } from '@/lib/jetSets'
import { cardById } from '@/lib/starBeast'
import { SKILLS } from '@/lib/jetSkills'
import type { Game } from './game'
import { blue, cyan, gold, lavender, night, paper, type Paint } from './paint'
import { outfits } from './profile'
import { type AlbumArt, tint } from './foil'
import type { World } from './world'

const PAGE = 12
export function wardrobe(p: Paint, g: Game, art: AlbumArt, world: World) {
  const d = g.screen === 'dragons'
  const { width, left, right } = p.port
  const span = Math.min(726, width - left - right - 28),
    cx = (width + left - right) / 2
  const l = cx - span / 2,
    cell = Math.floor((span * 0.51) / 4),
    pw = span - 4 * cell - 10
  const x = l + 4 * cell + 10,
    center = x + pw / 2
  const index = d ? g.dragon : g.outfit,
    total = d ? RIDES.length : outfits.length
  const page = Math.floor(index / PAGE),
    pages = Math.ceil(total / PAGE)
  const pick = (i: number) => {
    if (d) g.dragon = i
    else g.outfit = i
  }
  const owned = (i: number) =>
    d ? !RIDES[i].price || g.profile.rides.includes(RIDES[i].id) : g.profile.outfits.includes(i)
  for (let j = 0; j < PAGE; j++) {
    const i = page * PAGE + j
    if (i >= total) break
    const tx = l + (j % 4) * cell,
      ty = 62 + Math.floor(j / 4) * 76
    const w = cell - 6,
      at = tx + w / 2
    const selected = i === index
    p.box(tx, ty, w, 70, selected ? cyan : blue)
    p.box(tx + 2, ty + 2, w - 4, 66, selected ? '#334483' : night)
    if (d) {
      const frame = mountFrame(RIDES[i], 7, false, false, art.create)
      const h = Math.min(48, ((w - 4) * frame.height) / frame.width)
      p.ctx.drawImage(frame, tx + 2, ty + 25 - h / 2, w - 4, h)
    } else art.portrait(p, outfits[i].look, at, ty + 26, Math.min(cell, 53))
    if (owned(i)) p.icon('check', tx + w - 9, ty + 9, 17)
    p.text(d ? RIDES[i].name : outfits[i].name, at, ty + 59, 11, selected ? cyan : paper, 'center', w - 7)
    p.zone(tx, ty, w, 70, () => pick(i))
  }
  p.button(l, 297, 46, 32, { icon: 'back' }, () => pick(((page + pages - 1) % pages) * PAGE))
  p.text(page + 1 + '  /  ' + pages, l + 2 * cell - 3, 314, 14, paper)
  p.button(l + cell * 4 - 52, 297, 46, 32, { icon: 'next' }, () => pick(((page + 1) % pages) * PAGE))
  const ride = RIDES[g.dragon],
    outfit = outfits[g.outfit]
  const skill = SKILLS[ride.model],
    color = d ? skill.color : cyan
  const c = p.ctx
  p.panel(x, 62, pw, 266, night, blue)
  c.save()
  c.beginPath()
  c.rect(x + 4, 66, pw - 8, 130)
  c.clip()
  const scene = d ? TRACKS[index % 4].scene : outfit.look.scene
  const w = Math.max(232, pw - 8)
  c.drawImage(landscape(scene, art.create), center - w / 2, 131 - (w * 9) / 32, w, (w * 9) / 16)
  p.fill(x, 66, pw, 130, '#0908264a')
  for (let i = 0; i < 16; i++) {
    const pos = (i * 91 + g.elapsed * 0.1) % (pw + 30)
    p.fill(x + pw - pos, 68 + ((i * 51) % 128), 4 + (i % 19), 1, i % 4 ? '#ffffff88' : color)
  }
  const size = Math.min(1.48, (pw - 22) / (ride.model === 'drake' ? 195 : 165))
  world.hero(
    p,
    g,
    center + (d ? size * (ride.model === 'drake' ? 27 : 15) : 0),
    d ? 151 : 127,
    d ? size : 1.78,
    ride,
    d,
  )
  c.restore()
  p.fill(x + 4, 195, pw - 8, 2, color)
  p.text(d ? ride.name : outfit.name, x + 14, 218, 17, paper, 'left', pw * 0.48)
  if (d) {
    p.text(FAMILIES[ride.model], x + pw - 14, 218, 13, lavender, 'right')
    p.text(
      handling[ride.model].action + ' · ' + handling[ride.model].hold,
      center,
      242,
      13,
      paper,
      'center',
      pw - 20,
    )
    p.text(skill.name + ' · ' + skill.hint, center, 262, 13, skill.color, 'center', pw - 20)
  } else {
    p.button(x + pw - 91, 205, 78, 25, '我的套装', () => g.show('album'), blue, 12)
    PARTS.forEach((slot, i) => {
      const piece = cardById(slot + '-' + outfit.look[slot])!
      p.text(
        piece.name,
        center + ((i - 1) * (pw - 12)) / 3,
        244,
        12,
        tint[piece.tier],
        'center',
        (pw - 12) / 3 - 5,
      )
      p.text(
        ability(piece)?.label ?? '基础款',
        center + ((i - 1) * (pw - 12)) / 3,
        263,
        11,
        paper,
        'center',
        (pw - 12) / 3 - 5,
      )
    })
  }
  const price = d ? ride.price : outfit.price
  if (owned(index) && (d || (!g.profile.album.worn && index === g.profile.equipped))) {
    p.icon('check', center - 34, 300, 23)
    p.text(d ? '已解锁' : '穿戴中', center + 9, 301, 14, cyan)
  } else
    p.button(
      x + 15,
      281,
      pw - 30,
      34,
      owned(index) ? '穿戴' : { icon: 'spark', text: price + ' 解锁' },
      () => (d ? g.unlock() : g.equip()),
      owned(index) ? cyan : gold,
      15,
    )
}
