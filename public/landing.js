// The scene is drawn once per reading mode, without an animation loop.
function landscape(canvas, night) {
  const c = canvas.getContext('2d')
  if (!c) return
  const w = 760
  const h = 600
  const water = 386
  const paper = night ? '#142326' : '#faf9f5'
  const mist = night ? '#708b90' : paper
  const ink = night ? '#081419' : '#223f3c'
  const light = night ? '#ffebc3' : '#ce5432'
  let seed = 518
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const jitter = n => (random() * 2 - 1) * n

  c.setTransform(2, 0, 0, 2, 0, 0)
  c.clearRect(0, 0, w, h)
  c.fillStyle = paper
  c.fillRect(0, 0, w, h)

  function fade(y1, y2, from, to) {
    const ramp = c.createLinearGradient(0, y1, 0, y2)
    ramp.addColorStop(0, from)
    ramp.addColorStop(1, to)
    return ramp
  }

  function stroke(x, y, endX, endY, width, color) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(endX, endY)
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }

  // Sun and drifting veils of mist.
  c.fillStyle = fade(60, 345, paper, night ? '#67818b' : '#f5eee3')
  c.fillRect(0, 0, w, water)
  c.beginPath()
  c.arc(437, 147, 61, 0, Math.PI * 2)
  c.fillStyle = fade(86, 212, light, night ? '#fffae0' : '#ee9964')
  c.fill()
  for (let i = 0; i < 240; i++) {
    const y = 161 + random() * 113
    const x = 435 + jitter(234)
    c.globalAlpha = random() * .17
    stroke(x, y, x + 35 + random() * 160, y + jitter(2), .3 + random() * 2.5, paper)
  }
  c.globalAlpha = 1

  // Subdivide each silhouette into increasingly fine, irregular ridges.
  function ridge(points, roughness, color, bottom, fog, trees = 0) {
    const heights = []
    function split(x1, y1, x2, y2) {
      if (x2 - x1 <= 1) {
        heights[x1] = y1
        return
      }
      const mid = (x1 + x2) >> 1
      const y = (y1 + y2) / 2 + jitter(roughness * (x2 - x1) ** .72)
      split(x1, y1, mid, y)
      split(mid, y, x2, y2)
    }
    for (let i = 1; i < points.length; i++) split(...points[i - 1], ...points[i])
    const left = points[0][0]
    const right = points.at(-1)[0]
    const top = Math.min(...points.map(p => p[1]))
    c.save()
    c.beginPath()
    c.moveTo(left, bottom)
    for (let x = left; x < right; x++) c.lineTo(x, heights[x])
    c.lineTo(right, bottom)
    c.closePath()
    c.clip()
    c.fillStyle = fade(top, bottom, color, fog)
    c.fillRect(0, 0, w, bottom)
    for (let x = left; x < right; x++) {
      const y = heights[x]
      const dx = (heights[Math.min(right - 1, x + 10)] - y) * 1.6
      c.globalAlpha = random() * .09
      stroke(x, y, x + dx + jitter(12), y + random() * 88, 1 + random() * 3, dx < 0 ? ink : mist)
    }
    c.restore()
    if (!trees) return
    for (let x = left; x < right; x += 2) {
      const height = Math.min(trees, (bottom - heights[x]) * 1.7) * (.16 + random() ** 2)
      if (height < 1) continue
      c.globalAlpha = .55 + random() * .43
      pine(x, heights[x] + height * .24, height, color)
    }
    c.globalAlpha = 1
  }

  function pine(x, y, height, color) {
    stroke(x, y, x, y - height, Math.max(.45, height / 60), color)
    const branches = Math.ceil(height * .7)
    for (let n = 0; n < branches; n++) {
      const t = n / branches
      const start = y - height * (1 - .74 * t)
      const reach = height * (.018 + .165 * t) * (.35 + random() * .65)
      for (const side of [-1, 1]) {
        stroke(x, start, x + side * reach, start + reach * (.5 + random()), .55 + t * height / 26, color)
      }
    }
  }

  const tones = night
    ? ['#819396', '#536f77', '#3f5a61', '#2a454c', '#192f34', '#112428']
    : ['#c6ceca', '#a2b4b1', '#78928f', '#526f6b', '#355553', '#233f3e']
  ridge([[0,278],[85,236],[142,251],[233,195],[282,228],[364,186],[421,219],[530,173],[621,198],[760,151]], .82, tones[0], 308, mist)
  ridge([[0,333],[189,318],[327,247],[373,266],[461,221],[498,224],[570,151],[629,189],[678,200],[760,242]], 1.05, tones[1], 348, mist)
  ridge([[0,280],[94,251],[159,278],[206,251],[260,293],[306,300],[404,362],[760,370]], .78, tones[2], water, mist)
  ridge([[0,370],[296,349],[400,318],[465,284],[517,298],[614,224],[653,236],[749,196],[760,207]], .8, tones[2], water, mist, 7)
  ridge([[0,266],[91,309],[163,324],[215,354],[301,373],[388,386]], .44, tones[3], water, tones[1], 12)
  ridge([[354,386],[449,363],[515,334],[541,331],[631,274],[686,284],[760,230]], .44, tones[3], water, tones[1], 16)
  ridge([[465,386],[515,374],[555,347],[598,335],[636,300],[715,281],[760,262]], .4, tones[4], water, tones[3], 32)
  ridge([[512,386],[576,361],[630,358],[711,317],[760,301]], .26, tones[5], water, tones[4], 44)
  for (const [x, y, height] of [[547,377,36],[567,371,54],[604,367,76],[620,368,46],[664,353,97]]) {
    pine(x, y, height, ink)
  }

  // Reflections break up and fade with distance from the shore.
  c.fillStyle = fade(water, 560, night ? '#51696f' : '#e2e9e5', paper)
  c.fillRect(0, water, w, h - water)
  // Copy the shore once, avoiding a full canvas copy for each reflected strip.
  const shore = document.createElement('canvas')
  shore.width = canvas.width
  shore.height = 335
  const reflection = shore.getContext('2d')
  if (reflection) {
    reflection.drawImage(canvas, 0, shore.height - water * 2)
    for (let row = 0; row < shore.height; row++) {
      const depth = row / shore.height
      c.globalAlpha = .59 * (1 - depth) ** 2
      c.drawImage(shore, 0, shore.height - row - 1, shore.width, 1, jitter(2 + depth * 46), water + row / 2, w, .5)
    }
  }
  for (let i = 0; i < 1250; i++) {
    const x = random() * w
    const y = water + 156 * random() ** 1.7
    c.globalAlpha = random() * .5
    stroke(x, y, x + 2 + random() * 58, y, random() * 1.8, random() > .17 ? paper : tones[2])
  }
  for (let i = 0; i < 120; i++) {
    const y = water + 151 * random()
    const x = 438 + jitter(12 + (y - water) * .2)
    c.globalAlpha = .06 + random() * .22
    stroke(x, y, x + random() * 16, y, .4 + random(), light)
  }
  c.globalAlpha = 1

  // A single lateen sail with a small wake.
  c.save()
  c.translate(303, 461)
  c.fillStyle = ink
  c.fill(new Path2D('M-37 -5 Q-12 -1 35 -6 L25 1 Q-1 4 -28 1Z'))
  stroke(-5, -72, -5, -3, 1.4, ink)
  c.fillStyle = night ? '#ecae76' : '#b03f23'
  c.fill(new Path2D('M-3 -69 Q6 -51 28 -14 L-3 -10 Q3 -39 -3 -69'))
  c.fillStyle = night ? '#f5d8a3' : '#dc794c'
  c.fill(new Path2D('M-8 -54 L-28 -12 L-8 -10Z'))
  for (let i = 0; i < 68; i++) {
    const d = random()
    c.globalAlpha = .45 * (1 - d)
    const x = jitter(30 - 22 * d)
    stroke(x, 3 + d * 41, x + random() * 16, 3 + d * 41, 1.1, d < .22 ? ink : light)
  }
  c.restore()

  c.fillStyle = night ? '#f0e5cb' : ink
  for (const [x, y, size, angle] of [[209,148,.66,.21],[237,125,.88,-.24],[263,147,.56,-.3],[285,105,.62,.26],[315,113,.39,-.3]]) {
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    c.scale(size,size)
    c.fill(new Path2D('M-16 -5 Q-6 -5 0 0 Q6 -7 16 -7 Q6 -5 0 4 Q-6 -3 -16 -5'))
    c.restore()
  }

  // Soften the edge of the print into the paper.
  c.save()
  c.globalCompositeOperation = 'destination-in'
  c.translate(388,304)
  c.scale(1,.735)
  const mask = c.createRadialGradient(0,0,188,0,0,371)
  mask.addColorStop(0,'#000')
  mask.addColorStop(.53,'#000d')
  mask.addColorStop(1,'#0000')
  c.fillStyle = mask
  c.fillRect(-400,-430,800,860)
  c.restore()
}

const toggle = document.querySelector('#night')
const year = document.querySelector('#year')
year.textContent = new Date().getFullYear()
function showNight(on) {
  document.documentElement.toggleAttribute('data-night', on)
  document.querySelector('meta[name="theme-color"]').content = on ? '#142326' : '#faf9f5'
  toggle.setAttribute('aria-pressed', String(on))
  toggle.title = on ? '切换到日间模式' : '切换到夜间模式'
  landscape(document.querySelector('canvas'), on)
}
let preference
try { preference = localStorage.getItem('blog-night') } catch {}
showNight(preference === null ? matchMedia('(prefers-color-scheme: dark)').matches : preference === 'true')
toggle.hidden = false
toggle.addEventListener('click', () => {
  const on = !document.documentElement.hasAttribute('data-night')
  showNight(on)
  try { localStorage.setItem('blog-night', String(on)) } catch {}
})
