import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

// 小喷友 1.9.0 宣传片：用 Canvas 逐帧绘制，再用 ffmpeg 编码为 9:16 MP4。
const root = fileURLToPath(new URL('..', import.meta.url))
const repo = join(root, '..')
const out = join(repo, 'videos', 'xiaopengyou-1.9.0-promo.mp4')
const framesDir = join(repo, 'videos', '.promo-frames')
const ffmpeg = process.env.FFMPEG || 'ffmpeg'

const W = 720
const H = 1280
const FPS = 30
const DURATION = 15
const FRAMES = FPS * DURATION

GlobalFonts.registerFromPath(join(root, 'assets/EgoPixel.ttf'), 'EgoPixel')
GlobalFonts.registerFromPath('/System/Library/Fonts/STHeiti Medium.ttc', 'PromoCN')

const bg = await loadImage(join(root, 'assets/promo-bg-16x9.png'))
const hero = await loadImage(join(repo, 'douyin-interest-card/opencard/src/assets/dragon-rider.png'))

if (existsSync(framesDir)) rmSync(framesDir, { recursive: true, force: true })
mkdirSync(framesDir, { recursive: true })
mkdirSync(join(repo, 'videos'), { recursive: true })

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const easeOut = (t) => 1 - (1 - clamp(t)) ** 3
const easeInOut = (t) => {
  const x = clamp(t)
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2
}
const phaseAlpha = (t, start, end) => {
  const fade = 0.35
  return clamp(Math.min((t - start) / fade, (end - t) / fade))
}
function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}
function text(ctx, str, x, y, size, color, opts = {}) {
  const { align = 'left', font = 'PromoCN', weight = '600', alpha = 1, stroke = null, strokeWidth = 8, shadow = true } = opts
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.font = `${weight} ${size}px ${font}`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  if (shadow) {
    ctx.fillStyle = 'rgba(4, 3, 22, 0.65)'
    ctx.fillText(str, x + 4, y + 5)
  }
  if (stroke) {
    ctx.lineWidth = strokeWidth
    ctx.strokeStyle = stroke
    ctx.lineJoin = 'round'
    ctx.strokeText(str, x, y)
  }
  ctx.fillStyle = color
  ctx.fillText(str, x, y)
  ctx.restore()
}
function coin(ctx, x, y, r, t) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.sin(t * 5 + x * 0.03) * 0.18)
  ctx.fillStyle = '#8b4b13'
  ctx.beginPath()
  ctx.ellipse(0, 4, r + 3, r + 3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffd457'
  ctx.beginPath()
  ctx.ellipse(0, 0, r, r, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff3a3'
  ctx.beginPath()
  ctx.ellipse(-r * 0.25, -r * 0.28, r * 0.42, r * 0.42, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#b56a12'
  ctx.fillRect(-r * 0.22, -r * 0.42, r * 0.44, r * 0.84)
  ctx.restore()
}
function speedLine(ctx, x, y, len, alpha) {
  ctx.save()
  ctx.globalAlpha = alpha
  const g = ctx.createLinearGradient(x, y, x + len, y)
  g.addColorStop(0, 'rgba(85, 246, 225, 0)')
  g.addColorStop(0.5, 'rgba(85, 246, 225, 0.85)')
  g.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = g
  ctx.fillRect(x, y, len, 3)
  ctx.restore()
}

for (let frame = 0; frame < FRAMES; frame++) {
  const t = frame / FPS
  const canvas = createCanvas(W, H)
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = false

  // 16:9 背景裁成 9:16，缓慢横移，避开背景里的龙骑主体，前景使用透明龙骑。
  const bgScale = H / bg.height
  const cropW = W / bgScale
  const sx = 80 + easeInOut(t / DURATION) * 180
  ctx.drawImage(bg, sx, 0, cropW, bg.height, 0, 0, W, H)

  // 暗色蒙层，保证标题和卖点文字可读。
  const shade = ctx.createLinearGradient(0, 0, 0, H)
  shade.addColorStop(0, 'rgba(7, 5, 32, 0.42)')
  shade.addColorStop(0.35, 'rgba(7, 5, 32, 0.08)')
  shade.addColorStop(0.62, 'rgba(9, 7, 38, 0.25)')
  shade.addColorStop(0.82, 'rgba(11, 8, 44, 0.82)')
  shade.addColorStop(1, 'rgba(8, 6, 32, 0.96)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, W, H)

  // 星空与速度线。
  for (let i = 0; i < 26; i++) {
    const x = (i * 97 + 31) % W
    const y = (i * 53 + 80) % 720
    const tw = 0.35 + 0.35 * Math.sin(t * 3 + i * 1.7)
    ctx.fillStyle = i % 4 === 0 ? `rgba(255, 212, 87, ${tw})` : i % 3 === 0 ? `rgba(85, 246, 225, ${tw})` : `rgba(255, 249, 233, ${tw})`
    const s = 2 + (i % 3)
    ctx.fillRect(x, y, s, s)
  }
  for (let i = 0; i < 10; i++) {
    const x = W + 120 - ((t * (220 + (i % 3) * 80) + i * 170) % (W + 360))
    const y = 180 + ((i * 71) % 520)
    speedLine(ctx, x, y, 70 + (i % 4) * 35, 0.22 + 0.16 * Math.sin(t * 4 + i))
  }

  // 金币。
  for (let i = 0; i < 9; i++) {
    const x = W + 90 - ((t * (105 + (i % 3) * 20) + i * 155) % (W + 220))
    const y = 380 + ((i * 83) % 360) + Math.sin(t * 3 + i) * 12
    coin(ctx, x, y, 11 + (i % 3) * 4, t + i)
  }

  // 龙骑主视觉：前 1.2 秒从左侧飞入，随后悬浮并随节奏上下浮动。
  const enter = easeOut(t / 1.2)
  const hx = -300 + 430 * enter + 18 * Math.sin(t * 1.8)
  const hy = 318 + 20 * Math.sin(t * 2.1) + (t > 7 && t < 11 ? -18 * Math.sin((t - 7) * 1.2) : 0)
  const hs = 520 + 18 * Math.sin(t * 0.9)
  const glow = ctx.createRadialGradient(hx + hs * 0.45, hy + hs * 0.55, 20, hx + hs * 0.45, hy + hs * 0.55, hs * 0.62)
  glow.addColorStop(0, 'rgba(85, 246, 225, 0.28)')
  glow.addColorStop(0.55, 'rgba(255, 212, 87, 0.10)')
  glow.addColorStop(1, 'rgba(85, 246, 225, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 160, W, 760)
  ctx.save()
  ctx.translate(hx + hs / 2, hy + hs / 2)
  ctx.rotate(Math.sin(t * 1.5) * 0.025)
  ctx.drawImage(hero, -hs / 2, -hs / 2, hs, hs)
  ctx.restore()

  // 顶部品牌区。
  const topAlpha = clamp(t / 0.6)
  text(ctx, '小喷友', W / 2, 150, 96, '#ffd457', { align: 'center', font: 'EgoPixel', weight: '400', alpha: topAlpha, stroke: '#1a1048', strokeWidth: 12 })
  text(ctx, '1.9.0 全新版本', W / 2, 228, 28, '#55f6e1', { align: 'center', alpha: topAlpha, weight: '700' })
  text(ctx, '像素飞行 · 肉鸽卡牌', W / 2, 270, 22, 'rgba(255,249,233,0.82)', { align: 'center', alpha: topAlpha, weight: '500' })

  // 底部卖点，每 3.6 秒切换一组。
  const phases = [
    { start: 0, end: 3.6, lines: ['点一下，起飞', '点击喷气，带小龙穿过霓虹云海', '轻量街机 · 随时开飞'] },
    { start: 3.6, end: 7.2, lines: ['25 张肉鸽卡牌', '三选一 · 随机等级 · 同类上限', '每局都有新组合'] },
    { start: 7.2, end: 10.8, lines: ['5 种卡包 · 专属龙骑', '从星尘到至尊，开出你的套装', '四张霓虹地图等你挑战'] },
    { start: 10.8, end: 15, lines: ['小喷友 1.9.0', '现在起飞', '抖音搜索「小喷友」'] },
  ]
  for (const phase of phases) {
    const a = phaseAlpha(t, phase.start, phase.end)
    if (a <= 0) continue
    const slide = (1 - easeOut(clamp((t - phase.start) / 0.55))) * 26
    if (phase.start === 10.8) {
      // 终章 CTA 胶囊。
      ctx.save()
      ctx.globalAlpha = a
      ctx.fillStyle = 'rgba(255, 212, 87, 0.16)'
      roundRect(ctx, 116, 900, 488, 62, 31)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 212, 87, 0.55)'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.restore()
      text(ctx, phase.lines[0], W / 2, 932, 34, '#ffd457', { align: 'center', alpha: a, weight: '700' })
      text(ctx, phase.lines[1], W / 2, 1030, 58, '#fff9e9', { align: 'center', alpha: a, stroke: '#1a1048', strokeWidth: 10 })
      text(ctx, phase.lines[2], W / 2, 1122, 28, '#55f6e1', { align: 'center', alpha: a, weight: '700' })
    } else {
      text(ctx, phase.lines[0], W / 2, 920 + slide, 50, '#fff9e9', { align: 'center', alpha: a, stroke: '#1a1048', strokeWidth: 10 })
      text(ctx, phase.lines[1], W / 2, 1006 + slide, 27, '#ffe6a3', { align: 'center', alpha: a, weight: '600' })
      text(ctx, phase.lines[2], W / 2, 1066 + slide, 22, 'rgba(255,249,233,0.72)', { align: 'center', alpha: a, weight: '500' })
    }
  }

  // 底部细进度条。
  ctx.fillStyle = 'rgba(255, 249, 233, 0.18)'
  roundRect(ctx, 90, 1208, 540, 4, 2)
  ctx.fill()
  ctx.fillStyle = '#55f6e1'
  roundRect(ctx, 90, 1208, 540 * clamp(t / DURATION), 4, 2)
  ctx.fill()
  text(ctx, '小喷友 · 1.9.0', W / 2, 1240, 16, 'rgba(255,249,233,0.5)', { align: 'center', weight: '500', shadow: false })

  writeFileSync(join(framesDir, `frame_${String(frame).padStart(4, '0')}.png`), canvas.toBuffer('image/png'))
}

const effect = (name) => join(root, 'assets/effects', name)
const bgm = join(root, 'assets/flight.mp3')
const filter = [
  '[1:a]atrim=0:15,afade=t=in:st=0:d=0.7,afade=t=out:st=13.5:d=1.5,volume=0.72[a0]',
  '[2:a]adelay=280|280,volume=0.72[a1]',
  '[3:a]adelay=3900|3900,volume=0.55[a2]',
  '[4:a]adelay=4300|4300,volume=0.5[a3]',
  '[5:a]adelay=4700|4700,volume=0.5[a4]',
  '[6:a]adelay=7600|7600,volume=0.6[a5]',
  '[7:a]adelay=11900|11900,volume=0.55[a6]',
  '[a0][a1][a2][a3][a4][a5][a6]amix=inputs=7:duration=first:dropout_transition=0,volume=1.8,alimiter=limit=0.95[a]',
].join(';')

execFileSync(
  ffmpeg,
  [
    '-y',
    '-framerate', String(FPS),
    '-i', join(framesDir, 'frame_%04d.png'),
    '-i', bgm,
    '-i', effect('launch.wav'),
    '-i', effect('coin.wav'),
    '-i', effect('coin2.wav'),
    '-i', effect('coin3.wav'),
    '-i', effect('find.wav'),
    '-i', effect('clear.wav'),
    '-filter_complex', filter,
    '-map', '0:v',
    '-map', '[a]',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
    '-r', String(FPS),
    '-c:a', 'aac',
    '-b:a', '160k',
    '-t', String(DURATION),
    '-movflags', '+faststart',
    out,
  ],
  { stdio: 'inherit' },
)

rmSync(framesDir, { recursive: true, force: true })
console.log(`FINAL ${out}`)
