export type SphereLayoutItem = {
  slot: number
  x: number
  y: number
  z: number
}

export type SphereProjected = SphereLayoutItem & {
  scale: number
  opacity: number
  interactive: boolean
  drawZ: number
}

function rotateY(x: number, z: number, rad: number) {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return { x: x * c + z * s, z: -x * s + z * c }
}

function rotateX(y: number, z: number, rad: number) {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return { y: y * c - z * s, z: y * s + z * c }
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function projectSphereTiles(
  items: SphereLayoutItem[],
  rotX: number,
  rotY: number,
  radius: number,
  hemisphereFade: number,
): SphereProjected[] {
  const out: SphereProjected[] = []
  for (const item of items) {
    const y1 = rotateX(item.y, item.z, rotX)
    const x1 = rotateY(item.x, y1.z, rotY)
    const y = y1.y
    const x = x1.x
    const z = x1.z
    const hemisphere = smoothstep(0, hemisphereFade, z)
    const depth = Math.max(0, z)
    const depthMix = 0.55 + Math.min(1, depth / radius) * 0.45
    const opacity = hemisphere * depthMix
    const scale = (0.82 + Math.min(1, depth / radius) * 0.22) * (0.35 + 0.65 * hemisphere)
    const interactive = opacity > 0.12
    out.push({
      ...item,
      x,
      y,
      z,
      scale,
      opacity,
      interactive,
      drawZ: Math.round(z + radius),
    })
  }
  return out
}