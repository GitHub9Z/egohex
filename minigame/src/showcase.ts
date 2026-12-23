import type { Profile } from '@/lib/miniGame'
import { stationStyles, lotLimit, maxLevel, validPlot, type StationStyle } from '@/lib/miniPort'
import { PARTS } from '@/lib/jetSets'
import { rideById, type RideId } from '@/lib/jetMounts'
import { cardById, type BeastLook } from '@/lib/starBeast'
import { signatureStyle } from '@/lib/miniShowcase'
export { pieceTiers } from '@/lib/miniShowcase'

export const friendKey = 'jetShowcase1'
export type Showcase = { best: number[]; look: BeastLook; ride: RideId; stations?: StationStyle[] }
export type BoardMessage =
  | { op: 'load'; track: number }
  | { op: 'select' | 'page'; index: number }
  | { op: 'close' }
export function showcase(p: Profile): Showcase {
  return { best: p.best.slice(), ...signatureStyle(p), stations: stationStyles(p.lots) }
}
export function readShowcase(value: string): Showcase | undefined {
  try {
    if (typeof value !== 'string' || value.length > 512) return
    const data = JSON.parse(value)
    if (
      !Array.isArray(data.best) ||
      data.best.length !== 4 ||
      !data.best.every((n: number) => Number.isSafeInteger(n) && n >= 0)
    )
      return
    if (
      !rideById(data.ride) ||
      ![...PARTS, 'scene'].every(
        (k) => typeof data.look?.[k] === 'string' && cardById(k + '-' + data.look[k]),
      )
    )
      return
    if (
      data.stations !== undefined &&
      (!Array.isArray(data.stations) ||
        data.stations.length > lotLimit ||
        !data.stations.every(
          (s: StationStyle) =>
            s && validPlot(s.id) && Number.isInteger(s.level) && s.level >= 1 && s.level <= maxLevel,
        ))
    )
      return
    return data
  } catch {
    return
  }
}
