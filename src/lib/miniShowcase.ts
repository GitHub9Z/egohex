import { rule } from './miniBalance'
import type { Profile } from './miniGame'
import { albumSet, emptyAlbum, scenes, sceneOpen } from './miniAlbum'
import { type Parts, PARTS } from './jetSets'
import { level, rarityScore } from './miniPerks'
import { RIDES } from './jetMounts'
import { cardById, STARTER } from './starBeast'

export const pieceTiers = (look: Parts) => PARTS.map((s) => cardById(s + '-' + look[s])!.tier)
// A single owned outfit is public. Neither the full collection nor sold sets leave the server.
export function signatureStyle(p: Pick<Profile, 'album' | 'rides'>) {
  const album = p.album ?? emptyAlbum()
  let bestScore = -1,
    parts: Parts = STARTER
  const consider = (look: Parts) => {
    const score = rarityScore(pieceTiers(look))
    if (score > bestScore) {
      bestScore = score
      parts = look
    }
  }
  const sold = new Set(album.sold)
  album.keys?.forEach((key) => {
    if (!sold.has(key)) consider(albumSet(key).parts)
  })
  let bg = scenes[0]
  scenes.forEach((c, i) => {
    if (sceneOpen(album, i) && level[c.tier] > level[bg.tier]) bg = c
  })
  const ride = RIDES.filter((r) => !r.price || p.rides?.includes(r.id)).sort(
    (a, b) => (b.price ? rule('skin_' + b.id) : 0) - (a.price ? rule('skin_' + a.id) : 0),
  )[0]
  const { head, body, back } = parts
  return {
    look: { head, body, back, scene: bg.skin },
    ride: ride.id,
  }
}
