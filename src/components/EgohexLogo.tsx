const LOGO_PATHS: ReadonlyArray<{ d: string; fill: string }> = [
  {
    d: 'M950.803456 765.360128L511.99488 1018.710016 73.184256 765.360128v-506.71616L511.99488 5.289984l438.808576 253.353984z',
    fill: '#EA676A',
  },
  {
    d: 'M511.99488 5.289984L173.558784 545.353728 73.184256 258.643968z',
    fill: '#EFB1B4',
  },
  {
    d: 'M73.184256 258.643968l100.374528 286.70976L73.184256 765.360128z',
    fill: '#ED888C',
  },
  {
    d: 'M173.558784 545.353728L73.184256 765.360128l438.810624 253.349888z',
    fill: '#E8474D',
  },
  {
    d: 'M950.803456 765.80864l-292.438016 26.402816-146.37056 226.49856',
    fill: '#EB7277',
  },
  {
    d: 'M800.881664 386.297856l149.921792-127.653888V765.80864z',
    fill: '#E51B23',
  },
  {
    d: 'M511.99488 5.289984l288.886784 381.007872 149.921792-127.653888z',
    fill: '#E83B41',
  },
  {
    d: 'M173.558784 545.353728l627.32288-159.055872-142.516224 405.9136z',
    fill: '#E83038',
  },
  {
    d: 'M173.558784 545.353728l338.436096 473.356288 146.37056-226.49856z',
    fill: '#EB5B61',
  },
]

type EgohexLogoProps = {
  size?: number
  className?: string
  title?: string
  /** @deprecated 新标识为彩色几何图形，深浅底均使用原色 */
  tone?: 'brand' | 'on-dark'
}

export function EgohexLogo({
  size = 28,
  className,
  title = 'EgoHex',
}: EgohexLogoProps) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1024 1024"
      width={size}
      height={size}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      {LOGO_PATHS.map((path) => (
        <path key={path.d.slice(0, 24)} d={path.d} fill={path.fill} />
      ))}
    </svg>
  )
}