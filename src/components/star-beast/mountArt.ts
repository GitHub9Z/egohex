import { browserCanvas, type CanvasFactory } from './canvas'
import { RIDES, type Ride } from '@/lib/jetMounts'

const ink = '#140f2e',
  white = '#fffde7'
export const MW = 168,
  MH = 100,
  SADDLE_Y = 62,
  NOSE = 70
export const dragonWidth = (ride: Ride) => MW + (ride.model === 'drake' ? 34 : 0)

// Articulated in integer saddle coordinates. The flight and ground cycles
// share the same attachment point, even on the long, serpentine dragon.
const frames = new Map<string, HTMLCanvasElement>()
export function mountFrame(
  ride: Ride,
  tick: number,
  running = false,
  breathing = false,
  createCanvas = browserCanvas,
) {
  const frame = ((Math.floor(tick) % 36) + 36) % 36
  const key = [ride.id, frame, +running, +breathing].join('/')
  const cached = frames.get(key)
  if (cached) return cached
  const canvas = createCanvas()
  canvas.width = dragonWidth(ride)
  canvas.height = MH
  const c = canvas.getContext('2d')!
  c.translate(canvas.width - NOSE, SADDLE_Y)
  drawPose(ride, frame, running, breathing, (x, y, w, h, color) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  })
  // Hosts without pose sheets keep three full cycles, the same bound as the
  // sheets. A single cycle would evict on every frame once walking and
  // breathing alternate.
  const limit = createCanvas === browserCanvas ? 180 : 108
  if (frames.size >= limit) frames.delete(frames.keys().next().value!)
  frames.set(key, canvas)
  return canvas
}

