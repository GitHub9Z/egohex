// Pixel-art raster for mounts. Parts are drawn back to front into a palette
// buffer as soft tubes, ellipses and flat shapes, each with pseudo-3D shading
// from one key light, a rim light and selective outlines. The finished pose is
// emitted as merged runs, so a sheet cell costs few native fills and never
// needs ImageData.

export type Tone = number

// Shadows drift towards violet and highlights towards warm white, as in hand
// shaded pixel art. Every ramp keeps the ride's own hue in the middle tones.
const night = [24, 10, 48],
  warm = [255, 247, 220]
function rgba(hex: string) {
  const n = parseInt(hex.slice(1, 7), 16)
  const a = hex.length > 7 ? parseInt(hex.slice(7, 9), 16) : 255
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a]
}
function hex([r, g, b]: number[], alpha = 255) {
  const s = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0')
  return '#' + s(r) + s(g) + s(b) + (alpha >= 255 ? '' : s(alpha))
}
export function mix(a: string, b: string, t: number) {
  const x = rgba(a),
    y = rgba(b)
  return hex(
    [0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t),
    x[3] + (y[3] - x[3]) * t,
  )
}
export const deepen = (c: string, t: number) => mix(c, hex(night, rgba(c)[3]), t)
export const brighten = (c: string, t: number) => mix(c, hex(warm, rgba(c)[3]), t)
export const alpha = (c: string, a: number) => hex(rgba(c), Math.round(a * 255))
// Rotate a colour's hue by a few degrees, for hue-shifted ramps.
export function shift(c: string, degrees: number) {
  const [r, g, b, a] = rgba(c)
  const k = Math.cos((degrees * Math.PI) / 180),
    s = Math.sin((degrees * Math.PI) / 180)
  const m = (1 - k) / 3,
    q = Math.sqrt(1 / 3) * s
  return hex(
    [
      r * (k + m) + g * (m - q) + b * (m + q),
      r * (m + q) + g * (k + m) + b * (m - q),
      r * (m - q) + g * (m + q) + b * (k + m),
    ],
    a,
  )
}

// `grain` adds a clustered value noise to the shading: hide, rock and bark
// read as surfaces instead of smooth plastic.
export type Material = { tones: Tone[]; rim: Tone; grain?: number }
// Pull a colour towards its own grey.
export function desaturate(c: string, t: number) {
  const [r, g, b, a] = rgba(c)
  const l = r * 0.3 + g * 0.59 + b * 0.11
  return hex([r + (l - r) * t, g + (l - g) * t, b + (l - b) * t], a)
}
export class Palette {
  readonly colors: string[] = ['']
  private lookup = new Map<string, Tone>()
  private blends = new Map<number, Tone>()
  tone(color: string): Tone {
    let i = this.lookup.get(color)
    if (i === undefined) {
      i = this.colors.length
      this.colors.push(color)
      this.lookup.set(color, i)
    }
    return i
  }
  // [outline, deep, shadow, base, light, high] from three key colours.
  ramp(dark: string, base: string, light: string, rim?: string): Material {
    return this.material(
      [
        deepen(shift(dark, -10), 0.62),
        deepen(shift(dark, -4), 0.18),
        mix(dark, base, 0.4),
        base,
        brighten(mix(base, light, 0.38), 0.04),
        brighten(mix(base, light, 0.78), 0.08),
      ],
      rim,
    )
  }
  material(colors: string[], rim?: string): Material {
    return { tones: colors.map((c) => this.tone(c)), rim: rim ? this.tone(rim) : 0 }
  }
  // A natural hide from the same three key colours: lower saturation, deeper
  // values and hue-shifted shadows. The outline is the hue's own darkest
  // shade, never black. Bright colours are kept for eyes, energy and accents.
  hide(dark: string, base: string, light: string, rim?: string, grain = 0.2): Material {
    // Deep values: the mid tone sits between the dark and base colours.
    const body = desaturate(mix(dark, base, 0.5), 0.3)
    const m = this.material(
      [
        desaturate(deepen(shift(dark, -14), 0.68), 0.15),
        desaturate(deepen(shift(dark, -10), 0.4), 0.2),
        desaturate(deepen(mix(shift(dark, -6), body, 0.4), 0.12), 0.25),
        body,
        desaturate(mix(body, shift(base, 6), 0.7), 0.24),
        desaturate(mix(shift(base, 8), light, 0.45), 0.25),
      ],
      rim,
    )
    m.grain = grain
    return m
  }
  // The same material one light level darker or brighter, for painted marks
  // that keep the form shading underneath.
  step(m: Material, by: number): Material {
    const n = m.tones.length
    return {
      tones: m.tones.map((_, i) => (i === 0 ? m.tones[0] : m.tones[Math.max(1, Math.min(n - 1, i + by))])),
      rim: m.rim,
    }
  }
  // Source-over composite of two palette entries, cached per pair.
  over(dst: Tone, src: Tone): Tone {
    const key = dst * 65536 + src
    let t = this.blends.get(key)
    if (t === undefined) {
      const d = rgba(this.colors[dst]),
        s = rgba(this.colors[src])
      const sa = s[3] / 255,
        da = d[3] / 255
      const oa = sa + da * (1 - sa)
      const c = [0, 1, 2].map((i) => (oa ? (s[i] * sa + d[i] * da * (1 - sa)) / oa : 0))
      t = this.tone(hex(c, oa * 255))
      this.blends.set(key, t)
    }
    return t
  }
}

