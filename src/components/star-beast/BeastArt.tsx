import { useLayoutEffect, useRef } from 'react'
import { JETS, jetPaths } from './jets'
import { landscape } from './landscapes'
import type { BeastLook, Slot } from '@/lib/starBeast'
import { artBounds, layers } from './pixelArt'
import './BeastArt.css'

export function Scenery({ skin }: { skin: BeastLook['scene'] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (ctx) ctx.drawImage(landscape(skin), 0, 0)
  }, [skin])
  return <canvas className="sb-landscape" aria-hidden="true" width="192" height="108" ref={canvas} />
}

export function BeastArt({ look, part, animate = false }: { look: BeastLook; part?: Slot; animate?: boolean }) {
  if (part === 'scene') return <Scenery skin={look.scene} />
  return (
    <svg
      className={'sb-art' + (animate ? ' sb-alive' : '')}
      aria-hidden="true"
      viewBox={artBounds(look, part).join(' ')}
      shapeRendering="crispEdges"
    >
      {(!part || part === 'back') && (
        <g className="sb-plume">
          {jetPaths(look.back, 1, 0.46).map((d, i) => (
            <path key={i} fill={JETS[look.back].colors[i]} d={d} />
          ))}
        </g>
      )}
      {layers(look, part).map(({ layer, runs }) => (
        <g className={'sb-' + layer} key={layer}>
          {runs.map((run) => (
            <path key={run.color} fill={run.color} d={run.d} />
          ))}
        </g>
      ))}
    </svg>
  )
}
