import { pixels } from '@/components/star-beast/treasureArt'
import { RELICS, type TreasureId } from '@/lib/treasures'
import type { CanvasFactory } from '@/components/star-beast/canvas'

// One small hand-drawn sprite sheet for every menu and the HUD.
const palette: Record<string, string> = {
  k: '#100f31',
  w: '#fffdeb',
  b: '#438af4',
  c: '#54fbea',
  d: '#11879e',
  r: '#ff545b',
  p: '#ec91f2',
  g: '#ffc73d',
  o: '#ee732f',
  l: '#b3cbff',
  v: '#8551cb',
  s: '#536195',
  // Gear tiers: main and shade for green, blue, purple, gold and red.
  '1': '#44f594',
  '2': '#4abaff',
  '3': '#cf80ff',
  '4': '#ffcf32',
  '5': '#ff4759',
  '6': '#1f9e5c',
  '7': '#2667c9',
  '8': '#8a46c9',
  '9': '#c98a17',
  '0': '#b3263b',
}
const shapes = {
  engine:
    '.....ww...../....wggw..../...wggggw.../..gggwwggg../..ggwccwgg../..ggwccwgg../.bgggwwgggb./bbggggggggbb/bb..oooo..bb/...ogwwgo.../....oggo..../.....oo.....',
  armor:
    '.....ww...../..wwwggwww../.wggggggggw./.wggwggwggw./.wgwgwwgwgw./.wggwggwggw./.wgggwwgggw./..wggggggw../..woggggow../...woooow.../....woow..../.....ww.....',
  music:
    '..........cc/....cccccccc/....cccccccc/....cc....cc/....cc....cc/....cc....cc/....cc....cc/....cc..wwcc/..wwcc.wwwcc/.wwwcc..ccc./.wwcc......./..cc........',
  quiet:
    '..........ll/....llllllll/....llllllll/....ll....ll/....ll....ll/....ll....ll/....ll.r...r/....ll..r.r./..wwll...r../.wwwll..r.r./.wwll..r...r/..ll........',
  port: '.....g....../....ggg...../...gcccg..../...wwwww..../....rwr...../....www...../...rrkrr..../...wwwww..../..rrrkrrr.../..wwwwwww.../.bbbbbbbbb../..ccccccc...',
  pack: 'kkkkkkkkkkkk/lslslslslsls/kkkkkkkkkkkk/gggggwgggggo/gwggwwwggggo/gggwwwwwgggo/ggwwcvcwwggo/gggwwwwwgggo/ggggwwwggwgo/gggggwgggggo/oooooooooooo/kkkkkkkkkkkk/lslslslslsls',
  spark:
    '......g...../.....gg...../....gwwg..g./.g..gwgg.gg./.gggggggggo./oggggwggggo./ogggwwgggooo/oggwwwwgggoo/ogwwwwwwggoo/.ogwwwwggoo./..ooggggoo../....oooo....',
  coin: '...ooooo.../..ogwwwgo../.ogwgggggo./ogwggoogggo/ogwgoggoggo/ogwgoggoggo/ogwgoggoggo/ogwgggoggoo/.oggggggoo./..oggggoo../...ooooo...',
  flag: 'wwwwww....../wwwwwwwwww../wwrrrwwwrrrw/wwrrrwwwrrrw/wwwwwrrrwwwr/wwwwwrrrwwwr/ww....wwww../ww........../ll........../ll........../ll........../ss..........',
  trophy:
    '.gggggggggg./.gwggggggoo./ggwggggggoog/g.ggggggoo.g/g.ggggggoo.g/.gggggggoog./...ggggoo.../....oggo..../.....go...../....gggo..../..ooooooo.../..ggggggo...',
  sound:
    '.....w....../....ww...l../...www....l./..wwww.l..l./wwwwww..l..l/wwwwww..l..l/wwwwww..l..l/wwwwww..l..l/..wwww.l..l./...www....l./....ww...l../.....w......',
  muted:
    '.....l....../....ll....../...lll....../..llll.r...r/llllll.rr.rr/llllll..rrr./llllll..rrr./llllll.rr.rr/..llll.r...r/...lll....../....ll....../.....l......',
  help: '..wwwwww../.wwwwwwww./www....www/www....www/......www./.....www../....www.../....ww..../....ll..../........../....ww..../....ww....',
  shirt:
    '..ccc....ccc../.ccbcc..ccbcc./cccbccccccbccc/wwcbbccccbbcww/cccbbbbbbbbccc/bbbbwbbbbbwbbb/...bwbbbbbw.../...bcbbbbcw.../...bbccccbb.../...bbbbbbbb.../...cccccccc.../...dddddddd...',
  dragon:
    '..g......gg../..gg...ggg.../...go.ggo..../..ccccccccc../.cccccwkkccc./cccddcwkkcccc/cccdcccccccdd/.cdbdccdddddd/.cdbdddkwwkw./..bdbddkkrrr./..bbddcccccc./.cbbdddddd...',
  vault:
    '..gggggggggg../.gwwggggggggo./ggoorrrrrroogg/gorrrrrrrrrrog/gggggggggggggg/oooookkkkooooo/grrgkgwwgkgrrg/grrgkggggkgrrg/grrgokkkkogrrg/grrgoorroogrrg/gggggggggggggg/oooooooooooooo',
  rush: '.......ggggg/......gwwwg./.....gwwgg../....ggggg.../...ggggg..../..ggggggggg./.ggggggggg../.....ggoo.../....ggoo..../...goo....../..go......../.o..........',
  magnet:
    'wwww....wwww/wllw....wllw/ssss....ssss/rrrr....rrrr/rwrr....rwrr/rwrr....rwrr/rwrr....rwrr/rwrr....rrrr/.rrrr..rrrr./.rrrrrrrrrr./..rrrrrrrr../....oooo....',
  double:
    '.......ggggg/.......gwwgg/cc..cc....gg/cc..cc....gg/.cccc..ggggg/..cc...ggggg/.cccc..gg.../cc..cc.gg.../cc..cc.ggggg/.......ooooo',
  shield:
    '.....cc...../...ccwwcc.../.cccwwwwccc./ccwcccccccdc/ccwcccccccdc/ccwcccccbbdc/.cwccccbbdc./.ccccccbbdc./..cccccbdc../...ccbbdc.../....cbdc..../.....cd.....',
  pause: 'www..www/www..www/www..www/www..www/www..www/www..www/www..www/www..www/www..www/lll..lll',
  play: 'kk....../kkkk..../kkkkkk../kkkkkkk./kkkkkkkk/kkkkkkkk/kkkkkkk./kkkkkk../kkkk..../kk......',
  home: '.....ww...../....wwww..../...wwwwww.../..wwwwwwww../.wwwwwwwwww./wwwwwwwwwwww/..wwwwwwww../..www..www../..www..www../..lll..lll..',
  back: '.....ww../....www../...www.../..www..../.www...../www....../www....../.www...../..www..../...www.../....www../.....ww..',
  next: '..ww...../..www..../...www.../....www../.....www./......www/......www/.....www./....www../...www.../..www..../..ww.....',
  lock: '...llll.../..lwwwwl../..ll..ll../..ll..ll../..ll..ll../wwwwwwwwww/llllllllll/llllkkllll/llllkkllll/llllkkllll/llllllllll/ssssssssss',
  check:
    '.........ww/........www/.......www./......www../ww...www.../www.www..../.wwwww...../..www....../...w.......',
  gate: 'cccccccccccc/cwwcccccccdd/cd........cd/cd....w...cd/cd....ww..cd/cd.wwwwww.cd/cd.wwwwww.cd/cd....ww..cd/cd....w...cd/cd........cd/cdcccccccccd/dddddddddddd',
  slow: '....cccc..../..ccwwwwcc../.c...w....c./c....w.....c/c....w.....c/c....ww....c/c.....ww...c/c......w...c/c..........c/.c........c./..cc....cc../....cccc....',
  stream:
    '........gg../.......gggg./....cw..gg../...cwwc...../..cccc....gg/...cc...gg../.cc...gg..../cc..gg....../..gg.....c../.g......c...',
  bubble:
    '....pppp..../..ppwwwwgg../.pw.....w.g./pw.w......gg/p.w........g/v.w........g/v..........c/v..........c/vv........cc/.b.w.....cc./..bbwwwwcc../....bbbb....',
  rune: '.ppppppp./ppppppppp/pp.....pp/pp..w..pp/pp.www.pp/ppwwwwwpp/pp.www.pp/pp..w..pp/pp.....pp/ppppppppp/.vvvvvvv.',
  up: '....cc..../...cccc.../..cccccc../.cccccccc./ccc.cc.ccc/cc..cc..cc/....cc..../....cc..../....cc..../....cc....',
  discard:
    '...rrr.../.rrrrrrr./rrrrrrrrr/........./.rwrrrwr./.rwrrrwr./.rwrrrwr./.rwrrrwr./.rwrrrwr./..rrrrr..',
  helm: '....llll..../..lwwlllll../.lwllllllll./.lwlllllllls/llllllllllls/llddddddddls/lldccdddddls/lldcddddddls/llddddddddls/.llllllllls./..ss.ll.ss../...s....s...',
  vest: '..oo....oo../.oggo..oggo./.ogwgooogwgo/oggwggggggwo/oggggggggggo/ogggoooogggo/ogggowwogggo/ogggoooogggo/oggggggggggo/oooooooooooo/.gggggggggg./.ooo....ooo.',
  bag: '....oooo..../...o....o.../..gggggggg../.gwwggggggo./.gwgggggggo./.ggccccccgo./.ggcwwwwcgo./.ggccccccgo./.ggggggggo../.googgggoog./.ggggggggggo/..oo....oo..',
  heart: '............/..rrr..rrr../.rwwrrrrrrr./rwwrrrrrrrrr/rwrrrrrrrrrr/rrrrrrrrrrrr/.rrrrrrrrrr./..rrrrrrrr../...rrrrrr.../....rrrr..../.....rr...../............',
  revive: 'g..........g/gg.rrr.rrr.g/.grrrrrrrrg./.grrrwwrrrg./..rrrwwrrr../..rwwwwwwr../..rwwwwwwr../...rrwwrr.../....rwwr..../.....rr...../............/............',
  regen: '....cccc..../..cc....cc../.c...ww...c./.c...ww...c./c..wwwwww..c/c..wwwwww..c/c....ww....c/.c...ww...c./.c........c./..cc....cc../....cccc..../............',
  card: '.vvvvvvvvvv./.vppppppppv./.vpwwwwwwpv./.vpwggggwpv./.vpwgwwgwpv./.vpwgggwwpv./.vpwwggwwpv./.vpwwwwwwpv./.vpwwggwwpv./.vpwwwwwwpv./.vppppppppv./.vvvvvvvvvv.',
}
// Each gear kind in five tier colours, from one drawing: the main colour and its shade are swapped.
const swaps = { helm: ['l', 's'], vest: ['g', 'o'], bag: ['g', 'o'] } as const
type GearIcon = `${keyof typeof swaps}${1 | 2 | 3 | 4 | 5}`
const tinted = {} as Record<GearIcon, string>
for (const [kind, [main, shade]] of Object.entries(swaps) as [keyof typeof swaps, readonly string[]][])
  for (let tier = 1; tier <= 5; tier++)
    tinted[(kind + tier) as GearIcon] = shapes[kind]
      .split('')
      .map((k) => (k === main ? String(tier) : k === shade ? String((tier + 5) % 10) : k))
      .join('')
