import { rule } from '@/lib/miniBalance'
import type { Profile } from '@/lib/miniGame'
import { stationStyles, lotLimit, maxLevel, validPlot, type StationStyle } from '@/lib/miniPort'
import { albumSet, scenes, sceneOpen } from '@/lib/miniAlbum'
import { type Parts, PARTS } from '@/lib/jetSets'
import { level, rarityScore } from '@/lib/miniPerks'
import { RIDES, rideById, type RideId } from '@/lib/jetMounts'
import { cardById, STARTER, type BeastLook } from '@/lib/starBeast'

export const friendKey = 'jetShowcase1'
export type Showcase = { best: number[]; look: BeastLook; ride: RideId; stations?: StationStyle[] }
export type BoardMessage =
  | { op: 'load'; track: number }
  | { op: 'select' | 'page'; index: number }
  | { op: 'close' }
export const pieceTiers = (look: Parts) => PARTS.map((s) => cardById(s + '-' + look[s])!.tier)
export function showcase(p: Profile): Showcase {
  let bestScore = -1,
    parts: Parts = STARTER
  const consider = (look: Parts) => {
    const score = rarityScore(pieceTiers(look))
    if (score > bestScore) {
      bestScore = score
      parts = look
    }
  }
  const sold = new Set(p.album.sold)
  p.album.keys.forEach((key) => {
    if (!sold.has(key)) consider(albumSet(key).parts)
  })
  let bg = scenes[0]
  scenes.forEach((c, i) => {
    if (sceneOpen(p.album, i) && level[c.tier] > level[bg.tier]) bg = c
  })
  const ride = RIDES.filter((r) => !r.price || p.rides.includes(r.id)).sort(
    (a, b) => (b.price ? rule('skin_' + b.id) : 0) - (a.price ? rule('skin_' + a.id) : 0),
  )[0]
  const { head, body, back } = parts
  return {
    best: p.best.slice(),
    look: { head, body, back, scene: bg.skin },
    ride: ride.id,
    stations: stationStyles(p.lots),
  }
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