type PaintRect = (x: number, y: number, w: number, h: number, color: string) => void
function drawPose(ride: Ride, frame: number, running: boolean, breathing: boolean, paint: PaintRect) {
  const [dark, base, light, glow] = ride.paint
  const phase = (frame * Math.PI) / 18
  const wave = Math.sin(phase)
  const { model } = ride
  const armor = model === 'mech',
    swift = model === 'bike',
    feather = model === 'ray'
  const long = model === 'drake',
    astral = model === 'gravity',
    spectral = model === 'blink'
  const style = RIDES.filter((r) => r.model === model).indexOf(ride)
  const tide = style === 3,
    thorn = style === 4,
    crown = style === 5
  let ox = 0,
    oy = 0
  function r(x: number, y: number, w: number, h: number, color: string) {
    paint(ox + Math.round(x), oy + Math.round(y), Math.round(w), Math.round(h), color)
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
  // Tapered bone, scale, tooth or feather, with its own lit edge.
  function blade(
    x: number,
    y: number,
    u: number,
    v: number,
    w: number,
    fill: string = base,
    edge: string = light,
  ) {
    const length = Math.hypot(u - x, v - y) || 1
    const a = ((v - y) / length) * w,
      b = ((x - u) / length) * w
    const k = x * 0.62 + u * 0.38,
      m = y * 0.62 + v * 0.38
    p(ink, x, y, k + a, m + b, u, v, k - a, m - b)
    p(fill, x, y, k + a * 0.69, m + b * 0.69, u, v, k - a * 0.7, m - b * 0.7)
    l(k - a * 0.55, m - b * 0.55, u, v, edge)
  }
  function halo(x: number, y: number, radius: number) {
    for (let i = 0; i < 76; i++) {
      const a = (i * Math.PI) / 38 + phase
      const u = x + Math.cos(a) * radius,
        v = y + Math.sin(a) * radius
      if (i % 19 === 0) star(u, v, glow)
      else if (i % 19 < 15) r(u, v, 2, 2, i % 3 ? glow : white)
    }
  }
  if (astral || crown) halo(31, -19, astral ? 28 : 24)
  if (spectral) {
    for (let j = 0; j < 5; j++) {
      const x = -75 + 19 * j
      const y = -19 + 11 * Math.sin(phase + j)
      d(x, y, 4, dark)
      d(x, y, 3, glow)
      star(x, y, white)
    }
  }

  function wing(far: boolean) {
    // Bend at the elbow and let the distal tips trail the downstroke.
    const flex = Math.sin(phase - (far ? 0.3 : 0))
    const lift = running ? 0.18 + wave * 0.06 : (1 + flex) * 0.5
    const hx = far ? 9 : -13
    const elbow = -23 - lift * 8
    const joint = -9 - lift * (armor ? 14 : 30)
    const span = armor ? 44 : feather ? 68 : swift ? 58 : 62
    const tip = -(span + lift * 6)
    const tipY = joint + (running ? 8 : 16 - lift * 31 + 5 * Math.cos(phase))
    const fill = far ? dark : base
    const rim = far ? base : light
    ox = hx
    if (armor) {
      for (let i = 0; i < 4; i++) blade(0, 4 - i * 2, tip + i * 8, tipY - i * 7, 8, fill, rim)
    } else if (spectral) {
      // The lunar pair curl inward like crescent moons around a floating orb.
      for (let j = 0; j < 3; j++) {
        const x = elbow - 6 - j * 7,
          y = joint + 6 + j * 5
        p(ink, 0, 4, x, y + 14, x - 11, y - 5, x - 9, y - 18, x + 8, y - 24, x - 1, y - 10, x + 6, y + 2)
        p(fill, 0, 1, x, y + 11, x - 9, y - 5, x - 7, y - 16, x + 4, y - 21, x - 3, y - 9, x + 4, y + 3)
        l(x - 8, y - 6, x - 6, y - 16, rim, 2)
        d(x - 3, y + 4, 2, glow)
      }
    } else if (astral) {
      for (let i = 0; i < 4; i++) {
        const u = tip + i * 9,
          v = tipY - 2 + i * 10
        blade(0, 5, u, v, 7, i % 2 === 0 ? fill : dark, rim)
        if (!far) blade(u + 8, v + 3, u - 4, v - 2, 4, glow, white)
      }
    } else if (feather) {
      for (let i = 6; i >= 0; i--) {
        const u = tip + 4 * i + 2 * Math.sin(i + phase)
        const v = tipY + ((joint - tipY + 26) * i) / 7 + 3 * Math.sin(i * 0.7 + phase)
        blade(-6, 0, u, v, 7, i % 2 ? fill : dark, rim)
        if (!far) l(u + 2, v, u + 8, v + 2, i % 2 ? glow : white, 2)
      }
      for (let i = 0; i < 4; i++) blade(-2, 3, elbow - 19 + i * 6, joint - 5 + i * 7, 7, fill, rim)
    } else {
      const a = tip + 16,
        b = tip + 29
      const low = 13 - lift * 15
      // Scalloped bat wing, with membrane stretched between three fingers.
      p(
        ink,
        0,
        8,
        elbow - 2,
        joint - 3,
        tip - 2,
        tipY - 2,
        a,
        tipY + 13,
        a + 2,
        low + 6,
        b,
        low,
        b + 5,
        low + 10,
        -14,
        low + 3,
        -7,
        12,
      )
      p(
        dark,
        0,
        5,
        elbow,
        joint,
        tip + 3,
        tipY + 1,
        a + 2,
        tipY + 10,
        a + 4,
        low,
        b,
        low - 3,
        b + 5,
        low + 6,
        -11,
        low,
      )
      p(fill, elbow, joint, tip + 4, tipY + 1, a + 2, tipY + 8, a, tipY + 4)
      for (const [x, y] of [
        [a + 2, low + 4],
        [b + 5, low + 8],
        [-9, 9],
      ]) {
        l(elbow, joint, x, y, ink, 3)
        l(elbow, joint, x, y, fill, 2)
      }
      if (swift) p(glow, elbow - 3, joint + 3, a + 2, tipY + 9, b, tipY + 10, b + 3, low - 2)
    }
    l(-2, 1, elbow, joint, ink, 6)
    l(-2, 1, elbow, joint, fill, 4)
    l(-4, 0, elbow, joint - 1, rim, 2)
    if (!armor) {
      if (!spectral) {
        l(elbow, joint, tip, tipY, ink, 4)
        l(elbow, joint - 1, tip, tipY, rim, 2)
      }
      blade(elbow + 2, joint + 3, elbow + 1, joint - 9, 4, rim, white)
    }
    if (!far) {
      d(elbow, joint, 4, ink)
      d(elbow, joint, 3, glow)
      r(elbow - 1, joint - 2, 2, 2, white)
      if (style === 1 || style === 2 || crown) {
        for (let j = 1; j <= 3; j++) d(elbow + j * 4, joint * (1 - j * 0.16), 2, style === 1 ? glow : light)
      }
    }
    ox = 0
  }
  if (!long && !spectral) wing(true)

  // Sine waves travel down the spine. Cross-sections get thinner towards
  // the tip, with ventral plates and a second, slower wave on the fins.
  const reach = long ? 111 : armor ? 64 : 79
  const tailY = (u: number) => (long ? 16 : 9) * Math.sin(phase - u * (long ? 8 : 4)) * u - u * u * 9 + 2
  const end = tailY(1)
  if (spectral || feather || tide) {
    for (let i = -1; i <= 1; i++)
      blade(-reach + 23, tailY(0.7), -reach - 12, end + i * 14, 6, i === 0 ? glow : base, light)
  } else if (armor) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      blade(-reach, end, -reach + Math.cos(a) * 18, end + Math.sin(a) * 18, 5)
    }
    d(-reach, end, 11, ink)
    d(-reach, end, 9, dark)
    d(-reach, end, 6, base)
    star(-reach, end, glow)
  } else {
    blade(-reach + 14, end, -reach - 13, end - 9, 7, glow, white)
    blade(-reach + 14, end, -reach - 8, end + 6, 5, base, light)
  }
  for (let i = reach; i >= 14; i -= long ? 8 : 10) {
    const u = i / reach,
      y = tailY(u) - 9 * (1 - u)
    blade(-i, y + 3, -i - 7, y - (thorn || long ? 12 : 7), 5, dark, glow)
  }
  for (let i = reach; i >= 8; i--) {
    const u = i / reach,
      y = tailY(u)
    const h = Math.round(3 + (1 - u) * (armor ? 13 : long ? 7 : 9))
    r(-i, y - h - 2, 2, h * 2 + 5, ink)
    r(-i, y - h, 2, h * 2 + 1, dark)
    r(-i, y - h, 2, h + 2, base)
    r(-i, y - h, 2, 1, light)
    r(-i, y + h * 0.52, 2, h * 0.45, i % 7 === 1 ? dark : light)
    if (i % 9 === 0) l(-i, y - 2, -i + 3, y + 2, glow, 2)
  }

  function leg(front: boolean, far: boolean) {
    const gait = phase * 2 + (far ? Math.PI : 0) + (front ? 2.5 : 0)
    const stride = running ? Math.sin(gait) * 9 : Math.sin(phase + (front ? 0 : 1)) * 2
    const x = (front ? 15 : -17) + (far ? 6 : 0)
    const ankle = x + (running ? stride : front ? -5 : -12)
    const ground = running ? 22 - 7 * Math.max(0, Math.cos(gait)) : (long ? 14 : 16) + stride
    const knee = x + (front ? -6 : 4) + stride * 0.55
    const shade = far ? dark : base
    const w = armor ? 8 : long ? 4 : 6
    l(x, 3, knee, 11, ink, w + 6)
    l(knee, 10, ankle, ground - 3, ink, w + 4)
    l(x, 3, knee, 11, shade, w + 2)
    l(knee, 10, ankle, ground - 3, shade, w)
    d(knee, 10, w, ink)
    d(knee, 10, w - 2, shade)
    if (!far) l(knee - 2, 8, knee + 2, 9, light, 2)
    r(ankle - w + 2, ground - 4, w + 10, 7, ink)
    r(ankle - w + 4, ground - 3, w + 6, 4, shade)
    for (let i = 0; i < 2; i++) r(ankle + 3 + i * 4, ground - 2, 3, 3, far ? base : light)
  }
  leg(false, true)
  leg(true, true)
  // Rib cage, layered scales and breastplate.
  for (let i = 0; i < 3; i++) {
    const color = [ink, dark, base][i]
    const h = (armor ? 16 : 12) - i * 2
    p(color, -32 + i * 2, 1, -20, -h, 15, -h - 1, 32, -6, 25, h - 3, 9, h + 2, -14, h, -24, h - 4)
  }
  p(light, -20, 6, 11, 7, 27, -6, 22, 7, 8, 12, -12, 10)
  for (let j = 0; j < 5; j++) l(j * 6 - 13, 6, j * 6 - 11, 11, dark, 1)
  if (!long) wing(false)
  leg(false, false)
  leg(true, false)
  if (armor) {
    for (const x of [-16, 14]) {
      d(x, 2, 11, ink)
      d(x, 2, 9, dark)
      d(x, 1, 7, base)
      blade(x, 8, x - 4, -13, 6, light, glow)
      d(x, 3, 3, ink)
      d(x, 3, 2, glow)
    }
  }
  // Curved neck. Each vertebra drives the mane and underside together.
  const headX = armor ? 37 : long ? 47 : swift ? 44 : 41
  const headY = (armor ? -8 : long ? -20 : swift ? -10 : -16) + Math.round(2.5 * Math.sin(phase + 0.7))
  const neck = (u: number) => ({
    x: 14 + (headX - 14) * u - (long ? 5 : 0) * Math.sin(u * Math.PI),
    y: headY * u + 3 * Math.sin(u * Math.PI * 2),
  })
  for (let j = 0; j < 5; j++) {
    const { x, y } = neck(j / 5)
    blade(x, y, x - 10, y - 15 - j, 6, dark, light)
  }
  const radius = armor ? 14 : long ? 9 : 11
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j <= 12; j++) {
      const { x, y } = neck(j / 12)
      d(x, y, radius - i * 2, [ink, dark, base][i])
    }
  }
  for (let j = 0; j < 6; j++) {
    const { x, y } = neck(j / 6)
    l(x + 3, y + radius - 4, x + radius - 3, y + 3, light, 3)
    if (j % 2 === 0) l(x - 3, y - 1, x + 1, y + 2, glow, 2)
  }
  ox = headX
  oy = headY
  // Horn profiles and facial silhouettes belong to the species. The six
  // skin lines add swept crests, auric crowns, gills, briars and diadems.
  if (long) {
    for (const n of [0, 7]) {
      l(-3 + n, -9, -13 + n, -24, ink, 5)
      l(-13 + n, -24, -21 + n, -26, ink, 5)
      l(-3 + n, -9, -13 + n, -24, glow, 3)
      l(-13 + n, -24, -21 + n, -26, glow, 3)
      l(-11 + n, -22, -11 + n, -31, light, 2)
      l(-8 + n, -16, -19 + n, -18, light, 2)
    }
  } else if (armor) {
    blade(-6, -5, -18, -26, 10, light, white)
    blade(7, -1, 14, -25, 8, glow, light)
  } else if (spectral) {
    blade(-3, -4, -18, -32, 8, dark, glow)
    blade(-4, -6, -27, -19, 6, light, white)
  } else {
    blade(0, -6, -23, swift ? -16 : -27, 6, light, white)
    blade(3, -6, astral ? 12 : -10, astral ? -33 : -23, 5, base, glow)
  }
  for (let i = 0; i < 3; i++)
    blade(-4, 1 + i * 3, -24 + i * 3, -12 + i * 10 + wave * 2, 6, i % 2 ? dark : base, feather ? white : glow)
  if (style === 1 || thorn) {
    for (let j = 0; j < 4; j++)
      blade(-6 + j * 4, -6, -16 + j * 6, -16 - j * (thorn ? 4 : 2), 5, thorn ? glow : light, white)
  } else if (style === 2 || crown) {
    for (let j = -1; j <= 1; j++) blade(-1 + j * 6, -8, -2 + j * 10, j === 0 ? -29 : -23, 5, glow, white)
    l(-11, -12, 9, -12, glow, 4)
    star(-1, -16, white)
  }
  const nose = long ? 19 : armor ? 22 : swift ? 23 : 18
  const jaw = breathing ? 6 + Math.round(wave * 1.5) : 0
  // Jaw opens independently of the skull during fire breath.
  p(ink, -11, 1, nose, 1, nose - 2, 10 + jaw, 6, 12 + jaw, -6, 9)
  p(dark, -8, 2, nose - 2, 3, nose - 4, 8 + jaw, 5, 10 + jaw, -4, 8)
  p(light, -4, 6, nose - 3, 6 + jaw, nose - 5, 9 + jaw, 5, 10 + jaw)
  if (breathing) p(glow, 1, 4, nose, 1, nose, 11, 6, 8)
  p(ink, -14, -3, -10, -13, 1, -16, 10, -12, 13, -6, nose - 1, -6, nose + 1, -1, nose, 6, 4, 6, -5, 9, -13, 5)
  p(base, -12, -4, -8, -11, 1, -14, 9, -10, 12, -4, nose - 2, -4, nose - 1, 3, 4, 3, -6, 6, -11, 4)
  p(dark, -12, -2, -4, 1, 9, 2, 3, 5, -7, 7, -12, 4)
  l(-7, -11, 1, -13, light, 2)
  l(2, -13, 8, -10, light, 2)
  l(12, -4, nose - 3, -4, light, 2)
  r(nose - 5, -2, 3, 2, ink)
  r(nose - 4, -3, 2, 1, white)
  blade(7, 4, 10, 9, 3, white, white)
  if (armor || swift) blade(nose - 6, 1, nose - 1, -13, 4, light, white)
  if (long || spectral) {
    for (let i = 0; i < 28; i++) r(nose - 3 - i, 3 + Math.sin(i * 0.25 + phase) * 3 + i * 0.46, 2, 2, glow)
  }
  if (feather || tide) for (let i = 0; i < 3; i++) blade(-8, 3, -20, 4 + i * 6, 3, light, white)
  // Deep brow, bright iris, slit pupil and single-pixel catchlight.
  p(ink, -9, -10, 4, -6, 8, -7, 6, 0, -2, 2, -7, -2)
  p(glow, -5, -7, 5, -5, 4, -1, -1, 0, -5, -3)
  r(1, -5, 2, 5, ink)
  r(-2, -5, 2, 2, white)
  l(-8, -11, 5, -7, armor ? light : white, 2)
  if (crown || style === 2) star(-7, -9, glow)
  if (astral) l(-6, 3, -1, 4, glow, 2)
  ox = oy = 0

  // Leather saddle and stirrup stay clear of the helmet.
  l(-11, -9, 9, -9, ink, 6)
  l(-11, -10, 9, -10, '#b85236', 3)
  l(-10, -12, 9, -12, '#ffd08a', 2)
  p(ink, -9, -8, 7, -8, 6, 1, -1, 6, -9, 0)
  p(dark, -7, -7, 5, -7, 4, 0, -1, 4, -7, -1)
  blade(-1, -7, -1, 3, 4, glow, white)
}

