const shapes = {
  settings: 'M4 0h4v2h2V1h1v3h1v4h-1v3h-1v-1H8v2H4v-2H2v1H1V8H0V4h1V1h1v1h2zM4 4v4h4V4z',
  market: 'M1 0h10v2h1v4h-1v6H1V6H0V2h1zM2 2v3h1V2zM5 2v3h2V2zM9 2v3h1V2zM3 7v3h3V7zM8 7v4h1V7z',
  game: 'M2 2h8v1h1v2h1v6H9V9H8V8H4v1H3v2H0V5h1V3h1zM2 5v1h1v1h1V6h1V5H4V4H3v1zM7 6v1h1V6zM9 4v1h1V4z',
  pause: 'M2 1h3v10H2zM7 1h3v10H7z',
  speaker: 'M0 4h3V3h1V2h1V1h1v10H5v-1H4V9H3V8H0zM7 4h1v4H7zM9 2h1v1h1v1h1v4h-1v1h-1v1H9V8h1V4H9z',
  muted: 'M0 4h3V3h1V2h1V1h1v10H5v-1H4V9H3V8H0zM7 4h1v1h1v1h1V5h1V4h1v2h-1v1h1v2h-1V8h-1V7H9v1H8v1H7V7h1V6H7z',
  swipe: 'M0 5h1V4h1V3h1V2h1v3h4V2h1v1h1v1h1v1h1v2h-1v1h-1v1H9v1H8V7H4v3H3V9H2V8H1V7H0z',
  up: 'M5 0h2v1h1v1h1v1h1v1h1v2H9V5H8V4H7v8H5V4H4v1H3v1H1V4h1V3h1V2h1V1h1z',
  star: 'M5 0h2v1h1v2h1v2h1V4h1v2h1v3h-1v1h-1v1H8v1H4v-1H2v-1H1V9H0V6h1V4h1V3h1v2h1V3h1zM5 6V8H4v2h1v1h2v-1h1V8H7V7H6V6z',
  bag: 'M1 0h10v2H1zM2 3h8v6H2zM1 10h10v2H1z M5 4v1H4v2h1v1h2V7h1V5H7V4z',
  grid: 'M0 0h5v5H0zM7 0h5v5H7zM0 7h5v5H0zM7 7h5v5H7z',
  check: 'M0 5h2v2h2v1h1V6h2V4h2V2h3v2h-1v2H9v2H7v2H5v2H3v-2H2V8H0z',
  close:
    'M1 1h2v1h1v1h1v1h2V3h1V2h1V1h2v2h-1v1H9v1H8v2h1v1h1v1h1v2H9v-1H8V9H7V8H5v1H4v1H3v1H1V9h1V8h1V7h1V5H3V4H2V3H1z',
  task: 'M3 1h1V0h4v1h2v1h1v10H1V2h1V1zM3 4v6h6V4zM4 5h4v1H4zM4 7h4v1H4z',
  lock: 'M4 0h4v1h1v1h1v3h1v7H1V5h1V2h1V1h1zM4 2v3h4V2zM5 7v3h2V7z',
  arrow: 'M3 0h2v1h1v1h1v1h1v1h1v1h1v2H9v1H8v1H7v1H6v1H5v1H3V9h1V8h1V7h1V5H5V4H4V3H3z',
  refresh: 'M3 1h6v1h1v1h1V1h1v5H7V4h2V3H3v1H2v4h1v1h5V8h2v2H9v1H3v-1H2V9H1V8H0V4h1V3h1V2h1z',
  head: 'M3 0h6v1h2v2h1v6h-2v2H8v1H4v-1H2V9H0V3h1V1h2zM2 4v4h8V4zM3 5h1v2H3zM7 5h1v2H7z',
  body: 'M3 0h2v2h2V0h2v1h2v1h1v4H9v6H3V6H0V2h1V1h2zM5 4v2h2V4z',
  back: 'M5 0h2v1h1v1h1v5h1v1h1v3H9v-1H8V9H4v1H3v1H1V8h1V7h1V2h1V1h1zM5 3v2h2V3zM5 10h2v2H5z',
  scene: 'M0 1h12v10H0zM1 2v6h1V7h1V6h1V5h1v1h1v1h1v1h1V7h1V6h1v1h1V2zM7 3h2v2H7z',
}
export function PixelIcon({ name }: { name: keyof typeof shapes }) {
  return (
    <svg
      aria-hidden="true"
      className={'sb-icon icon-' + name}
      width="16"
      height="16"
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
    >
      <path fill="currentColor" fillRule="evenodd" d={shapes[name]} />
    </svg>
  )
}
