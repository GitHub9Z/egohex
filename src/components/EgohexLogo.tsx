const LOGO_PATHS: ReadonlyArray<{ d: string; fill: string }> = [
  {
    d: 'M950.803456 765.360128L511.99488 1018.710016 73.184256 765.360128v-506.71616L511.99488 5.289984l438.808576 253.353984z',
    fill: '#5FA68E',
  },
  {
    d: 'M511.99488 5.289984L173.558784 545.353728 73.184256 258.643968z',
    fill: '#B8DCC9',
  },
  {
    d: 'M73.184256 258.643968l100.374528 286.70976L73.184256 765.360128z',
    fill: '#8FC4AD',
  },
  {
    d: 'M173.558784 545.353728L73.184256 765.360128l438.810624 253.349888z',
    fill: '#2C765C',
  },
  {
    d: 'M950.803456 765.80864l-292.438016 26.402816-146.37056 226.49856',
    fill: '#4A9A7D',
  },
  {
    d: 'M800.881664 386.297856l149.921792-127.653888V765.80864z',
    fill: '#1F5C45',
  },
  {
    d: 'M511.99488 5.289984l288.886784 381.007872 149.921792-127.653888z',
    fill: '#276B52',
  },
  {
    d: 'M173.558784 545.353728l627.32288-159.055872-142.516224 405.9136z',
    fill: '#225F48',
  },
  {
    d: 'M173.558784 545.353728l338.436096 473.356288 146.37056-226.49856z',
    fill: '#358A6A',
  },
]

type EgohexLogoProps = {
  size?: number
  className?: string
  title?: string
  /** 传入颜色时整枚 logo 用单色渲染（标签等级等场景） */
  mono?: string
  /** 按路径顺序指定填充色，保留 logo 的多面结构，只换配色 */
  palette?: string[]
  /** @deprecated 新标识为彩色几何图形，深浅底均使用原色 */
  tone?: 'brand' | 'on-dark'
}

export function EgohexLogo({
  size = 28,
  className,
  title = 'EgoHex',
  mono,
  palette,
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
      {LOGO_PATHS.map((path, i) => (
        <path key={path.d.slice(0, 24)} d={path.d} fill={palette?.[i] ?? mono ?? path.fill} />
      ))}
    </svg>
  )
}