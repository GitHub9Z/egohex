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
}
export type Icon = keyof typeof shapes
type Sprite = Icon | `relic.${TreasureId}`
const stride = 18
export function sprites(create: CanvasFactory) {
  const names = Object.keys(shapes) as Icon[]
  const sheet = create()
  sheet.width = (names.length + RELICS.length) * stride
  sheet.height = stride
  const c = sheet.getContext('2d')!
  const origins = new Map<Sprite, number>()
  for (const [index, name] of names.entries()) {
    const rows = shapes[name].split('/')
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
