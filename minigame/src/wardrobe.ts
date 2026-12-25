import { rule } from '@/lib/miniBalance'
import { landscape } from '@/components/star-beast/landscapes'
import { mountFrame } from '@/components/star-beast/mountArt'
import { TRACKS } from '@/lib/jetRun'
import { RIDES, FAMILIES, handling } from '@/lib/jetMounts'
import { activeRide } from '@/lib/miniGame'
import { SKILLS } from '@/lib/jetSkills'
import type { Game } from './game'
import { blue, cyan, gold, ink, lavender, night, paper, type Paint } from './paint'
import type { AlbumArt } from './foil'
import type { World } from './world'

declare const MINI_WEB: boolean

const families = RIDES.filter((r) => !r.price).map(({ model }) => ({
  model,
  styles: RIDES.filter((r) => r.model === model).sort((a, b) => a.price - b.price),
}))

export function wardrobe(p: Paint, g: Game, art: AlbumArt, world: World) {
  const { width, left, right } = p.port
  const span = Math.min(726, width - left - right - 30)
  const l = (width + left - right - span) / 2
  const cell = Math.floor((span * 0.51) / 3)
  const pw = span - 3 * cell - 10
  const x = l + 3 * cell + 10,
    center = x + pw / 2
  const ride = RIDES[g.dragon],
    model = ride.model
  const skill = SKILLS[model],
    color = skill.color
  const active = activeRide(g.profile, model)
  const { styles } = families.find((f) => f.model === model)!
  const owned = (r: typeof ride) => !r.price || g.profile.rides.includes(r.id)
  if (MINI_WEB) {
    const gap = 4,
      tw = Math.min(84, (span - gap * (families.length - 1)) / families.length),
      total = tw * families.length + gap * (families.length - 1),
      x0 = l + span - total
    families.forEach(({ model: type }, i) => {
      p.button(
        x0 + i * (tw + gap),
        50,
        tw,
        28,
        FAMILIES[type],
        () => g.selectFamily(type),
        type === model ? cyan : blue,
        13,
      )
    })
  } else {
    families.forEach(({ model: type }, i) => {
      const tx = l + (i % 3) * cell
      const ty = 61 + Math.floor(i / 3) * 39
      p.button(
        tx,
        ty,
        cell - 8,
        30,
        FAMILIES[type],
        () => g.selectFamily(type),
        type === model ? cyan : blue,
        14,
      )
    })
  }
  p.fill(l, 148, cell * 3 - 8, 2, blue)
  p.box(l, 139, 95, 21, ink)
  p.text('皮肤  ' + styles.filter(owned).length + '/' + styles.length, l + 47, 150, 12, cyan)
  styles.forEach((style, i) => {
    const tx = l + (i % 3) * cell,
      ty = 166 + Math.floor(i / 3) * 86
    const w = cell - 8,
      selected = style.id === ride.id
    p.box(tx, ty, w, 77, selected ? cyan : blue)
    p.box(tx + 2, ty + 2, w - 4, 73, selected ? '#29496a' : night)
    const frame = mountFrame(style, 7, false, false, art.create)
    const h = Math.min(50, ((w - 6) * frame.height) / frame.width)
    p.ctx.drawImage(frame, tx + 3, ty + 30 - h / 2, w - 6, h)
    if (active.id === style.id) p.icon('check', tx + w - 12, ty + 12, 21)
    else if (!owned(style)) p.icon('lock', tx + w - 12, ty + 12, 18)
    p.text(style.name, tx + w / 2, ty + 64, 12, selected ? cyan : paper, 'center', w - 7)
    p.zone(tx, ty, w, 77, () => {
      g.dragon = RIDES.indexOf(style)
    })
  })
  const c = p.ctx
  const shift = MINI_WEB ? 25 : 0
  p.panel(x, 61 + shift, pw, MINI_WEB ? 254 : 267, night, blue)
  c.save()
  c.beginPath()
  c.rect(x + 4, 65 + shift, pw - 8, 130)
  c.clip()
  const w = Math.max(232, pw - 8)
  const scene = g.profile.album.scene ?? TRACKS[g.track].scene
  c.drawImage(landscape(scene, art.create), center - w / 2, 131 + shift - (w * 9) / 32, w, (w * 9) / 16)
  p.fill(x, 65 + shift, pw, 130, '#0908264a')
  for (let i = 0; i < 16; i++) {
    const pos = (i * 91 + g.elapsed * 0.1) % (pw + 30)
    p.fill(x + pw - pos, 68 + shift + ((i * 51) % 128), 4 + (i % 19), 1, i % 4 ? '#ffffff88' : color)
  }
  const size = Math.min(1.48, (pw - 22) / (model === 'drake' ? 195 : 165))
  world.hero(p, g, center + size * (model === 'drake' ? 27 : 15), 151 + shift, size, ride)
  c.restore()
  p.fill(x + 4, 195 + shift, pw - 8, 2, color)
  p.title(ride.name, x + 14, 217 + shift, 18, paper, pw * 0.48, 'left')
  p.text('遇到' + FAMILIES[model] + '时使用', x + pw - 14, 218 + shift, 12, lavender, 'right', pw * 0.44)
  p.text(handling[model].action + ' · ' + handling[model].hold, center, 242 + shift, 13, paper, 'center', pw - 20)
  p.text(skill.name + ' · ' + skill.hint, center, 262 + shift, 13, color, 'center', pw - 20)
  if (active.id === ride.id) {
    p.icon('check', center - 34, 300 + shift, 23)
    p.text('已装备', center + 9, 301 + shift, 14, cyan)
  } else
    p.button(
      x + 15,
      281 + shift,
      pw - 30,
      34,
      owned(ride) ? '装备' : { icon: 'spark', text: rule('skin_' + ride.id) + ' 购买并装备' },
      () => g.equipRide(),
      owned(ride) ? cyan : gold,
      15,
    )
}