// Key light from above and a little behind, slightly in front.
const LX = -0.3,
  LY = -0.8,
  LZ = 0.52
const bayer = [0, 0.5, 0.75, 0.25]
const DETAIL = 65535

export type Pattern = (t: number, v: number, x: number, y: number) => Material | Tone | null
export type PartOptions = {
  // Lift or sink every tone, for far limbs or bright plates.
  light?: number
  // Group members never draw inner lines against each other.
  group?: number
  outline?: 'full' | 'outer' | 'none'
  pattern?: Pattern
  // Smooth the tone bands with an ordered dither.
  dither?: boolean
  flat?: boolean
  // Composite over what is already drawn instead of replacing it.
  glass?: boolean
  // Polished surfaces get a pinpoint highlight.
  gloss?: boolean
  // Fixed light level for a flat part, from its own 3D normal.
  shine?: number
}

export class Raster {
  readonly pix: Uint16Array
  private own: Uint16Array
  private grp: Uint8Array
  private z: Float32Array
  private nx: Float32Array
  private ny: Float32Array
  private tt: Float32Array
  private vv: Float32Array
  private stamp: Uint32Array
  // Touched span of every row for the part being drawn.
  private lo: Int16Array
  private hi: Int16Array
  private gen = 0
  private part = 0
  private y0 = 0
  private y1 = 0
  palette?: Palette
  constructor(
    readonly w: number,
    readonly h: number,
    // Buffer position of the saddle, the origin of every rig coordinate.
    readonly ox: number,
    readonly oy: number,
  ) {
    const n = w * h
    this.pix = new Uint16Array(n)
    this.own = new Uint16Array(n)
    this.grp = new Uint8Array(n)
    this.z = new Float32Array(n)
    this.nx = new Float32Array(n)
    this.ny = new Float32Array(n)
    this.tt = new Float32Array(n)
    this.vv = new Float32Array(n)
    this.stamp = new Uint32Array(n)
    this.lo = new Int16Array(h).fill(w)
    this.hi = new Int16Array(h).fill(-1)
  }
  clear(palette: Palette) {
    this.palette = palette
    this.pix.fill(0)
    this.own.fill(0)
    this.grp.fill(0)
    this.part = 0
  }
  private begin() {
    this.gen++
    if (++this.part >= DETAIL) this.part = 1
    this.y0 = this.h
    this.y1 = -1
  }
  // Rows py and the span [a, b] were written by this part.
  private span(py: number, a: number, b: number) {
    if (a < this.lo[py]) this.lo[py] = a
    if (b > this.hi[py]) this.hi[py] = b
    if (py < this.y0) this.y0 = py
    if (py > this.y1) this.y1 = py
  }
  private capsule(ax: number, ay: number, ar: number, bx: number, by: number, br: number, ta: number, tb: number) {
    const { w, h, ox, oy, stamp, z, nx, ny, tt, vv, gen } = this
    const dx = bx - ax,
      dy = by - ay,
      dr = br - ar
    const len2 = dx * dx + dy * dy || 1e-6
    const inv = 1 / len2
    const len = Math.sqrt(len2)
    // Unit normal across the spine, pointing down the screen.
    let qx = -dy / len,
      qy = dx / len
    if (qy < 0 || (qy === 0 && qx < 0)) {
      qx = -qx
      qy = -qy
    }
    const dt = tb - ta
    const minY = Math.max(0, Math.floor(Math.min(ay - ar, by - br) + oy)),
      maxY = Math.min(h - 1, Math.ceil(Math.max(ay + ar, by + br) + oy))
    for (let py = minY; py <= maxY; py++) {
      const y = py - oy + 0.5
      // Parameters whose circle reaches this row bound the row's span.
      let u0 = 0,
        u1 = 1
      const k1 = dy + dr,
        m1 = y - ay - ar
      if (k1 > 1e-9) u0 = Math.max(u0, m1 / k1)
      else if (k1 < -1e-9) u1 = Math.min(u1, m1 / k1)
      else if (m1 > 0) continue
      const k2 = dy - dr,
        m2 = y - ay + ar
      if (k2 > 1e-9) u1 = Math.min(u1, m2 / k2)
      else if (k2 < -1e-9) u0 = Math.max(u0, m2 / k2)
      else if (m2 < 0) continue
      if (u0 > u1) continue
      const ra = ar + dr * u0,
        rb = ar + dr * u1
      const xa = ax + dx * u0,
        xb = ax + dx * u1
      const minX = Math.max(0, Math.floor(Math.min(xa - ra, xb - rb) + ox)),
        maxX = Math.min(w - 1, Math.ceil(Math.max(xa + ra, xb + rb) + ox))
      const row = py * w
      const ey0 = y - ay
      let a = w,
        b = -1
      for (let px = minX; px <= maxX; px++) {
        const ex0 = px - ox + 0.5 - ax
        let u = (ex0 * dx + ey0 * dy) * inv
        u = u < 0 ? 0 : u > 1 ? 1 : u
        const ex = ex0 - dx * u,
          ey = ey0 - dy * u
        const r = ar + dr * u
        const d2 = ex * ex + ey * ey
        const r2 = r * r
        if (d2 > r2) continue
        const zz = Math.sqrt(r2 - d2)
        const i = row + px
        if (stamp[i] === gen && z[i] >= zz) continue
        stamp[i] = gen
        z[i] = zz
        nx[i] = ex / r
        ny[i] = ey / r
        tt[i] = ta + dt * u
        vv[i] = (ex * qx + ey * qy) / r
        if (px < a) a = px
        b = px
      }
      if (b >= 0) this.span(py, a, b)
    }
  }
  // A tube through points [x, y, radius, ...]. t runs 0..1 along its length.
  tube(points: number[], material: Material, options: PartOptions = {}) {
    this.begin()
    const n = points.length / 3
    if (n === 1) this.capsule(points[0], points[1], points[2], points[0], points[1], points[2], 0, 0)
    else {
      let total = 0
      for (let i = 0; i + 1 < n; i++)
        total += Math.hypot(points[i * 3 + 3] - points[i * 3], points[i * 3 + 4] - points[i * 3 + 1])
      let at = 0
      for (let i = 0; i + 1 < n; i++) {
        const a = i * 3,
          b = a + 3
        const l = Math.hypot(points[b] - points[a], points[b + 1] - points[a + 1])
        this.capsule(
          points[a],
          points[a + 1],
          points[a + 2],
          points[b],
          points[b + 1],
          points[b + 2],
          at / (total || 1),
          (at + l) / (total || 1),
        )
        at += l
      }
    }
    this.finish(material, options)
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, angle: number, material: Material, options: PartOptions = {}) {
    this.begin()
    const { w, h, ox, oy, stamp, z, nx, ny, tt, vv, gen } = this
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const irx = 1 / rx,
      iry = 1 / ry
    // Row span from u^2 + v^2 <= 1 as a quadratic in x.
    const A = c * c * irx * irx + s * s * iry * iry
    const ext = Math.max(rx, ry) + 1
    const minY = Math.max(0, Math.floor(cy - ext + oy)),
      maxY = Math.min(h - 1, Math.ceil(cy + ext + oy))
    const depth = Math.min(rx, ry)
    for (let py = minY; py <= maxY; py++) {
      const y = py - oy + 0.5 - cy
      const B = 2 * y * c * s * (irx * irx - iry * iry)
      const C = y * y * (s * s * irx * irx + c * c * iry * iry) - 1
      const disc = B * B - 4 * A * C
      if (disc < 0) continue
      const root = Math.sqrt(disc)
      const xa = (-B - root) / (2 * A),
        xb = (-B + root) / (2 * A)
      const minX = Math.max(0, Math.floor(cx + xa + ox)),
        maxX = Math.min(w - 1, Math.ceil(cx + xb + ox))
      const row = py * w
      let a = w,
        b = -1
      for (let px = minX; px <= maxX; px++) {
        const x = px - ox + 0.5 - cx
        const u = (x * c + y * s) * irx,
          v = (-x * s + y * c) * iry
        const d2 = u * u + v * v
        if (d2 > 1) continue
        const zz = Math.sqrt(1 - d2) * depth
        const i = row + px
        if (stamp[i] === gen && z[i] >= zz) continue
        stamp[i] = gen
        z[i] = zz
        nx[i] = u * c - v * s
        ny[i] = u * s + v * c
        tt[i] = u * 0.5 + 0.5
        vv[i] = v
        if (px < a) a = px
        b = px
      }
      if (b >= 0) this.span(py, a, b)
    }
    this.finish(material, options)
  }
  // Flat membrane, fin or plate. The normal tilts towards (tiltX, tiltY).
  shape(points: number[], material: Material, options: PartOptions = {}, tiltX = 0, tiltY = -0.3) {
    this.begin()
    const { w, h, ox, oy, stamp, z, nx, ny, tt, vv, gen } = this
    let top = Infinity,
      bottom = -Infinity,
      left = Infinity,
      right = -Infinity
    for (let i = 0; i < points.length; i += 2) {
      if (points[i + 1] < top) top = points[i + 1]
      if (points[i + 1] > bottom) bottom = points[i + 1]
      if (points[i] < left) left = points[i]
      if (points[i] > right) right = points[i]
    }
    const ispan = 1 / Math.max(1, right - left),
      iheight = 2 / Math.max(1, bottom - top)
    const y0 = Math.max(0, Math.floor(top + oy)),
      y1 = Math.min(h - 1, Math.ceil(bottom + oy))
    const edges: number[] = []
    const count = points.length
    for (let py = y0; py <= y1; py++) {
      const y = py - oy + 0.5
      edges.length = 0
      for (let i = 0; i < count; i += 2) {
        const j = i + 2 < count ? i + 2 : 0
        const ya = points[i + 1],
          yb = points[j + 1]
        if ((ya <= y && yb > y) || (yb <= y && ya > y))
          edges.push(points[i] + ((points[j] - points[i]) * (y - ya)) / (yb - ya))
      }
      if (edges.length < 2) continue
      if (edges.length === 2) {
        if (edges[0] > edges[1]) edges.reverse()
      } else edges.sort((a, b) => a - b)
      const row = py * w
      const v = (y - top) * iheight - 1
      for (let k = 0; k + 1 < edges.length; k += 2) {
        const xa = Math.max(0, Math.ceil(edges[k] + ox - 0.5)),
          xb = Math.min(w - 1, Math.floor(edges[k + 1] + ox - 0.5))
        if (xb < xa) continue
        for (let px = xa; px <= xb; px++) {
          const i = row + px
          if (stamp[i] === gen && z[i] >= 1) continue
          stamp[i] = gen
          z[i] = 1
          nx[i] = tiltX
          ny[i] = tiltY
          tt[i] = (px - ox + 0.5 - left) * ispan
          vv[i] = v
        }
        this.span(py, xa, xb)
      }
    }
    this.finish(material, { ...options, flat: options.flat ?? true })
  }
  // A fan of triangles from an apex round a ring of points, one part. Each
  // triangle's pixels carry t = (index + 0.5) / count for a cheap pattern.
  fan(ax: number, ay: number, points: number[], material: Material, options: PartOptions = {}) {
    this.begin()
    const n = points.length / 2
    const tri: number[] = [0, 0, 0, 0, 0, 0]
    for (let i = 0; i < n; i++) {
      const b = i + 1 < n ? i + 1 : 0
      tri[0] = ax
      tri[1] = ay
      tri[2] = points[i * 2]
      tri[3] = points[i * 2 + 1]
      tri[4] = points[b * 2]
      tri[5] = points[b * 2 + 1]
      this.fill(tri, (i + 0.5) / n)
    }
    this.finish(material, { ...options, flat: true })
  }
  private fill(points: number[], t: number) {
    const { w, h, ox, oy, stamp, z, nx, ny, tt, vv, gen } = this
    let top = Infinity,
      bottom = -Infinity
    for (let i = 1; i < points.length; i += 2) {
      if (points[i] < top) top = points[i]
      if (points[i] > bottom) bottom = points[i]
    }
    const y0 = Math.max(0, Math.floor(top + oy)),
      y1 = Math.min(h - 1, Math.ceil(bottom + oy))
    const count = points.length
    for (let py = y0; py <= y1; py++) {
      const y = py - oy + 0.5
      let lo = Infinity,
        hi = -Infinity
      for (let i = 0; i < count; i += 2) {
        const j = i + 2 < count ? i + 2 : 0
        const ya = points[i + 1],
          yb = points[j + 1]
        if ((ya <= y && yb > y) || (yb <= y && ya > y)) {
          const x = points[i] + ((points[j] - points[i]) * (y - ya)) / (yb - ya)
          if (x < lo) lo = x
          if (x > hi) hi = x
        }
      }
      if (hi < lo) continue
      const xa = Math.max(0, Math.ceil(lo + ox - 0.5)),
        xb = Math.min(w - 1, Math.floor(hi + ox - 0.5))
      if (xb < xa) continue
      const row = py * w
      for (let px = xa; px <= xb; px++) {
        const i = row + px
        stamp[i] = gen
        z[i] = 1
        nx[i] = -0.3
        ny[i] = -0.8
        tt[i] = t
        vv[i] = 0
      }
      this.span(py, xa, xb)
    }
  }
  private finish(material: Material, options: PartOptions) {
    if (this.y1 < 0) return
    const { w, h, pix, own, grp, stamp, gen, lo, hi, nx, ny, tt, vv, ox, oy } = this
    const group = options.group ?? 0
    const lift = options.light ?? 0
    const outline = options.outline ?? 'full'
    const lines = outline !== 'none'
    const soft = outline === 'full'
    const glass = !!options.glass
    const pattern = options.pattern
    const flat = !!options.flat
    const shine = options.shine
    const dither = !!options.dither
    const gloss = !!options.gloss
    const palette = this.palette!
    const id = this.part
    const base = material.tones
    for (let py = this.y0; py <= this.y1; py++) {
      const a = lo[py],
        b = hi[py]
      lo[py] = w
      hi[py] = -1
      if (b < a) continue
      const row = py * w
      for (let px = a; px <= b; px++) {
        const i = row + px
        if (stamp[i] !== gen) continue
        let tone = 0
        if (lines) {
          // Selective outline: dark against empty space, a softer line against
          // other parts, none at all against members of the same group.
          let open = false,
            other = false
          if (px === 0 || px === w - 1 || py === 0 || py === h - 1) open = true
          else {
            let j = i - 1
            if (stamp[j] !== gen) {
              if (!pix[j]) open = true
              else if (!group || grp[j] !== group) other = true
            }
            j = i + 1
            if (stamp[j] !== gen) {
              if (!pix[j]) open = true
              else if (!group || grp[j] !== group) other = true
            }
            j = i - w
            if (stamp[j] !== gen) {
              if (!pix[j]) open = true
              else if (!group || grp[j] !== group) other = true
            }
            j = i + w
            if (stamp[j] !== gen) {
              if (!pix[j]) open = true
              else if (!group || grp[j] !== group) other = true
            }
          }
          if (open) {
            // The silhouette darkens towards the shadow side and softens
            // where the light falls on it, as a painter would line it.
            const l = nx[i] * LX + ny[i] * LY
            tone = base[l > 0.45 ? 2 : l > -0.25 ? 1 : 0]
          }
          else if (other && soft) tone = base[2]
        }
        if (!tone) {
          // Form shading, with an optional painted material on top.
          let tones = base,
            rim = material.rim,
            grain = material.grain
          let painted = false
          if (pattern) {
            const p = pattern(tt[i], vv[i], px - ox, py - oy)
            if (typeof p === 'number') {
              tone = p
              painted = true
            } else if (p) {
              tones = p.tones
              rim = p.rim
              grain = p.grain
            }
          }
          if (!painted) {
            const sx = nx[i],
              sy = ny[i]
            let light: number
            if (shine !== undefined) light = shine
            else if (flat) light = 0.16 + (sx * LX + sy * LY) * 0.5 - vv[i] * 0.14
            else {
              const nz2 = 1 - sx * sx - sy * sy
              const nz = nz2 > 0 ? Math.sqrt(nz2) : 0
              // Mostly the cross-section direction. The facing term only lifts
              // the core a little, so the mid tone dominates.
              light = (sx * LX + sy * LY) * 0.92 + nz * LZ * 0.46
              if (rim && nz < 0.42 && sx * 0.6 + sy * 0.8 > 0.62) {
                tone = rim
                painted = true
              }
            }
            if (!painted) {
              if (dither) light += (bayer[(py & 1) * 2 + (px & 1)] - 0.375) * 0.2
              if (grain) {
                // Two-pixel clusters, stable per screen position.
                const h = (((px >> 1) * 73856093) ^ ((py >> 1) * 19349663) ^ ((px + py) >> 2) * 83492791) & 1023
                light += (h / 1023 - 0.5) * grain
              }
              light += lift
              const k = light > 0.79 ? 5 : light > 0.52 ? 4 : light > 0.02 ? 3 : light > -0.4 ? 2 : 1
              tone = gloss && light > 0.8 && tones.length > 6 ? tones[6] : tones[k < tones.length ? k : tones.length - 1]
            }
          }
        }
        if (!tone) continue
        if (glass && pix[i]) tone = palette.over(pix[i], tone)
        pix[i] = tone
        own[i] = id
        grp[i] = group
      }
    }
  }
  // Direct pixels for eyes, sparks and fine highlights. Cleanup never touches them.
  dot(x: number, y: number, tone: Tone, size = 1) {
    const px0 = Math.round(x + this.ox - size / 2),
      py0 = Math.round(y + this.oy - size / 2)
    for (let py = py0; py < py0 + size; py++)
      for (let px = px0; px < px0 + size; px++) {
        if (px < 0 || py < 0 || px >= this.w || py >= this.h) continue
        const i = py * this.w + px
        this.pix[i] = tone
        this.own[i] = DETAIL
        this.grp[i] = 0
      }
  }
  // Composite a translucent pixel, for glows and auras.
  wash(x: number, y: number, tone: Tone) {
    const px = Math.round(x + this.ox - 0.5),
      py = Math.round(y + this.oy - 0.5)
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return
    const i = py * this.w + px
    this.pix[i] = this.pix[i] ? this.palette!.over(this.pix[i], tone) : tone
  }
  line(ax: number, ay: number, bx: number, by: number, tone: Tone, size = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))))
    for (let i = 0; i <= n; i++) this.dot(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, tone, size)
  }
  // Remove single-pixel specks inside a part: a pixel unlike all four
  // neighbours of one part that agree with each other.
  polish() {
    const { w, h, pix, own } = this
    for (let y = 1; y < h - 1; y++) {
      const row = y * w
      for (let x = 1; x < w - 1; x++) {
        const i = row + x
        const c = pix[i]
        if (!c) continue
        const l = pix[i - 1]
        if (l === c || l !== pix[i + 1] || l !== pix[i - w] || l !== pix[i + w]) continue
        const o = own[i]
        if (o === DETAIL) continue
        if (own[i - 1] === o && own[i + 1] === o && own[i - w] === o && own[i + w] === o) pix[i] = l
      }
    }
  }
  // Emit horizontal runs, extending identical runs of the row above downwards.
  emit(paint: (x: number, y: number, w: number, h: number, color: string) => void) {
    const { w, h, pix } = this
    const colors = this.palette!.colors
    // Open runs of the previous row as parallel arrays: x, width, colour, top.
    let ox = new Int16Array(w),
      ow = new Int16Array(w),
      oc = new Uint16Array(w),
      ot = new Int16Array(w)
    let nx = new Int16Array(w),
      nw = new Int16Array(w),
      nc = new Uint16Array(w),
      nt = new Int16Array(w)
    let open = 0
    for (let y = 0; y <= h; y++) {
      let next = 0,
        k = 0
      const row = y * w
      for (let x = 0; y < h && x < w; ) {
        const c = pix[row + x]
        let e = x + 1
        while (e < w && pix[row + e] === c) e++
        if (c) {
          while (k < open && ox[k] < x) {
            paint(ox[k], ot[k], ow[k], y - ot[k], colors[oc[k]])
            k++
          }
          if (k < open && ox[k] === x && ow[k] === e - x && oc[k] === c) {
            nx[next] = x
            nw[next] = e - x
            nc[next] = c
            nt[next] = ot[k]
            k++
          } else {
            nx[next] = x
            nw[next] = e - x
            nc[next] = c
            nt[next] = y
          }
          next++
        }
        x = e
      }
      while (k < open) {
        paint(ox[k], ot[k], ow[k], y - ot[k], colors[oc[k]])
        k++
      }
      ;[ox, nx] = [nx, ox]
      ;[ow, nw] = [nw, ow]
      ;[oc, nc] = [nc, oc]
      ;[ot, nt] = [nt, ot]
      open = next
    }
  }
}

