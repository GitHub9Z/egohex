import type { Rarity } from '@/lib/starBeast'
import { RANKS } from './rarityArt'
export function Rank({ tier }: { tier: Rarity }) {
  const { width, paths } = RANKS[tier]
  return (
    <svg
      role="img"
      aria-label={tier}
      className={'sb-rank rank-' + tier}
      viewBox={'0 0 ' + width + ' 11'}
      width={width * 2}
      height="22"
      shapeRendering="crispEdges"
    >
      {paths.map(({ color, d }) => (
        <path key={color} fill={color} d={d} />
      ))}
    </svg>
  )
}
