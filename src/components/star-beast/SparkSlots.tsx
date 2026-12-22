import { useRef, type PointerEvent } from 'react'
import { percent, SLOT_LINES, type Receipt } from '@/lib/jetRun'
import './SparkSlots.css'

// A matching triple has exactly one payout. Decorative reel movement never
// samples rewards. The settled server receipt supplies the one winning line.
const symbols = {
  berry: [
    '樱桃',
    '#c1244d',
    '#ff4d62',
    'M2 8h6v6H2zM9 9h5v6H9z',
    'M2 8h5v4H2zM9 9h4v4H9z',
    'M4 8V6h2V4h2V2h6v3h-4v4H9V5H7v2H6v1z',
    'M3 9h2v1H3zM10 10h2v1h-2z',
  ],
  bolt: [
    '闪电',
    '#ea681d',
    '#ffce27',
    'M8 1h6L9 7h4L3 16l3-6H2z',
    'M8 1h4L7 8h3l-6 6 3-6H3z',
    '',
    'M8 3h1v2H8zM6 5h2v1H6z',
  ],
  gem: [
    '晶钻',
    '#2456d7',
    '#22cbff',
    'M1 6l3-4h8l3 4-7 9z',
    'M1 6l3-4h8l3 4zM5 7h6l-3 7z',
    '',
    'M4 3h3v2H4zM7 7h2v3H7z',
  ],
  crown: [
    '王冠',
    '#d84388',
    '#fd9ec6',
    'M1 3l4 4 3-6 3 6 4-4-2 10H3z',
    'M1 3l4 4 3-6 3 6 4-4-2 7H3zM3 12h10v2H3z',
    '',
    'M7 6h2v3H7zM4 12h5v1H4z',
  ],
  flame: [
    '火焰',
    '#e52f27',
    '#ff8b18',
    'M7 0l5 7 2-3v8l-3 3H5l-4-4V6l3 2z',
    'M8 4l3 6 2-1-2 5H5l-2-4 3 1z',
    '',
    'M8 8l2 5-2 2-2-2z',
  ],
} as const
function Icon({ index }: { index: number }) {
  const [name, edge, light, shape, shine, leaf, gloss] = symbols[SLOT_LINES[index].symbol]
  return (
    <svg viewBox="-1 -1 18 18" aria-hidden="true" shapeRendering="crispEdges">
      <title>{name}</title>
      <path d={shape} fill={edge} stroke="#301b3c" strokeWidth={2} strokeLinejoin="round" paintOrder="stroke" />
      <path d={shine} fill={light} />
      {leaf && <path d={leaf} fill="#24af6b" stroke="#221f3f" strokeWidth={1} />}
      <path d={gloss} fill="#fff9ad" />
    </svg>
  )
}
const cycle = [0, 1, 2, 3, 4, 0, 1, 2, 3, 4]
export function SparkSlots({
  result,
  rolling,
  stopped,
  outcome,
  spin,
}: {
  result: Receipt
  rolling: boolean
  stopped: number
  outcome?: number
  spin: () => void
}) {
  const pull = useRef<{ id: number; start: number; moved: boolean } | null>(null)
  // On portrait phones the whole game is rotated clockwise.
  const axis = (e: PointerEvent) => (matchMedia('(orientation: portrait)').matches ? -e.clientX : e.clientY)
  function drag(e: PointerEvent<HTMLButtonElement>) {
    const active = pull.current
    if (!active || active.id !== e.pointerId) return
    const dist = axis(e) - active.start
    if (Math.abs(dist) > 5) active.moved = true
    if (active.moved)
      e.currentTarget.style.setProperty(
        '--pull',
        String(1 - 1.42 * Math.min(1, Math.max(0, dist / (e.currentTarget.offsetHeight * 0.72)))),
      )
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    const active = pull.current
    if (!active || active.id !== e.pointerId) return
    pull.current = null
    e.currentTarget.style.removeProperty('--pull')
    if (
      e.type === 'pointerup' &&
      (!active.moved || axis(e) - active.start >= e.currentTarget.offsetHeight * 0.35)
    )
      spin()
  }
  const award = result.award
  const line = outcome ?? award
  const enabled = result.slot && !result.claimed && !rolling
  return (
    <section className="jr-slots" aria-label="火花老虎机" data-win={!!award}>
      <div className="jr-cabinet">
        <div className="jr-marquee" role="status">
          {rolling ? '开奖中' : award == null ? '火花老虎机' : award ? '获得 ' + award + ' 火花' : '本次未中奖'}
        </div>
        <div className="jr-reels" aria-hidden>
          {[0, 1, 2].map((i) => {
            const spinning = rolling && i >= stopped
            const face = line ? line - 1 : line === 0 ? [2, 0, 3][i] : [0, 2, 4][i]
            return (
              <div key={i} className="jr-reel">
                {spinning ? (
                  <div className="jr-strip">
                    {cycle.map((n, j) => (
                      <Icon key={j} index={(n + 2 * i) % 5} />
                    ))}
                  </div>
                ) : (
                  <Icon index={face} />
                )}
              </div>
            )
          })}
        </div>
        <button
          type="button"
          className="jr-lever"
          disabled={!enabled}
          aria-label="拉下摇杆开奖"
          onClick={(e) => {
            if (e.detail === 0) spin()
          }}
          onPointerDown={(e) => {
            if (!enabled || !e.isPrimary || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            pull.current = { id: e.pointerId, start: axis(e), moved: false }
          }}
          onPointerMove={drag}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
        >
          <i />
        </button>
        <div className="jr-slot-note">
          {award == null ? '本局一次 · 三个相同即中奖' : award ? '已存入余额' : '再跑一局试试'}
        </div>
      </div>
      <div className="jr-paytable">
        {SLOT_LINES.map(({ symbol }, i) => (
          <div
            key={symbol}
            aria-label={symbols[symbol][0] + '三个，' + (i + 1) + '火花，' + percent(result.odds[i])}
            data-hit={award === i + 1}
          >
            <span>
              {[0, 1, 2].map((j) => (
                <Icon key={j} index={i} />
              ))}
            </span>
            <b>{i + 1} 火花</b>
            <small>{percent(result.odds[i])}</small>
          </div>
        ))}
      </div>
    </section>
  )
}