// One lazy 6 x 6 sheet per animation replaces 36 independent native canvases.
// Build only the poses actually seen. Walking and breathing use separate sheets.
// Poses are filled straight into their cell: ImageData uploads stall some hosts.
function poseSheet(ride: Ride, create: CanvasFactory, running: boolean, breathing: boolean) {
  const width = dragonWidth(ride)
  const sheet = create()
  sheet.width = width * 6
  sheet.height = MH * 6
  const c = sheet.getContext('2d')!
  const ready = new Uint8Array(36)
  return (target: CanvasRenderingContext2D, frame: number) => {
    const sx = (frame % 6) * width,
      sy = Math.floor(frame / 6) * MH
    if (!ready[frame]) {
      let ink = ''
      // Clip to the cell like the standalone pose canvas, so limbs never bleed
      // into a neighbouring pose. Every mount colour is opaque.
      drawPose(ride, frame, running, breathing, (x, y, w, h, color) => {
        x += width - NOSE
        y += SADDLE_Y
        const left = Math.max(0, x),
          right = Math.min(width, x + w),
          top = Math.max(0, y),
          bottom = Math.min(MH, y + h)
        if (right <= left || bottom <= top) return
        if (color !== ink) c.fillStyle = ink = color
        c.fillRect(sx + left, sy + top, right - left, bottom - top)
      })
      ready[frame] = 1
    }
    target.drawImage(sheet, sx, sy, width, MH, NOSE - width, -SADDLE_Y, width, MH)
  }
}
const atlases = new WeakMap<CanvasFactory, Map<string, ReturnType<typeof poseSheet>>>()
const unsupported = new WeakSet<CanvasFactory>()
export function paintMount(
  target: CanvasRenderingContext2D,
  ride: Ride,
  tick: number,
  running: boolean,
  breathing: boolean,
  create: CanvasFactory,
) {
  if (create !== browserCanvas && !unsupported.has(create)) {
    let cache = atlases.get(create)
    if (!cache) {
      cache = new Map()
      atlases.set(create, cache)
    }
    const key = ride.id + '/' + Number(running) + '/' + Number(breathing)
    try {
      let draw = cache.get(key)
      if (!draw) {
        draw = poseSheet(ride, create, running, breathing)
        // At most three sheets (under 9 MiB, including long dragons).
        if (cache.size >= 3) cache.delete(cache.keys().next().value!)
        cache.set(key, draw)
      }
      draw(target, ((Math.floor(tick) % 36) + 36) % 36)
      return
    } catch {
      // Some older hosts refuse large offscreen canvases. Keep the direct painter.
      cache.clear()
      unsupported.add(create)
    }
  }
  const frame = mountFrame(ride, tick, running, breathing, create)
  target.drawImage(frame, NOSE - frame.width, -SADDLE_Y)
}