const all: Record<string, string> = { ...shapes, ...tinted }
export type Icon = keyof typeof shapes | GearIcon
type Sprite = Icon | `relic.${TreasureId}`
const stride = 18
export function sprites(create: CanvasFactory) {
  const names = Object.keys(all) as Icon[]
  const sheet = create()
  sheet.width = (names.length + RELICS.length) * stride
  sheet.height = stride
  const c = sheet.getContext('2d')!
  const origins = new Map<Sprite, number>()
  for (const [index, name] of names.entries()) {
    const rows = all[name].split('/')
    const origin = index * stride
    origins.set(name, origin)
    const x0 = origin + Math.floor((stride - rows[0].length) / 2)
    const y0 = Math.floor((stride - rows.length) / 2)
    for (const edge of [true, false])
      rows.forEach((line, y) => {
        for (let x = 0; x < line.length; x++) {
          if (line[x] === '.') continue
          c.fillStyle = edge ? palette.k : palette[line[x]]
          if (edge) c.fillRect(x0 + x - 1, y0 + y - 1, 3, 3)
          else c.fillRect(x0 + x, y0 + y, 1, 1)
        }
      })
  }
  // Render the collection once. The full cabinet then needs one blit per item.
  for (const [i, id] of RELICS.entries()) {
    const origin = (names.length + i) * stride
    origins.set(`relic.${id}`, origin)
    for (const [index, color] of pixels(id)) {
      c.fillStyle = color
      c.fillRect(origin + (index % stride), Math.floor(index / stride), 1, 1)
    }
  }
  return (ctx: CanvasRenderingContext2D, name: Sprite, x: number, y: number, size: number) => {
    ctx.drawImage(
      sheet,
      origins.get(name)!,
      0,
      stride,
      stride,
      Math.round(x - size / 2),
      Math.round(y - size / 2),
      size,
      size,
    )
  }
}
