// The pack and this pixel layer share one animation clock. Zero is the
// instant the card is edge-on, just before the gold face comes into view.
export function goldBurst(canvas: HTMLCanvasElement, viewport: HTMLElement) {
  const c = canvas.getContext('2d')!
  const tau = 2 * Math.PI
  const colors = ['#fffde1', '#fff47f', '#ffcd2f', '#ff8e2c']
  let x = 0,
    y = 0,
    radius = 0
  function resize() {
    const area = canvas.getBoundingClientRect(),
      card = viewport.getBoundingClientRect()
    const unit = Math.max(2, area.height / 284, area.width / 600)
    canvas.width = Math.round(area.width / unit)
    canvas.height = Math.round(area.height / unit)
    x = Math.round((card.left + card.width / 2 - area.left) / unit)
    y = Math.round((card.top + card.height / 2 - area.top) / unit)
    radius = (card.width / unit) * 0.36
    if (last !== undefined) draw(last)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  observer.observe(viewport)
  let last: number | undefined
  resize()

  function star(cx: number, cy: number, size: number, tone: string) {
    const a = Math.round(cx),
      b = Math.round(cy),
      s = Math.round(size)
    c.fillStyle = tone
    c.fillRect(a - s, b, 2 * s + 1, 1)
    c.fillRect(a, b - s, 1, 2 * s + 1)
    if (s >= 3) c.fillRect(a - 1, b - 1, 3, 3)
    if (s >= 5) {
      c.fillRect(a - 2, b - 1, 5, 3)
      c.fillRect(a - 1, b - 2, 3, 5)
      c.fillStyle = '#fff'
      c.fillRect(a - 1, b - 1, 3, 3)
    }
  }

  function draw(time: number) {
    last = time
    const { width: w, height: h } = canvas
    const reach = Math.hypot(w, h)
    const charge = Math.max(0, 1 + time / 0.55)
    const flash = Math.max(0, 1 - time / 0.56)
    c.clearRect(0, 0, w, h)
    c.save()
    if (time < 0) {
      // Pull flecks inward, then collapse the light into a vertical seam.
      c.globalAlpha = charge * 0.82
      c.fillStyle = '#10091e'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 64; i++) {
        const a = i * 2.39996
        const d = radius * (0.12 + (1 - charge) * (1 + (i % 8)))
        star(x + d * Math.cos(a), y + d * Math.sin(a), i % 3, colors[i % 4])
      }
      c.fillStyle = '#fff7a8'
      c.fillRect(x - 1, y - (h * charge) / 2, 3, h * charge)
      c.restore()
      return
    }

    const glow = c.createRadialGradient(x, y, 0, x, y, Math.max(radius * 3.1, 1))
    glow.addColorStop(0, '#fffbd7')
    glow.addColorStop(0.29, '#ffbf27')
    glow.addColorStop(0.55, '#b94919')
    glow.addColorStop(1, '#1f1028')
    c.fillStyle = glow
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 34; i++) {
      const a = (tau * i) / 34 + time * 0.19
      const span = 0.014 + (i % 4) * 0.015
      c.fillStyle = i % 2 ? '#ffe570' : '#ffb52e'
      c.globalAlpha = 0.13 + flash * 0.52
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + reach * Math.cos(a - span), y + reach * Math.sin(a - span))
      c.lineTo(x + reach * Math.cos(a + span), y + reach * Math.sin(a + span))
      c.fill()
    }
    if (flash > 0) {
      c.globalAlpha = flash * 0.84
      c.fillStyle = '#fffad4'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#fff'
      c.fillRect(x - 4 * flash, 0, 8 * flash, h)
      c.fillRect(0, y - 2 * flash, w, 4 * flash)
      for (let i = 0; i < 300; i++) {
        const a = (i * tau) / 300
        const d = radius * (0.42 + 3.6 * (1 - flash ** 2))
        c.fillRect(Math.round(x + d * Math.cos(a)), Math.round(y + d * Math.sin(a)), 3, 3)
      }
    }
    // Short firework trails, then outward-moving confetti under gravity.
    c.globalAlpha = 1
    for (let i = 0; i < 110; i++) {
      const t = time - (i % 6) * 0.044
      if (t < 0 || t > 2.5) continue
      const a = i * 2.39996
      const speed = radius * (2.8 + (i % 11) * 0.39)
      const vx = speed * Math.cos(a),
        vy = speed * Math.sin(a) - radius * 1.6
      const cx = x + vx * t,
        cy = y + vy * t + radius * 4 * t * t
      if (cx < -7 || cx > w + 7 || cy < -7 || cy > h + 7) continue
      if (i % 5 === 0) star(cx, cy, 4, colors[i % 3])
      else {
        c.fillStyle = colors[i % 4]
        c.fillRect(Math.round(cx), Math.round(cy), Math.round(2 + Math.sin(17 * t + i)), (i % 3) + 1)
      }
    }
    // The loop settles to a sparse, slow drift behind the card.
    for (let i = 0; i < 70; i++) {
      const cx = ((i * 0.61803399) % 1) * w
      const cy = h - ((i * 113 + time * (5 + (i % 11))) % h)
      const size = Math.max(0, Math.sin(time * 2.6 + i * 1.7)) ** 4
      star(cx, cy, size * ((i % 3) + 3), colors[i % 4])
    }
    c.restore()
  }
  return { draw, dispose: () => observer.disconnect() }
}
