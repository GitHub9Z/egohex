function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function fibonacciSphere(count: number, radius: number) {
  const points: { x: number; y: number; z: number }[] = []
  const golden = Math.PI * (3 - Math.sqrt(5))
  const denom = Math.max(count - 1, 1)
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / denom) * 2
    const r = Math.sqrt(1 - y * y)
    const theta = golden * i
    points.push({
      x: Math.cos(theta) * r * radius,
      y: y * radius,
      z: Math.sin(theta) * r * radius,
    })
  }
  return points
}

/** 在均匀球面基础上做轻微扰动，间距略有不规律（同 seed 可复现） */
export function randomSphereLayout(count: number, radius: number, seed: number) {
  const rand = mulberry32(seed)
  const base = fibonacciSphere(count, radius)

  return base.map((p) => {
    const len = Math.hypot(p.x, p.y, p.z) || radius
    const nx = p.x / len
    const ny = p.y / len
    const nz = p.z / len

    const theta = Math.atan2(nz, nx) + (rand() - 0.5) * 0.32
    const phi = Math.acos(Math.max(-1, Math.min(1, ny))) + (rand() - 0.5) * 0.2
    const r = radius * (0.96 + rand() * 0.08)

    return {
      x: r * Math.sin(phi) * Math.cos(theta),
      y: r * Math.cos(phi),
      z: r * Math.sin(phi) * Math.sin(theta),
    }
  })
}