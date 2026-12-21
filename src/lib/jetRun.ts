// Fixed 60 Hz simulation. Viewport, costume, frame rate and visual effects never
// change the course or the collision boxes. The server replays only input edges.
export const HZ = 60
export const MAX_TICKS = HZ * 90
export const GOAL = 100
// Basis points keep the displayed odds and server lottery identical.
export function runOdds(meters: number) {
  if (meters < GOAL) return 0
  const extra = Math.min(800, meters - GOAL)
  return 2500 + 15 * Math.min(extra, 200) + 5 * Math.max(0, extra - 200)
}
export const percent = (bp: number) => Number((bp / 100).toFixed(2)) + '%'
// Conditional on a win. A single uniform roll covers both the hit and the amount.
export const AMOUNTS = [850, 120, 25, 4, 1] as const
export const LOT_SIZE = 10000 * 1000
export function runPrize(chance: number, roll: number) {
  if (!Number.isInteger(roll) || roll < 0 || roll >= LOT_SIZE) throw new RangeError('Invalid roll')
  for (const [index, weight] of AMOUNTS.entries()) {
    roll -= chance * weight
    if (roll < 0) return index + 1
  }
  return 0
}
export const HEIGHT = 240
export const PILOT_X = 48
export const FLOOR = 213
export const CHARGE = 3
export type RunStats = { best: number; claimed: boolean }
export type Ticket = RunStats & { id: string; seed: number }
export type Receipt = RunStats & { meters: number; chance: number; award?: number; dailyFlight?: number }
export type Trace = { id: string; ticks: number; edges: number[] }
type Gate = { x: number; y: number; gap: number; picked: boolean; broken: boolean }

export function newRun(seed: number) {
  const gates: Gate[] = []
  let center = 139
  for (let i = 0; i < 85; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const target = 78 + ((seed >>> 16) % 85)
    if (i) center += Math.max(-60, Math.min(60, target - center))
    gates.push({
      x: 180 + i * 146,
      y: center,
      gap: Math.max(36, 57 - Math.floor(i / 2)),
      picked: false,
      broken: false,
    })
  }
  return {
    gates,
    next: 0,
    tick: 0,
    scroll: 0,
    meters: 0,
    y: 127,
    vy: 0,
    charge: 0,
    hit: -100,
    pickup: -100,
    ended: false,
    crashed: false,
  }
}
export type Run = ReturnType<typeof newRun>

export function advance(s: Run, thrust: boolean) {
  if (s.ended) return
  s.tick++
  s.meters = Math.floor(s.tick / (HZ / 10))
  s.scroll += (84 + Math.min(52, s.tick / HZ)) / HZ
  if (thrust && s.y === FLOOR) s.vy = -67
  s.vy = Math.max(-140, Math.min(140, s.vy + (thrust ? -385 : 335) / HZ))
  s.y += s.vy / HZ
  if (s.y < 24 || s.y > FLOOR) {
    s.y = Math.max(24, Math.min(FLOOR, s.y))
    s.vy = 0
  }

  const gate = s.gates[s.next]
  const dx = gate.x - s.scroll - PILOT_X
  const dy = Math.abs(s.y - gate.y)
  if (dx < -20) s.next++
  else if (dx <= 20 && !gate.broken) {
    if (dy > gate.gap - 10) {
      if (s.charge < CHARGE) s.crashed = true
      else {
        gate.broken = true
        s.hit = s.tick
        s.charge = 0
      }
    } else if (!gate.picked && Math.abs(dx) <= 12 && dy <= 16 && s.charge < CHARGE) {
      gate.picked = true
      s.charge++
      s.pickup = s.tick
    }
  }
  s.ended = s.crashed || s.tick === MAX_TICKS
}

export function replay(seed: number, { ticks, edges }: Trace) {
  if (
    !Number.isInteger(ticks) ||
    ticks < 1 ||
    ticks > MAX_TICKS ||
    !Array.isArray(edges) ||
    edges.length > ticks ||
    edges.some((t, i) => !Number.isInteger(t) || t < 0 || t >= ticks || (i && t <= edges[i - 1]))
  )
    return null
  const s = newRun(seed)
  let i = 0
  while (s.tick < ticks && !s.ended) {
    if (edges[i] === s.tick) i++
    advance(s, i % 2 === 1)
  }
  return s.tick === ticks && s.ended ? s.meters : null
}
