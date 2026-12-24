import { treasure, type TreasureId } from '@/lib/treasures'

// Each row is a pixel scanline. The same silhouettes are used in flight, on the shelf and in the bag.
const designs: Partial<Record<TreasureId, string[]>> = {
  acorn:
    '.......b/......bb/....gggggg/..ggyyyyyygg/.gwwgggggggyy/gyyyyyyyyyyyyy/.waaaaaaaaaab/.waaaaaaaaabb/.waaaaaaaaabb/..aaaaaaaaab/..baaaaaaabb/...bbaaaabb/.....bbbc/......c'.split(
      '/',
    ),
  kite: '......w/.....wga/....wwgaa/...wwagaaa/..waaaagaaa/.wgggggggggb/..aaaaagaaa/..baaagaaa/...baagaa/....baga/.....bg/......g/.....g.y/....g..gy/...gy'.split(
    '/',
  ),
  sprig:
    '..wa......aw/.wwaa....aawa/wwaaab..baaaab/aaabbb..aaabbb/.aaababbaabbb/....baaab/......ab/......ab/..gggggggggg/..gyyyyyyyyg/...ywaaaaay/...ywaaaaay/....yyyyyy/....cccccc'.split(
      '/',
    ),
  anchor:
    '.....ggg/....gw..g/....g...g/.....ggg/......wa/..wwwwwwwwaa/..bbbaabbbbb/......wa/......wa/.w....wa....w/waa...wa...aaa/abbbaawaawbbba/...baaaaaab/.....baab/......bb'.split(
      '/',
    ),
  pearl:
    '..aa..ww..aa/.waaawaawaaab/waabaawaabaabb/baabwwwwbaabbb/.bbwwwaaabbbb/..bwwaaaaabb/..bwaaaaaabb/.aaabbbbbbbaa/waawwwwwwwwaab/.bbbaaaaabbbb/...bbbbbbbb/.....gggg'.split(
      '/',
    ),
  ice: '......w/...a..w..a/..wa.awa.aw/...aaaaaaa/.a..bawaa..a/..a..awa..a/wwaaawwwaaaww/..a..awa..a/.a..aawab..a/...aaaaaaa/..wa.bab.aw/...a..a..a/......b'.split(
    '/',
  ),
  moon: '.....wwwwaa/...wwwaa/..wwaaa/.wwaaa/.waaa.....g/wwaaa....gwg/waaaa.....g/waaaab/waaaaab......a/.aaaaaab...abb/.baaaaaaaaabb/..bbaaaaaabb/....bbbbb'.split(
    '/',
  ),
  mask: 'wa........aw/wwaa....aaww/waaaaaaaaaab/.aawaawaaab/.aabaggaaab/aacccaacccab/aabccggccbab/.aaaaggaaab/..baaawaab/...bagagb/....bbb/.....r/....rsr'.split(
    '/',
  ),
  potion:
    '....yyyyyy/....gggggg/...wwaaaabb/.....waab/.....waab/....wwaaab/...ww....ab/..ww.aaaaaab/.wwaaaaawaaab/.waaaawaaaaab/.waaaaaaaaabb/..baaaaabbcb/...bbbbbbbb'.split(
      '/',
    ),
  harp: 'ggggggggg../gygggggyggg/g..w.w.w.ygg/g..w.w.w..gy/g..a.w.a..gy/g..a.w.a..gy/.g.a.w.a..gy/.g.a.w.a.gy/..gagwga.gy/...ggggggg/.....gyy/....ggggy/...ggggggy'.split(
    '/',
  ),
  chalice:
    '..wwwwwwwwww/..gaaaaaaagy/wgggwgggwgggyy/g.ggggrggggy.y/g..ggrrrggy..y/.gggggrgggyyy/....gyyygy/.....gggy/......gy/......gy/.....gggy/...wwgggggy/..yyyyyyyyyy'.split(
      '/',
    ),
  key: '.........wwggg/........wg...gy/.......wg.aaa.g/.......wg.a.a.g/........g.aaa.g/.......ggg...gy/......wgy.gggy/.....wgy/....wgy/...wgggy/..wgy.gy/.wgggy/agy.gy/by'.split(
    '/',
  ),
  ember:
    '.......a/......wa/......waa/....a.waaa/....awwaaa..a/...awwaaaaa.a/..awwagggaaaa/.awwagggggaaaa/.aawggwwgggaaa/.saagwwwggaaa/.ssagggggaaas/..ssaaaaaass/....ssssss'.split(
      '/',
    ),
  trident:
    '......w/.....waw/.a..waaaa..a/waw...a...waw/aaa...a...aaa/.wa...a...wa/.wa...a...wa/..wa..a..wa/...waaaaaw/.....ggg/......g/......a/......s/......a/......s'.split(
      '/',
    ),
  rose: '...aaaa.aaa/..awaaawaasa/.awsaaaasaaa/.aaswwwasasa/.asaaasasaas/..aaaassaaa/....aaaaa/.....ggg/...g..g/..ggg.g..gg/...gygg.ggg/.....yggy/......g/......y'.split(
    '/',
  ),
  leaf: [
    '...........wwaa',
    '........wwaabb',
    '......waawaabb',
    '....wwaaabbbcc',
    '...waawabbcac',
    '..waaaabbabc',
    '..waabbabbcc',
    '.aawbaabcc',
    '.aabaaccc',
    '.bbaacc',
    '.baccc',
    'bb',
    'b',
  ],
  bottle: [
    '....gggg',
    '....yggy',
    '....waab',
    '....waab',
    '...waaaab',
    '..wwaaaabb',
    '.wwaaawaaab',
    '.wwbbbbbbbb',
    '.wwbbgggbbc',
    '.wwbgywgybc',
    '.wabgyggybc',
    '.wabbbgbbbc',
    '.wbbbbbbbcc',
    '..abbbbbcc',
    '...cccccc',
  ],
  cog: [
    '.....gggg',
    '.gg..gyyg..gg',
    '.wggggyyggggg',
    '..wgyyyyyyyg',
    '..gyyygggyyyg',
    'gggyyg...gyyggg',
    'ygyyg.....gyygy',
    'yggyg.....gyggy',
    'yyygyg...gygyyy',
    '..gyyygggyyyg',
    '..yygyyyyygyy',
    '.wgggyygyygggy',
    '.gyy..gyg..gyy',
    '......yyy',
  ],
  compass: [
    '......ggg',
    '.....gwggg',
    '....ggyyygg',
    '..ggwwggggggg',
    '.gwgaaaaarrryg',
    '.gawaaaarrraayg',
    'gyaaaaarrrbaaby',
    'gybaaawrrbbaaby',
    'gybaawwgbbbbbby',
    'gybawwwbbbababy',
    '.ybwwwbbbaaaay',
    '.yywwbbaaaabyy',
    '..yyggaaaagyy',
    '....gyyyyyg',
  ],
  crystal: [
    '......w',
    '.....wwa',
    '.....wwab...w',
    '..w.wwaab..wab',
    '.wwawwaab.wabb',
    '.waawwaab.waab',
    '.waawwaabwaabb',
    '.wabbwaabwaabc',
    '.wabbwaabbaabc',
    '..abbwaabbaac',
    '..aabbabbabc',
    '...abbabbcc',
    '....aabccc',
    '.....gbgg',
  ],
  bell: [
    '.....ggg',
    '....gwgyg',
    '....gggyg',
    '..ggwwwgggg',
    '.gwgwwgggggy',
    '.ggwwgggyygy',
    '.ggwggggyyyy',
    '.gggggggyyyy',
    '.gggyyggyysy',
    'ggyyyyggyyyyg',
    'wwggggggggggg',
    'gyyyyyyyyyyyy',
    '.....gyy',
    '.....yy',
  ],
  hourglass: [
    'wwggggggggggg',
    'gyyyyyyyyyyyg',
    '.ywaaaaaaaby',
    '.ywwgggggaby',
    '.y.wagggabb.y',
    '.y..wagabb..y',
    '.y...wgb...y',
    '.y....g....y',
    '.y...wgb...y',
    '.y..wagabb..y',
    '.y.waagaaab.y',
    '.ywagggaabb.y',
    '.ywgggggggb.y',
    'gwggggggggggg',
    'gyyyyyyyyyyyg',
  ],
  egg: [
    '.....wwa',
    '....waaaa',
    '...waaagab',
    '..wwaaggabb',
    '..waagyyabb',
    '.wwabbbaaaac',
    '.wabbbaaaabc',
    '.waabbybbbcc',
    '.waaggygybcc',
    '.aabgywgybcc',
    '.abbbygybbcc',
    '..abbbybbcc',
    '...abbcccc',
    '....ccccc',
  ],
  wing: [
    'w.............w',
    'ww...........ww',
    'wawa.......awaw',
    'waaww.....wwaaw',
    '.waabb...bbaaw',
    '.wwaawgggwaaww',
    '..aaaggwggaaa',
    '..waagyrygaaw',
    '...wabyrybaw',
    '...aabbgbbaa',
    '....abcycba',
    '.....bcgcb',
  ],
  crown: [
    '......wgw',
    '..w...ggg...w',
    '..g...ygy...g',
    'w.gg..gyg..gg.w',
    'ggggyggwggygggg',
    '.gwgggwgwgggwg',
    '.ggygggygggygg',
    '.ggygyrrrygygg',
    '.gyyyrrwrryyyg',
    '..yyyyrrryyy',
    '..gggggyggggg',
    '..wygggggggyg',
    '..ygggggggggy',
    '..yyyyyyyyyyy',
  ],
  phoenix: [
    'g.....rg......g',
    'yg...gggw....gy',
    'ygg..ggggg..ggy',
    '.ygg.yrw...ggy',
    '.rgyggygygggyr',
    '..ryggwggggyr',
    '..yyggwwwggyy',
    '...rrggwggyr',
    '....rygggyr',
    '....rrygyyr',
    '...ryyygyyyr',
    '..rygyryrygyr',
    '..gyrrryrrryg',
    '.g....ryr....g',
    '......g.g',
  ],
  planet: [
    '.....wwgggg',
    '...wwgggyyyg',
    '..wwagggyyrrg',
    '..waggaayrrry.w',
    '.waggaayyyywrwa',
    '.waaggyygwwaar',
    '..aggggwwaagyr',
    '.wagwwwaaygyyr',
    'wwwwaabbggyyy',
    'aaabbrryygyr',
    'b..rrggyyrr',
    '....rrrrrr',
  ],
  heart: [
    'g.....gwg.....g',
    'wg...gyyyg...gw',
    'ywggg.....gggwy',
    '.gyggwaaawggyg',
    '..gwwwaarrawg',
    'g.gwaaarrrrsg.g',
    'yggwaawrrrssggy',
    '.ygaawrrrrssgy',
    '..gywrrrrssyg',
    '...gyrrrssyg',
    '....gysssyg',
    '.....gyyyg',
    '......gyg',
    '.......g',
  ],
  sword: [
    '.............ww',
    '.........a..wga',
    '........aa.wgaa',
    '........aawgars',
    '......a.awgars',
    '......aawgars',
    '..g..aawgars',
    '..wg.aagars',
    '...wgagars',
    '....wgars..g',
    '....ygggwwg',
    '...gy.ygg',
    '.ggg...yg',
    'wgy.....g',
    'gy',
  ],
  eye: [
    '......gwg',
    '...g...g...g',
    'g..yg.....gy..g',
    '.ggyygggggyygg',
    '..ggwaaaaargg',
    '.gwwaassaaargg',
    'gwawaa..aaarrsg',
    'gaarra..arrsssg',
    '.gyrrassarrsyg',
    '..gyyrrrrsyyg',
    '.gyyygggggyyyg',
    'g..gy..g..yg..g',
    '...g..gag..g',
    '......gsg',
    '.......g',
  ],
}
// Worn gear relics: one silhouette per kind, with richer trims on higher tiers.
// a = tier colour, b = shade, c = dark, w = shine, g = gold trim, r = gem.
const gearBase = {
  helm: [
    '....aaaaaa....',
    '..aawwaaaaaa..',
    '.awwaaaaaaaab.',
    '.awaaaaaaaaab.',
    'aaaaaaaaaaaabb',
    'aacccccccccaab',
    'aacwwwccccccab',
    'aacwcccccccaab',
    'aaccccccccccab',
    '.aaaaaaaaaaab.',
    '..bbaab..aabb.',
    '...bb......b..',
  ],
  vest: [
    '..aa....aa..',
    '.aaaa..aaaa.',
    '.awaaaaaawa.',
    'aawaaaaaawaa',
    'aaaaaccaaaaa',
    'aaaacccaaaaa',
    'abaaccccaaba',
    'abaaacccaaba',
    'abaaaaaaaaba',
    'abbbbbbbbbba',
    '.aaaaaaaaaa.',
    '.bbb....bbb.',
  ],
  sack: [
    '....bbbb....',
    '...b....b...',
    '..aaaaaaaa..',
    '.awwaaaaaaab',
    '.awaaaaaaaab',
    '.aaccccccaab',
    '.aacwwwwcaab',
    '.aaccccccaab',
    '.aaaaaaaaaab',
    '.abbaaaabbab',
    '.aaaaaaaaaab',
    '..bb....bb..',
  ],
}
const trims: Record<string, [number, number, string][][]> = {
  helm: [[], [[1, 6, 'w'], [1, 7, 'w']], [[0, 6, 'g'], [0, 7, 'g']], [[0, 5, 'g'], [0, 6, 'g'], [0, 7, 'g'], [0, 8, 'g'], [4, 0, 'g'], [4, 13, 'g']], [[0, 6, 'r'], [0, 7, 'r'], [1, 5, 'g'], [1, 8, 'g'], [4, 0, 'g'], [3, 0, 'g'], [4, 13, 'g'], [3, 13, 'g']]],
  vest: [[], [[4, 1, 'w'], [4, 10, 'w']], [[5, 5, 'g'], [6, 6, 'g']], [[9, 1, 'g'], [9, 4, 'g'], [9, 7, 'g'], [9, 10, 'g'], [5, 5, 'g']], [[5, 5, 'r'], [5, 6, 'r'], [6, 5, 'r'], [9, 1, 'g'], [9, 4, 'g'], [9, 7, 'g'], [9, 10, 'g'], [0, 2, 'g'], [0, 9, 'g']]],
  sack: [[], [[2, 4, 'w'], [2, 7, 'w']], [[6, 5, 'g'], [6, 6, 'g']], [[6, 4, 'g'], [6, 5, 'g'], [6, 6, 'g'], [6, 7, 'g'], [0, 4, 'g'], [0, 7, 'g']], [[6, 5, 'r'], [6, 6, 'r'], [6, 4, 'g'], [6, 7, 'g'], [0, 4, 'g'], [0, 5, 'g'], [0, 6, 'g'], [0, 7, 'g']]],
}
for (const [kind, id] of [['helm', 'crest'], ['vest', 'mail'], ['sack', 'sack']] as const)
  for (let tier = 1; tier <= 5; tier++) {
    const rows = gearBase[kind].map((line) => line.split(''))
    for (const [y, x, k] of trims[kind][tier - 1]) if (rows[y]?.[x] !== undefined) rows[y][x] = k
    designs[(id + tier) as TreasureId] = rows.map((line) => line.join(''))
  }
