import type { Ride } from '@/lib/jetMounts'
const ink = '#110f29',
  rim = '#353453',
  steel = '#7983a7',
  white = '#fffce5'
export const MW = 144,
  MH = 88
// Pixel-space coordinates relative to the saddle. Cache the twelve poses of
// each chassis independently so a new skin never incurs work on every frame.
const frames = new Map<string, HTMLCanvasElement>()
export function mountFrame(ride: Ride, t: number) {
  const frame = Math.floor(t / 3) % 12
  const key = ride.id + frame
  const old = frames.get(key)
  if (old) return old
  // Keep the saddle at a fixed simulation position. The extra strip is decorative.
  const extension = ride.model === 'drake' ? 52 : 0
  const MW=144+extension
  const canvas = document.createElement('canvas')
  canvas.width = MW
  canvas.height = MH
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.translate(MW-72, MH / 2)
  const [dark, base, light, glow] = ride.paint
  const phase = (frame * Math.PI) / 6
  const wave = Math.sin(phase)
  function r(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  function d(x: number, y: number, rad: number, col: string) {
    for (let j = -rad; j <= rad; j++) {
      const half = Math.round(Math.sqrt(rad * rad - j * j))
      r(x - half, y + j, 2 * half + 1, 1, col)
    }
  }
  function l(x: number, y: number, u: number, v: number, col: string, w = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))))
    for (let j = 0; j <= n; j++)
      r(x + ((u - x) * j) / n - Math.floor(w / 2), y + ((v - y) * j) / n - Math.floor(w / 2), w, w, col)
  }
  function p(color: string, ...points: number[]) {
    let top = MH,
      bottom = -MH
    for (let j = 1; j < points.length; j += 2) {
      top = Math.min(points[j], top)
      bottom = Math.max(points[j], bottom)
    }
    for (let y = Math.round(top); y < bottom; y++) {
      const edges: number[] = []
      for (let i = 0; i < points.length; i += 2) {
        const j = (i + 2) % points.length
        const a = points[i + 1],
          b = points[j + 1]
        if ((a <= y && b > y) || (a > y && b <= y))
          edges.push(Math.round(points[i] + ((points[j] - points[i]) * (y - a)) / (b - a)))
      }
      edges.sort((a, b) => a - b)
      for (let k = 0; k + 1 < edges.length; k += 2) r(edges[k], y, edges[k + 1] - edges[k] + 1, 1, color)
    }
  }
  function star(x: number, y: number, color: string) {
    l(x - 3, y, x + 3, y, color)
    l(x, y - 3, x, y + 3, color)
    r(x - 1, y - 1, 3, 3, white)
  }
  function flame(x: number, y: number, dir: number) {
    for (let i = 0; i < 16; i++) {
      const h = Math.round(4 * (1 - i / 16) + Math.sin(i + phase) * 0.75)
      const cy = y + Math.round(Math.sin(i * 0.5 + phase) * i * 0.17)
      r(x + dir * i, cy - h, 1, 2 * h + 1, base)
      if (h > 0) r(x + dir * i, cy - h + 1, 1, h * 2 - 1, glow)
      if (h >= 3) r(x + dir * i, cy - 1, 1, 2, white)
    }
  }
  // Hard-surface armour plates share bevels, lower shadow and rivets.
  function panel(x: number, y: number, w: number, h: number, col: string = base, trim: string = light) {
    const edge = Math.min(4, Math.floor(h / 4), Math.floor(w / 4))
    for (let i = 0; i < h; i++) {
      const m = Math.max(0, edge - Math.min(i, h - 1 - i))
      r(x + m, y + i, w - m * 2, 1, ink)
      if (i > 1 && i < h - 2) r(x + m + 2, y + i, w - m * 2 - 4, 1, i < 4 ? trim : i >= h - 6 ? dark : col)
    }
    if (w > 18 && h > 12) {
      l(x + 3, y + 5, x + 3, y + h - 6, trim)
      r(x + w - 6, y + 5, 2, 2, ink)
      r(x + w - 6, y + 5, 1, 1, white)
    }
  }
  function reactor(x: number, y: number, size: number) {
    d(x, y, size, ink)
    d(x, y, size - 2, steel)
    d(x, y, size - 3, dark)
    d(x, y, size - 4, ink)
    d(x, y, size - 6, glow)
    d(x, y, Math.max(1, size - 9), white)
    for (let j = 0; j < 4; j++) {
      const a = phase + (j * Math.PI) / 2
      r(x + (size - 4) * Math.cos(a) - 1, y + (size - 4) * Math.sin(a) - 1, 2, 2, white)
    }
  }
  if (ride.model === 'mech') {
    const angel = ride.id === 'seraph',
      oni = ride.id === 'oni'
    const shell = angel ? light : base,
      edge = angel ? white : light
    // Powered legs with separate pistons, knee discs and articulated soles.
    for (const k of [1, -1]) {
      const x = k * 17 + Math.round(k * wave * 7),
        lift = Math.round(Math.max(0, Math.cos(phase) * k) * 5)
      l(k * 7, 6, x, 18 - lift, ink, 17)
      l(k * 7, 6, x, 18 - lift, steel, 11)
      l(k * 7, 6, x, 18 - lift, rim, 6)
      panel(x - 10, 18 - lift, 21, 18, shell, edge)
      panel(x - 10, 30 - lift, 30, 11, shell, edge)
      r(x - 7, 37 - lift, 21, 2, glow)
      for (let j = 0; j < 3; j++) r(x + 2 + j * 4, 32 - lift, 2, 4, ink)
      reactor(x, 18 - lift, 8)
    }
    l(-29, -5, -44, -14, ink, 15)
    for (let j = 0; j < 2; j++) {
      panel(-42 + j * 9, -29 - j * 4, 15, 33, dark, base)
      r(-39 + j * 9, -19 - j * 4, 8, 4, glow)
    }
    if (angel) {
      for (let j = 0; j < 5; j++) {
        const y = -40 + j * 12 + Math.round(wave * 2),
          x = -58 - Math.round(Math.sin(j * 0.73) * 10)
        p(ink, -14, -19 + j * 5, x, y, x + 6, y + 11, -34, 13)
        p(light, -17, -15 + j * 5, x + 4, y + 3, x + 8, y + 9, -36, 9)
        l(x + 5, y + 4, -38, j * 4 - 8, glow, 2)
        l(x + 9, y + 7, -35, j * 4 - 4, base)
      }
      for (let j = 0; j < 42; j++) {
        const a = (j * Math.PI) / 21
        r(4 + 24 * Math.cos(a), -37 + 4 * Math.sin(a), 3, 2, j % 3 ? glow : white)
      }
    } else if (oni) {
      for (let j = 0; j < 3; j++) {
        const y = -26 + j * 12 + Math.round(wave * 2)
        p(ink, -23, -15 + j * 6, -62, y - 10, -50, y + 2, -67, y + 11, -27, y + 22)
        p(base, -26, -12 + j * 6, -56, y - 6, -45, y + 2, -60, y + 10, -28, y + 19)
        l(-48, y + 6, -32, y + 10, light, 2)
      }
    } else {
      for (let j = 0; j < 3; j++) {
        const x = -48 + j * 8
        l(x, -28 - j * 3, x + 7, -4, ink, 7)
        l(x, -26 - j * 3, x + 7, -4, steel, 4)
        r(x - 3, -27 - j * 3, 7, 5, ink)
        r(x - 2, -26 - j * 3, 4, 2, glow)
      }
    }
    c.save()
    c.translate(0, Math.round(Math.sin(phase * 2) * 1.2))
    // Cockpit well, side armour, chest and shoulder weapon.
    panel(-25, -20, 50, 38, shell, edge)
    panel(-17, -32, 36, 32, rim, steel)
    p(ink, -12, -28, 13, -28, 19, -18, 13, -6, -9, -6, -16, -16)
    p(dark, -10, -27, 12, -27, 17, -18, 11, -8, -9, -8, -13, -16)
    l(-8, -26, 9, -26, light, 2)
    l(-11, -22, -12, -14, glow, 2)
    if (oni) {
      for (const k of [-1, 1]) {
        p(ink, k * 5, -24, k * 25, -33, k * 32, -40, k * 26, -24, k * 8, -16)
        p(light, k * 8, -23, k * 25, -30, k * 29, -35, k * 23, -25, k * 8, -19)
      }
    }
    panel(15, -24, 26, 25, shell, edge)
    panel(24, -11, 22, 25, rim, steel)
    const arm = Math.round(wave * 3)
    c.save()
    c.translate(3, arm)
    if (oni) {
      l(29, 18, 55, -30, ink, 7)
      l(29, 17, 55, -30, glow, 3)
      p(ink, 45, -23, 58, -36, 66, -22, 66, 0, 59, 15, 48, 2, 44, -8)
      p(base, 47, -23, 57, -33, 64, -20, 64, -1, 59, 10, 50, 1)
      l(58, -31, 63, -18, light, 3)
      l(63, -16, 61, 5, light, 3)
      l(60, 5, 57, 9, white)
    } else {
      panel(37, -18, 24, 13, steel, white)
      panel(37, -4, 24, 13, steel, white)
      for (let k = 0; k < 2; k++) {
        panel(53, -19 + 14 * k, 10, 15, dark, base)
        r(60, -15 + 14 * k, 3, 6, glow)
      }
      if (angel) {
        star(63, -12, glow)
        star(63, 2, light)
      }
    }
    panel(24, -14, 23, 25, shell, edge)
    for (let j = 0; j < 3; j++) l(31 + j * 4, -7, 28 + j * 4, 0, dark, 2)
    c.restore()
    for (let k = 0; k < 3; k++) l(-9 + k * 7, 7, -12 + k * 7, 12, ink, 3)
    reactor(7, 6, 11)
    panel(-37, -24, 26, 24, shell, edge)
    for (let i = 0; i < 3; i++) l(-31 + i * 5, -16, -34 + i * 5, -10, ink, 3)
    l(-29, -7, -19, -7, glow, 2)
    l(-22, -2, -27, 12, ink, 18)
    l(-22, -2, -27, 12, steel, 12)
    panel(-36, 0, 28, 24, shell, edge)
    reactor(-23, 10, 10)
    panel(-19, 14, 21, 13, rim, steel)
    for (let j = 0; j < 3; j++) r(-16 + 5 * j, 18, 3, 6, steel)
    if (angel) {
      l(-32, -21, -38, -32, glow, 3)
      star(-38, -32, white)
    }
    if (oni) {
      p(light, -33, -19, -42, -30, -38, -17, -33, -10)
      r(-34, 2, 17, 2, light)
    }
    c.restore()
  } else if (ride.model === 'gravity') {
    const shark = ride.id === 'shark',
      solar = ride.id === 'nova'
    // A flying blade with mirrored magnetic rails and counter-rotating hubs.
    for (const k of [-1, 1]) {
      c.save()
      c.scale(1, k)
      const v = Math.round(wave * 2)
      p(ink, -53, 3, -66, 25 + v, -33, 22 + v, -12, 7, 26, 10, 53, 4, 36, -6)
      p(dark, -52, 4, -62, 22 + v, -36, 20 + v, -8, 3, 33, 8, 47, 3, 27, -4)
      l(-58, 21 + v, -35, 17 + v, light, 2)
      l(-35, 17 + v, -21, 8, glow, 2)
      if (solar) {
        for (let i = 0; i < 3; i++) {
          const h = 40 - 8 * i
          p(ink, -42 + i * 12, 6, -59 + i * 21, h, -29 + i * 14, 17, -12 + i * 14, 6)
          p(base, -39 + i * 12, 7, -54 + i * 21, h - 4, -30 + i * 14, 15, -15 + i * 14, 7)
          l(-48 + i * 21, h - 8, -20 + i * 14, 9, light, 2)
        }
      } else if (shark) {
        p(ink, -15, 4, -24, 32, -7, 23, 6, 10)
        p(base, -14, 6, -21, 27, -7, 20, 4, 9)
        l(-17, 18, -20, 26, light)
      } else {
        panel(-38, 15 + v, 40, 10, dark, base)
        r(-32, 19 + v, 27, 2, glow)
      }
      c.restore()
    }
    p(ink, -52, -11, -26, -16, 3, -10, 21, -18, 38, -13, 64, 0, 60, 5, 28, 16, -5, 16, -21, 12, -53, 13)
    p(base, -49, -8, -25, -13, 5, -7, 21, -15, 37, -11, 60, 0, 55, 4, 27, 13, -13, 13, -32, 7)
    p(dark, -10, 3, 34, -1, 56, 4, 23, 12, -14, 12)
    p(ink, 4, -6, 22, -15, 36, -10, 41, -5, 15, -4)
    p(glow, 14, -8, 23, -13, 32, -10, 35, -8)
    l(20, -12, 26, -12, white, 2)
    l(36, -11, 57, -1, light, 2)
    l(30, 1, 53, 0, glow, 3)
    for (const k of [-1, 1]) {
      panel(-53, k * 7 - 5, 20, 12, rim, steel)
      flame(-54, k * 7, -1)
    }
    reactor(-28, 0, 16)
    reactor(5, 2, 10)
    if (shark) {
      p(ink, 25, 4, 57, 3, 35, 12)
      for (let j = 0; j < 4; j++) p(white, 28 + j * 5, 4, 31 + j * 5, 8, 33 + j * 5, 4)
      r(35, -7, 8, 2, glow)
    } else for (let j = 0; j < 4; j++) l(16 + j * 4, 3, 12 + j * 4, 8, light, 2)
    if (solar)
      for (let i = 0; i < 3; i++) star(-28 + Math.cos(phase + i * 2.1) * 19, Math.sin(phase + i * 2.1) * 19, glow)
  } else if (ride.model === 'blink') {
    const oracle = ride.id === 'oracle',
      pink = ride.id === 'sakura'
    const tails = oracle ? 9 : pink ? 5 : 3
    for (let i = 0; i < tails; i++) {
      const u = i / (tails - 1) - 0.5
      const y = Math.round(u * 63 + Math.sin(phase + i * 0.9) * 4)
      const x = -64 + Math.round(Math.abs(u) * 30 + Math.cos(phase + i) * 3)
      const bend = Math.round(Math.sin(i * 7 + phase) * 7)
      const m = Math.round(y * 0.6) + bend
      p(ink, -6, 2, -29, m - 10, x + 9, y - 6, x - 4, y - 6 + bend, x + 4, y + 6, -36, m + 9, -19, 12)
      p(i % 2 ? base : dark, -9, 3, -29, m - 7, x + 9, y - 4, x, y - 3 + bend, x + 6, y + 4, -35, m + 7, -19, 10)
      p(light, x - 1, y - 3 + bend, x + 14, y - 4, x + 8, y, x + 15, y + 4, x + 5, y + 4)
      l(x + 8, y, -30, m, glow, 2)
      l(-31, m, -15, 5, light)
      if (oracle && i % 2 === 0) star(x + 1, y - 4, glow)
    }
    const v = Math.round(wave * 2)
    for (const k of [-1, 1]) {
      const x = k * 14,
        j = k * v * 2
      l(x, 7, x - 8, 18 + j, ink, 10)
      l(x - 8, 18 + j, x + 2, 22 + j, ink, 8)
      l(x, 7, x - 8, 18 + j, base, 6)
      l(x - 8, 18 + j, x + 2, 22 + j, light, 4)
    }
    p(ink, -27, 1, -16, -9, 21, -7, 32, -12, 31, 6, 13, 16, -14, 12)
    p(base, -24, 1, -14, -6, 19, -5, 29, -10, 28, 5, 12, 14, -15, 10)
    p(light, -17, 4, 11, 9, 27, -6, 22, 9, 12, 14, -7, 10)
    c.save()
    c.translate(0, v)
    for (const x of [38, 20]) {
      p(ink, x, -10, x - 8, -37, x + 4, -30, x + 12, -12)
      p(base, x + 1, -12, x - 5, -32, x + 2, -27, x + 10, -12)
      l(x, -25, x + 5, -13, pink ? white : glow, 3)
    }
    p(ink, 10, -15, 33, -23, 47, -19, 51, -9, 63, -5, 56, 3, 39, 7, 24, 11, 10, 5, 17, 1, 7, -4, 19, -6)
    p(light, 14, -14, 34, -21, 46, -17, 49, -8, 60, -5, 55, 1, 38, 5, 25, 9, 15, 5, 21, 1, 13, -3, 25, -4)
    p(base, 19, -14, 33, -20, 45, -17, 48, -9, 38, -7, 24, -10)
    p(ink, 28, -14, 46, -10, 43, -5, 36, -5)
    r(39, -10, 4, 4, glow)
    r(40, -10, 2, 2, white)
    l(43, -1, 55, -3, ink)
    r(57, -6, 5, 3, ink)
    for (let i = 0; i < 3; i++) l(24 + i * 4, -6 + i, 20 + i * 4, -3 + i, dark, 2)
    if (pink) {
      for (const x of [22, 31]) {
        for (let j = 0; j < 5; j++) d(x + Math.cos(j * 1.26) * 5, -16 + Math.sin(j * 1.26) * 5, 3, '#fc5c8f')
        d(x, -16, 3, glow)
        r(x - 1, -17, 2, 2, white)
      }
    } else if (oracle) {
      l(30, -20, 44, -24, glow, 3)
      star(42, -22, white)
      l(18, 0, 22, 11, glow, 2)
      d(22, 11, 4, ink)
      d(22, 11, 3, glow)
    }
    c.restore()
    for (let j = 0; j < 2; j++) star(-10 + j * 37, 23 + Math.sin(phase + j * 3) * 4, glow)
  } else if (ride.model === 'bike') {
    const gold = ride.id === 'sun',
      red = ride.id === 'race',
      stripe = gold ? light : glow
    const body = gold ? light : base
    // Split turbine fins, light bars and a vented engine guard.
    for(const y of [-12,-4]){
      p(ink,-62,y-9,-20,y-2,-14,y+10,-46,y+5)
      p(body,-57,y-6,-22,y,-18,y+7,-44,y+2)
      l(-52,y-4,-26,y+1,stripe,2)
    }
    for(let i=0;i<4;i++)r(-7+i*5,15,3,7-i,i===frame%4?white:stripe)
    p(ink,31,-2,53,-9,61,-6,51,4,37,6)
    l(47,-3,56,-5,glow,3)
    l(50,-3,54,-4,white,2)
    // Tyres with independent spoke positions, disc brakes and suspension.
    for (const x of [-34, 36]) {
      const y = 12
      d(x, y, 17, ink)
      d(x, y, 15, rim)
      d(x, y, 13, ink)
      d(x, y, 11, stripe)
      d(x, y, 9, dark)
      d(x, y, 8, ink)
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 + phase
        const sx = Math.cos(a),
          sy = Math.sin(a)
        l(x + 14 * sx, y + 14 * sy, x + 15 * sx - sy, y + 15 * sy + sx, sy < -0.1 ? steel : '#494363')
        if (i % 2 === 0) l(x + sx * 4, y + sy * 4, x + sx * 8 - sy * 2, y + sy * 8 + sx * 2, steel, 2)
        if (i % 3 === 0) r(x + 10 * sx, y + 10 * sy, 2, 2, white)
      }
      d(x, y, 5, rim)
      d(x, y, 3, steel)
      d(x, y, 2, ink)
      l(x - 7, 25, x + 5, 25, rim)
    }
    l(-34, 12, -4, 8, ink, 8)
    l(-34, 11, -4, 7, steel, 4)
    l(-33, 12, -7, 9, rim, 2)
    l(-19, -5, -26, 10, ink, 6)
    l(-19, -5, -26, 10, stripe, 3)
    for (let j = 0; j < 4; j++) l(-21 - j * 1.5, -3 + j * 3, -18 - j * 1.5, -2 + j * 3, white)
    l(20, -16, 36, 12, ink, 8)
    l(20, -16, 36, 12, steel, 5)
    l(23, -10, 35, 11, light, 2)
    p(ink, 17, 2, 24, -6, 41, -7, 50, -1, 53, 4, 39, 0, 28, 2, 23, 7)
    p(body, 21, 1, 27, -4, 41, -5, 48, -1, 37, -2, 27, 1)
    l(30, -4, 40, -4, white)
    // Aerodynamic frame, stepped seat, windscreen and illuminated fairing.
    p(
      ink,
      -55,
      -18,
      -32,
      -18,
      -16,
      -10,
      1,
      -10,
      10,
      -17,
      19,
      -17,
      14,
      -26,
      25,
      -25,
      40,
      -15,
      46,
      -8,
      41,
      -2,
      22,
      1,
      12,
      19,
      -16,
      19,
      -24,
      5,
      -50,
      -4,
    )
    p(rim, -45, -13, 7, -6, 25, -8, 14, 12, 9, 17, -13, 17, -22, 4)
    p(dark, -52, -16, -34, -16, -18, -8, -9, -4, -18, 3, -46, -6)
    p(body, -51, -16, -34, -16, -17, -7, -28, -6, -48, -11)
    l(-46, -15, -36, -15, white, 2)
    l(-36, -15, -21, -8, light, 2)
    r(-50, -10, 8, 3, '#ff344d')
    r(-49, -10, 5, 1, white)
    p('#232542', -26, -12, -15, -10, 3, -10, 8, -6, -12, -4)
    l(-20, -10, -11, -8, steel)
    l(-11, -8, 2, -8, steel)
    for (let j = 0; j < 2; j++) {
      const x = -46 + j * 5,
        y = -1 + j * 6
      flame(x - 2, y, -1)
      r(x - 2, y - 4, 17, 9, ink)
      r(x, y - 2, 15, 5, rim)
      r(x, y - 2, 13, 1, steel)
      r(x, y - 2, 2, 5, glow)
      r(x + 4, y - 3, 2, 6, light)
    }
    p(dark, 1, -8, 10, -15, 22, -15, 32, -9, 26, 1, 11, 16, -7, 16, -8, 10)
    p(body, -4, -2, 9, -14, 20, -14, 27, -8, 16, 0, 6, 2, -3, 9)
    l(1, -5, 10, -13, light, 2)
    l(10, -13, 19, -13, white, 2)
    p(ink, 1, 10, 19, 1, 12, 11, 4, 14, -12, 14)
    l(-11, 16, 11, 16, body, 2)
    d(-9, 6, 9, ink)
    d(-9, 6, 7, steel)
    d(-9, 6, 6, rim)
    d(-9, 6, 4, stripe)
    d(-9, 6, 2, ink)
    for (let j = 0; j < 3; j++) l(3 + 4 * j, 4, 6 + 4 * j, 1, light, 2)
    p(steel, 18, -24, 25, -23, 37, -15, 26, -12)
    p('#76d5ff', 19, -24, 24, -23, 34, -16, 27, -16)
    l(19, -24, 27, -21, white)
    p(body, 21, -12, 33, -16, 39, -13, 44, -8, 40, -5, 25, -3, 16, 4, 21, -5)
    p(ink, 29, -11, 40, -13, 43, -8, 32, -6)
    l(32, -9, 41, -10, white, 3)
    r(40, -9, 3, 2, glow)
    l(22, -10, 14, -18, ink, 4)
    l(10, -18, 16, -18, ink, 4)
    l(11, -18, 15, -18, light)
    for (const x of [-34, 36]) {
      d(x, 12, 3, ink)
      d(x, 12, 2, light)
      d(x, 12, 1, rim)
    }
    if (red) {
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 2; j++) r(6 + i * 3, -10 + j * 3, 3, 3, (i + j) % 2 ? white : ink)
      l(-37, -16, -40, -25, ink, 3)
      r(-53, -26, 17, 4, ink)
      r(-51, -25, 13, 2, body)
    } else if (gold) {
      for (let j = 0; j < 3; j++) {
        p(ink, -16 - j * 6, -8 - j * 3, -31 - j * 7, -31 + j * 3, -15 - j * 5, -21 + j * 2, -9 - j * 4, -8)
        p(light, -16 - j * 6, -11 - j * 3, -26 - j * 7, -26 + j * 3, -16 - j * 5, -20 + j * 2, -12 - j * 4, -10)
      }
      star(38, -11, glow)
      star(-9, 6, light)
    } else {
      p(white, 9, -10, 19, -10, 13, -6, 18, -6, 7, 0, 10, -5, 5, -5)
    }
  } else if (ride.model === 'ray') {
    const nebula = ride.id === 'nebula',
      flower = ride.id === 'petal'
    // Two ribbons flow behind the dorsal fin. The near wing flexes after the far wing.
    for (let j = 0; j < (nebula ? 4 : 2); j++) {
      for (let x = -66 + j * 3; x < -12; x++) {
        const y = 2 + (j - 1) * 6 + Math.sin(phase + x * 0.12 + j) * (4 + 0.08 * -x)
        r(x, y - 2, 2, 5, ink)
        r(x, y - 1, 2, 3, j % 2 ? base : light)
        r(x, y - 1, 1, 1, white)
        if (x === -66 + j * 3) {
          d(x, y, 3, glow)
          d(x, y, 1, white)
        }
      }
    }
    function fin(dir: number) {
      const h = dir > 0 ? 29 + Math.round(10 * wave) : -28 + Math.round(11 * Math.sin(phase - 0.6))
      const k = Math.round(h * 0.7),
        tip = dir > 0 ? -34 : -26
      p(ink, tip, h, -14, h + dir * -1, 4, k, 22, 3 * dir, 6, 8 * dir, -14, 7 * dir, -19, k, tip, h)
      p(dark, tip + 4, h - dir * 2, -13, h - dir * 3, 4, k - dir * 2, 19, dir * 3, -12, dir * 6, -18, k - dir * 2)
      p(base, tip + 6, h - dir * 3, -12, h - dir * 4, 4, k - dir * 3, 17, dir * 3, -3, dir * 4, -13, k - dir * 3)
      l(16, dir * 5, 4, k - dir * 3, light, 2)
      l(4, k - dir * 3, -14, h - dir * 4, light, 2)
      l(-14, h - dir * 4, tip + 5, h - dir * 2, white)
      l(-12, dir * 6, tip + 8, h - dir * 4, glow, 2)
      for (let i = 0; i < 5; i++) {
        const x = -16 + i * 5,
          y = (h - dir * 9) * (1 - i / 6)
        if (nebula) star(x, y, light)
        else d(x, y, i % 2 ? 1 : 2, i % 2 ? glow : light)
      }
    }
    fin(-1)
    // Broad white belly, smile, swept cephalic lobes and luminous gills.
    p(
      ink,
      -42,
      -2,
      -25,
      -7,
      -10,
      -11,
      17,
      -13,
      32,
      -11,
      41,
      -6,
      48,
      -8,
      57,
      -17,
      60,
      -11,
      57,
      -4,
      45,
      5,
      34,
      11,
      18,
      16,
      -6,
      15,
      -22,
      10,
      -32,
      3,
    )
    p(
      dark,
      -37,
      -2,
      -19,
      -6,
      -8,
      -9,
      16,
      -11,
      31,
      -9,
      40,
      -4,
      50,
      -6,
      56,
      -12,
      57,
      -8,
      45,
      2,
      34,
      9,
      18,
      14,
      -6,
      13,
      -21,
      8,
    )
    p(base, -32, -2, -10, -9, 16, -11, 31, -9, 39, -4, 28, 4, 11, 6, -12, 2)
    p(light, -15, 5, 10, 6, 31, 4, 46, 0, 34, 8, 19, 14, 1, 13)
    l(12, 11, 27, 9, white, 2)
    l(27, 9, 35, 6, white)
    p(base, 34, 5, 47, 2, 56, -3, 62, -10, 62, -1, 58, 4, 47, 9, 35, 10)
    l(36, 10, 48, 9, ink, 2)
    l(48, 9, 59, 4, ink, 2)
    l(59, 4, 63, -1, ink, 2)
    l(63, -1, 63, -10, ink, 2)
    l(63, -10, 55, -3, ink, 2)
    l(40, 7, 52, 5, glow, 2)
    l(52, 5, 59, 0, light)
    l(35, 3, 42, 2, ink)
    r(34, 2, 2, 2, ink)
    d(27, -2, 6, ink)
    d(27, -1, 4, dark)
    d(28, -3, 4, ink)
    r(27, -5, 3, 3, white)
    r(25, 0, 3, 1, glow)
    l(16, -10, 26, -9, light, 2)
    r(34, -5, 3, 2, light)
    for (let j = 0; j < 3; j++) l(10 + 4 * j, 7, 12 + 4 * j, 10, dark)
    for (let i = 0; i < 8; i++)
      d(-25 + i * 6, -2 - Math.round(Math.sin(i * 0.46) * 4), 1 + (i % 2), i % 2 ? light : glow)
    fin(1)
    if (flower) {
      for (const [x, y] of [
        [13, -10],
        [-17, 4],
        [-9, 19 + wave * 5],
      ]) {
        for (let i = 0; i < 5; i++) d(x + 4 * Math.cos(i * 1.257), y + 4 * Math.sin(i * 1.257), 2, light)
        d(x, y, 2, glow)
        d(x - 1, y - 1, 1, white)
      }
    } else if (nebula) {
      for (let x = -17; x < 19; x += 6) star(x, -6 + Math.sin(x * 0.2 + phase) * 3, glow)
      l(11, -11, 6, -24, ink, 4)
      l(11, -11, 6, -24, glow, 2)
      star(6, -24, light)
    } else {
      for (let i = 0; i < 4; i++) r(-25 + i * 6, -3 + (i % 2), 3, 1, white)
    }
  } else {
    const jade = ride.id === 'jade',
      frost = ride.id === 'frost'
    const spine=(i:number)=>{
      const u=(i+26)/72
      return Math.round(5+Math.sin(phase-i*.15)*(1-u)*17-12*(1-u)**5-16*u**7)
    }
    // Tail curls up behind the wings. Dorsal scales and the white belly
    // follow the same articulated chain all the way into the neck.
    for (let pass = 0; pass < 3; pass++) {
      for (let i = -26; i <= 46; i++) {
        const u = (i+26) / 72,
          x = -62 + i * 2,
          y = spine(i)
        const size = Math.round(2 + Math.sin(u * 2.25) * 10)
        if (!pass) {
          d(x, y, size + 2, ink)
          if (i % 4 === 0 && i < 27) {
            p(ink, x - 7, y - size - 8, x + 5, y - size + 2, x - 4, y - size + 5)
            p(light, x - 5, y - size - 5, x + 3, y - size + 2, x - 2, y - size + 4)
          }
        } else if (pass === 1) {
          d(x, y, size, dark)
          d(x, y - 3, Math.max(1, size - 3), base)
        } else {
          if (i > -24) l(x, y + size - 4, x, y + size - 2, i % 4 ? light : glow, 2)
          if (i % 4 === 0 && i > -24) {
            r(x - 1, y - size + 1, 4, 2, light)
            if (i > 8) {
              l(x - 3, y - 3, x - 1, y - 1, dark)
              l(x - 1, y - 1, x + 1, y - 3, dark)
              r(x - 1, y, 2, 1, light)
            }
          }
        }
      }
    }
    const ty = spine(-26)
    p(ink,-123,ty-12,-112,ty-3,-108,ty+2,-121,ty+8,-118,ty)
    p(glow,-121,ty-8,-111,ty,-119,ty+5,-116,ty)
    for(let k=-22;k<0;k+=6){
      const x=-62+k*2, y=spine(k)
      l(x-4,y-3,x,y+1,light,2)
      l(x,y+1,x+4,y-3,glow,2)
      star(x+1,y-11+Math.sin(phase+k)*4,glow)
    }
    // A jointed swept wing, with three translucent-looking membrane panels.
    const h = -24 + Math.round(wave * 13)
    p(
      ink,
      -9,
      4,
      -23,
      h,
      -34,
      h - 4,
      -59,
      h - 1,
      -48,
      h + 8,
      -45,
      h + 16,
      -38,
      h + 13,
      -33,
      h + 19,
      -25,
      h + 16,
      -16,
      8,
    )
    p(
      dark,
      -12,
      1,
      -24,
      h + 2,
      -35,
      h - 2,
      -53,
      h,
      -46,
      h + 7,
      -44,
      h + 13,
      -37,
      h + 10,
      -32,
      h + 16,
      -25,
      h + 13,
      -17,
      5,
    )
    p(base, -14, -1, -26, h + 3, -35, h - 1, -51, h, -35, h + 7, -26, h + 7)
    p(light, -12, 2, -27, h + 3, -35, h - 1, -50, h, -35, h + 2, -29, h + 6)
    l(-31, h + 2, -44, h + 12, light)
    l(-30, h + 3, -32, h + 15, glow)
    l(-30, h + 3, -19, 3, glow)
    l(-29, h, -31, h - 5, ink, 3)
    l(-29, h, -31, h - 5, white)
    for (const x of [-14, 14]) {
      const y = Math.round((x < 0 ? 12 : 10) + Math.sin(phase + x * 0.1) * 2)
      d(x, y - 3, 8, ink)
      d(x, y - 3, 6, dark)
      d(x + 1, y - 5, 4, base)
      l(x - 2, y, x - 5, y + 7, ink, 9)
      l(x - 3, y + 7, x + 4, y + 7, ink, 8)
      l(x - 2, y, x - 5, y + 6, dark, 6)
      l(x - 3, y + 6, x + 4, y + 6, base, 5)
      for (let i = 0; i < 3; i++) l(x + i * 3, y + 6, x + i * 3 + 1, y + 9, white, 2)
    }
    c.save()
    c.translate(0, Math.round(wave * 2))
    // Swept horns, layered mane, brow, recessed mouth and individual fangs.
    for (const x of [38, 27]) {
      p(ink, x, -17, x - 10, -28, x - 13, -39, x - 2, -30, x + 8, -26, x + 10, -15)
      p(light, x + 1, -20, x - 7, -28, x - 10, -35, x, -28, x + 6, -25, x + 8, -19)
      l(x - 7, -32, x, -27, white, 2)
      if (jade) {
        l(x, -26, x + 2, -36, ink, 5)
        l(x, -26, x + 2, -36, glow, 3)
      }
    }
    for (let i = 0; i < 3; i++) {
      const y = -25 + i * 10
      p(ink, 30, y, 9 - i * 2, y - 4, 16, y + 6, 27, y + 10)
      p(frost ? light : base, 28, y + 2, 13 - i * 2, y - 1, 18, y + 5, 25, y + 7)
      l(15 - i * 2, y, 25, y + 4, glow, 2)
    }
    p(
      ink,
      18,
      -17,
      29,
      -24,
      44,
      -24,
      50,
      -20,
      52,
      -15,
      64,
      -13,
      66,
      -6,
      61,
      -2,
      52,
      -2,
      59,
      1,
      58,
      6,
      37,
      7,
      21,
      0,
      16,
      -8,
    )
    p(
      dark,
      20,
      -17,
      30,
      -22,
      42,
      -22,
      48,
      -18,
      50,
      -13,
      62,
      -11,
      64,
      -7,
      59,
      -4,
      35,
      -5,
      49,
      2,
      56,
      3,
      54,
      5,
      37,
      5,
      22,
      -2,
      18,
      -8,
    )
    p(base, 21, -16, 29, -21, 43, -22, 47, -18, 48, -12, 62, -11, 63, -7, 48, -7, 34, -9, 26, -6)
    p(light, 25, -3, 36, 0, 49, 3, 55, 3, 53, 5, 37, 5, 27, 1)
    p(ink, 27, -18, 44, -14, 46, -9, 41, -6, 33, -8)
    p(glow, 31, -15, 43, -13, 43, -9, 38, -9, 34, -11)
    r(39, -13, 2, 5, ink)
    r(41, -13, 2, 2, white)
    l(25, -20, 41, -16, light, 2)
    l(40, -21, 46, -19, white)
    l(50, -12, 60, -11, light, 2)
    r(57, -10, 3, 2, ink)
    l(40, -5, 61, -5, ink, 2)
    p(white, 47, -4, 50, -4, 48, 0)
    p(white, 55, -4, 58, -4, 56, 0)
    for (let i = 0; i < 3; i++) l(26 + i * 3, -9 + i, 22 + i * 3, -5 + i, light, 2)
    if (jade) {
      l(51, -9, 57, -15, glow)
      l(57, -15, 67, -16 + wave * 4, glow)
      l(42, 2, 52, 10, glow, 2)
      l(52, 10, 64, 8 + wave * 4, glow, 2)
    } else if (frost) {
      for (let i = 0; i < 3; i++) star(14 + i * 5, -15 + i * 9, glow)
      star(39, -23, light)
    } else {
      l(30, 1, 36, 9, glow, 2)
      l(35, 4, 43, 12, light, 2)
      for (let i = 0; i < 3; i++) r(64 + i * 3, -3 + Math.round(wave * i), 2, 1, glow)
    }
    c.restore()
  }
  // Secondary equipment is visible at race scale as well as in the hangar.
  if (ride.model === 'mech') {
    // A low-running scanner is still visible when the pilot occupies the upper seat.
    p(ink, -12, -23, 2, -20, 14, -24, 13, -12, 2, -8, -12, -11)
    p(glow, -10, -19, 1, -17, 13, -20, 11, -16, 2, -13, -8, -15)
    l(-7, -17, 2, -15, white)
    l(5, -16, 10, -18, white)
    for (let j = 0; j < 4; j++) r(-8 + 4 * j, -11, 2, 3, steel)
    if (ride.id === 'seraph') {
      for (let k = 0; k < 3; k++) {
        l(-25 - k * 4, -14, -48 - k * 6, -31 + k * 10, white, 2)
        star(-52 + k * 6, -12 + k * 8 + wave * 5, glow)
      }
      p(glow, -6, -25, -1, -35, 1, -28, 7, -33, 6, -25)
    }
    if (ride.id === 'oni') {
      l(51, -22, 58, -8, glow, 2)
      l(58, -8, 54, 1, light, 2)
      r(43, -9, 7, 10, ink)
      r(45, -8, 3, 7, glow)
    }
    for (let i = 0; i < 2; i++) r(-5 + 11 * i, -23, 4, 1, light)
  } else if (ride.model === 'gravity') {
    for (let j = 0; j < 3; j++) {
      const a = phase + 2.094 * j
      l(-28 + Math.cos(a) * 4, Math.sin(a) * 4, -28 + Math.cos(a + 0.7) * 10, Math.sin(a + 0.7) * 10, dark, 3)
    }
    d(-28, 0, 4, ink)
    d(-28, 0, 2, glow)
  } else if (ride.model === 'blink') {
    l(-17, -3, 4, -3, light, 2)
    panel(-9, -8, 21, 10, dark, light)
    l(-5, 0, 0, 6, ink, 3)
    d(1, 6, 4, ink)
    d(1, 6, 3, glow)
    r(-1, 4, 3, 2, white)
    l(44, -16, 49, -10, light, 2)
    if (ride.id === 'oracle')
      for (let j = 0; j < 8; j++) {
        const a = j * 0.79 + phase * 0.5
        star(-34 + 24 * Math.sin(a), 26 * Math.cos(a), glow)
      }
  } else if (ride.model === 'bike') {
    if (ride.id === 'sun') {
      p(ink, -6, 0, 6, -15, 18, -13, 15, -5, 2, 0)
      l(-1, -1, 7, -11, glow, 2)
      l(7, -11, 17, -11, light)
      for (let k = 0; k < 3; k++) {
        const y = 8 + k * 5
        l(24, y - 3, 12 + k * 6, y + 10, ink, 5)
        l(24, y - 3, 12 + k * 6, y + 10, light, 2)
      }
      reactor(-9, 5, 10)
      star(35, 4, glow)
    }
    panel(-30, -9, 17, 9, dark, light)
    for (let i = 0; i < 3; i++) r(-26 + i * 4, -6, 2, 3, glow)
    l(0, 12, 9, 10, steel, 2)
    l(10, 10, 16, 5, white)
    if (ride.id === 'race') {
      l(11, -18, 12, -30, ink, 2)
      p(ink, 11, -32, -14, -30, -5, -25, -11, -19, 12, -22)
      p(base, 10, -30, -11, -29, -3, -25, -8, -21, 10, -24)
      for (let i = 0; i < 4; i++) r(-3 + 3 * i, -29 + (i % 2) * 2, 3, 2, white)
    }
  } else if (ride.model === 'ray') {
    for (let j = 0; j < 3; j++) l(15 + j * 3, 1, 16 + j * 3, 4, dark)
    if (ride.id === 'nebula') {
      for (let j = 0; j < 48; j++) {
        const a = (j * Math.PI) / 24
        r(18 + 33 * Math.cos(a), -3 + 11 * Math.sin(a) - 6 * Math.cos(a), 2, 1, j % 4 ? glow : white)
      }
      for (let k = 0; k < 6; k++)
        star(-40 + Math.sin(phase + k * 1.1) * 12, Math.cos(phase + k * 1.1) * 16, k % 2 ? glow : light)
    } else if (ride.id === 'petal') {
      for (let i = 0; i < 6; i++) {
        const x = -63 + i * 6,
          y = 17 * Math.sin(i + phase)
        p(light, x, y, x + 5, y - 3, x + 4, y - 1, x + 6, y, x + 3, y + 3)
      }
    }
  } else if (ride.model === 'drake') {
    if (ride.id === 'frost') {
      for (let j = 0; j < 6; j++) {
        const x = -55 + j * 7,
          y = Math.round(5 + Math.sin(phase - (j * 3.5 + 4) * 0.15) * (1 - (30+j*3.5)/72) * 17 - 5 - j)
        p(ink, x - 6, y - 14, x + 3, y - 8, x + 5, y + 5, x - 1, y + 6)
        p(light, x - 4, y - 11, x + 2, y - 7, x + 3, y + 4, x, y + 3)
        l(x - 2, y - 8, x + 2, y + 2, base, 2)
      }
    } else if (ride.id === 'jade') {
      for (let j = 0; j < 3; j++) l(21 - j * 3, 3, 33 - j * 6, 16 + j, light, 2)
      d(45, 13 + wave * 3, 6, ink)
      d(45, 13 + wave * 3, 4, glow)
      star(44, 11 + wave * 3, white)
    } else {
      for (let j = 0; j < 4; j++) r(11 + j * 5, -5 + (j % 2) * 2, 3, 2, glow)
    }
  }
  // Three themed attachments follow each chassis, including its moving tail.
  const offset = { mech: -14, ray: -2, drake: 0, blink: 4, gravity: 1, bike: 9 }[ride.model]
  if (ride.id.startsWith('tide-')) {
    for (let j = 0; j < 4; j++) {
      const x = -17 - j * 6,
        y = offset + Math.round(Math.sin(phase + j) * 2)
      p(ink, x + 6, y + 6, x - 13, y - 17, x - 11, y - 3, x, y + 9)
      p(light, x + 3, y + 5, x - 11, y - 13, x - 9, y - 3, x, y + 6)
      l(x - 8, y - 8, x, y + 4, base, 2)
      star(x - 11, y - 13, glow)
    }
    for (let j = 0; j < 7; j++) d(-54 + j * 3, offset + Math.sin(j + phase) * 11, 1, glow)
  }
  if (ride.id.startsWith('thorn-')) {
    for (let j = 0; j < 5; j++) {
      const x = -14 - j * 7,
        y = offset + Math.round(5 * Math.sin(phase + j))
      p(ink, x + 3, y + 6, x - 3, y - 8, x - 17, y - 14, x - 11, y, x, y + 7)
      p(base, x, y + 3, x - 4, y - 7, x - 14, y - 11, x - 9, y, x, y + 5)
      l(x - 12, y - 9, x, y + 3, light)
      d(x, y + 3, 3, dark)
      d(x, y + 3, 2, glow)
    }
  }
  if (ride.id.startsWith('dawn-')) {
    const x = -30,
      y = offset - 3
    for (let j = 0; j < 12; j++) {
      const a = phase * 0.5 + (j * Math.PI) / 6
      l(x + Math.cos(a) * 14, y + Math.sin(a) * 14, x + Math.cos(a) * 21, y + Math.sin(a) * 21, light, 2)
    }
    d(x, y, 15, ink)
    d(x, y, 13, light)
    d(x, y, 11, dark)
    d(x, y, 8, base)
    d(x, y, 5, glow)
    star(x, y, white)
    for (let j = 0; j < 3; j++) {
      p(light, x - 5, y + j * 4, -65 + j * 6, y - 15 + j * 8, x - 7, y + 5 + j * 4)
      l(x - 11, y + 1 + j * 4, -62 + j * 6, y - 14 + j * 8, base)
    }
  }
  // Bevel large colour fields on the pixel grid. Cached once per pose.
  const bitmap = c.getImageData(0, 0, MW, MH)
  const pixels = bitmap.data,
    src = pixels.slice()
  for (let i = (MW + 1) * 4; i < src.length - (MW + 1) * 4; i += 4) {
    if (!src[i + 3] || src[i] + src[i + 1] + src[i + 2] < 120) continue
    const different = (a: number) =>
      Math.abs(src[i] - src[a]) + Math.abs(src[i + 1] - src[a + 1]) + Math.abs(src[i + 2] - src[a + 2]) > 60
    const edge = different(i - MW * 4) || different(i - 4),
      shade = different(i + MW * 4) || different(i + 4)
    const spec = ((Math.floor(i / 4) % MW) + Math.floor(i / (MW * 4)) * 0.55) % 24
    const lightness = edge && !shade ? 0.18 : shade && !edge ? -0.24 : spec < 2 ? 0.08 : 0
    for (let j = i; j < i + 3; j++) pixels[j] += lightness * (lightness > 0 ? 255 - src[j] : src[j])
  }
  c.putImageData(bitmap, 0, 0)
  frames.set(key, canvas)
  return canvas
}