// Two-bone limb. Returns the middle joint. With `bend` +1 a downward limb
// puts its joint in front (+x), like a bird's knee; -1 puts it behind.
export function knee(hx: number, hy: number, fx: number, fy: number, upper: number, lower: number, bend: number) {
  const dx = fx - hx,
    dy = fy - hy
  const dist = Math.hypot(dx, dy) || 1
  const d = Math.min(upper + lower - 0.01, Math.max(Math.abs(upper - lower) + 0.01, dist))
  const a = (upper * upper - lower * lower + d * d) / (2 * d)
  const hgt = Math.sqrt(Math.max(0, upper * upper - a * a))
  const ux = dx / dist,
    uy = dy / dist
  return [hx + ux * a + uy * hgt * bend, hy + uy * a - ux * hgt * bend]
}
// Points along a chain that bends a little more at every link, like a tail
// or neck. `angles` are absolute link directions in radians.
export function chain(x: number, y: number, angles: number[], lengths: number[], radii: number[]) {
  const out = [x, y, radii[0]]
  for (let i = 0; i < angles.length; i++) {
    x += Math.cos(angles[i]) * lengths[i]
    y += Math.sin(angles[i]) * lengths[i]
    out.push(x, y, radii[i + 1])
  }
  return out
}
// A pointed leaf, feather or flame tongue from its base towards its tip.
export function leaf(x: number, y: number, angle: number, length: number, width: number, bend = 0, steps = 6) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const left: number[] = [],
    right: number[] = []
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    // Widest a third of the way out, bending sideways towards the tip.
    const half = width * Math.sin(Math.PI * Math.pow(u, 0.7)) * 0.5
    const off = bend * u * u * length
    const ax = u * length,
      ay = off
    left.push(x + ax * c - (ay - half) * s, y + ax * s + (ay - half) * c)
    right.push(x + ax * c - (ay + half) * s, y + ax * s + (ay + half) * c)
  }
  const pts: number[] = []
  for (let i = 0; i < left.length; i += 2) pts.push(left[i], left[i + 1])
  for (let i = right.length - 2; i >= 0; i -= 2) pts.push(right[i], right[i + 1])
  return pts
}
export const ease = (t: number) => t * t * (3 - 2 * t)
export const wrap = (t: number) => ((t % 1) + 1) % 1
export const TAU = Math.PI * 2