export const ink = '#1b1437'
export function pixels(id: TreasureId) {
  const rows = designs[id]!
  const color = treasure(id).color
  const palette: Record<string, string> = {
    w: '#fffbd6',
    a: color,
    b: id === 'leaf' ? '#19ab91' : '#7060ca',
    c: '#493186',
    g: '#ffce42',
    y: '#db692e',
    r: '#ff4173',
    s: '#ab304b',
  }
  const bitmap = new Map<number, string>()
  const left = Math.floor((18 - Math.max(...rows.map((line) => line.length))) / 2)
  const top = Math.floor((18 - rows.length) / 2)
  rows.forEach((line, y) =>
    Array.from(line).forEach((k, x) => {
      if (!palette[k]) return
      const at = (top + y) * 18 + left + x
      for (const d of [-1, 1, -18, 18]) if (!bitmap.has(at + d)) bitmap.set(at + d, ink)
      bitmap.set(at, palette[k])
    }),
  )
  return bitmap
}
const paths = new Map<TreasureId, Map<string, string>>()
export function relicPaths(id: TreasureId) {
  if (!paths.has(id)) {
    const grouped = new Map<string, string>()
    for (const [i, color] of pixels(id))
      grouped.set(color, (grouped.get(color) ?? '') + 'M' + (i % 18) + ' ' + Math.floor(i / 18) + 'h1v1h-1z')
    paths.set(id, grouped)
  }
  return paths.get(id)!
}
