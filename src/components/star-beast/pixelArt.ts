import { pixelPath, svgPath } from './canvas'
import { fabrics, isMotif, portrait, jacket, shell } from './expedition'
import { themedHead, themedPack, themedSuit, uniforms } from './themeArt'
import { CATALOG, THEMES, type BeastLook, type Slot } from '@/lib/starBeast'
import { JETS, jetRects, type Jet } from './jets'
import { INLAYS } from './inlays'

// One integer grid for DOM, WebGL prints and the tiny post actor.
const ink = '#0e0b12',
  white = '#fffefa'
type Run = { color: string; rects: number[]; readonly d: string }

function grid() {
  const rows = Array.from({ length: 46 }, () => Array<string>(44).fill(''))
  function rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = y; j < y + h; j++) rows[j]?.fill(c, x, x + w)
  }
  function box(x: number, y: number, w: number, h: number, c: string, r = 1, edge = ink) {
    for (let j = 0; j < h; j++) {
      const dy = Math.max(0, r - Math.min(j, h - 1 - j))
      const cut = r - Math.floor(Math.sqrt(r * r - dy * dy))
      rect(x + cut, y + j, w - cut * 2, 1, edge)
    }
    if (edge !== c && w > 2 && h > 2) box(x + 1, y + 1, w - 2, h - 2, c, Math.max(0, r - 1), c)
  }
  function oval(x: number, y: number, w: number, h: number, c: string, edge = ink) {
    for (let j = 0; j < h; j++) {
      const cut = Math.round((w * (1 - Math.sqrt(1 - ((2 * j + 1) / h - 1) ** 2))) / 2)
      rect(x + cut, y + j, w - cut * 2, 1, edge)
    }
    if (edge !== c && w > 2 && h > 2) oval(x + 1, y + 1, w - 2, h - 2, c, c)
  }
  function line(x: number, y: number, xx: number, yy: number, c: string, n = 1) {
    const steps = Math.max(Math.abs(xx - x), Math.abs(yy - y), 1)
    for (let i = 0; i <= steps; i++)
      rect(Math.round(x + ((xx - x) * i) / steps), Math.round(y + ((yy - y) * i) / steps), n, n, c)
  }
  function render() {
    const paths = new Map<string, number[]>()
    let left = 44,
      top = 46,
      right = 0,
      bottom = 0
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; ) {
        const c = row[x]
        let end = x + 1
        while (row[end] === c) end++
        if (c) {
          if (!paths.has(c)) paths.set(c, [])
          paths.get(c)!.push(x, y, end - x, 1)
          left = Math.min(left, x)
          top = Math.min(top, y)
          right = Math.max(right, end)
          bottom = y + 1
        }
        x = end
      }
    })
    return {
      runs: Array.from(paths, ([color, rects]) => {
        let d: string | undefined
        return {
          color,
          rects,
          get d() {
            return (d ??= svgPath(rects))
          },
        }
      }),
      bounds: [left - 1, top - 1, right - left + 2, bottom - top + 2],
    }
  }
  function pattern(x: number, y: number, colors: string, rows: string) {
    const palette = colors.split(' ')
    rows.split('\n').forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const n = 'KWsrdabcvefghi'.indexOf(row[i])
        if (n >= 0) rect(x + i, y + j, 1, 1, '#' + palette[n])
      }
    })
  }
  return { rect, box, oval, line, pattern, render, rows }
}

export type Grid = ReturnType<typeof grid>
function helmet(id: number) {
  const g = grid()
  const { rect: r, box: b, oval: o, line: l, pattern, render } = g
  const skin = CATALOG.head[id][0]
  if (skin in THEMES || isMotif(skin)) {
    const insert = grid()
    const theme = skin as keyof typeof uniforms
    if (isMotif(skin)) portrait(skin, insert)
    else themedHead(theme, insert)
    const [, shade, deep, trim] = isMotif(skin) ? fabrics[skin] : uniforms[theme]
    o(1, 2, 28, 27, shade)
    o(2, 3, 26, 25, deep, '#a4e6f8')
    // Rasterize the theme inside the visor, centered on the same neck joint.
    // The helmet's outline and specular highlights stay fixed for every suit.
    for (let y = 5; y < 25; y++)
      for (let x = 4; x < 26; x++) {
        if ((x - 14.5) ** 2 + (y - 15) ** 2 > 118) continue
        const color = insert.rows[1 + Math.round(((y - 5) * 25) / 19)][1 + Math.round(((x - 4) * 27) / 21)]
        if (color) r(x, y, 1, 1, color)
      }
    r(3, 12, 1, 7, '#5385ab')
    r(25, 11, 1, 9, '#467094')
    r(26, 12, 1, 6, trim)
    r(5, 8, 1, 3, white)
    r(6, 7, 2, 2, white)
    r(9, 5, 3, 1, white)
    r(23, 19, 1, 2, white)
  } else if (id < INLAYS.length) {
    const { palette, rows } = INLAYS[id]
    pattern(
      1,
      2,
      palette,
      `...........KKKKKK...........
........KKKrrrrrrKKK........
......KKrrrrrrrrrrrrKK......
` + rows,
    )
  } else {
    const shell = ['#e07376', '#f29eaf', '#6761bf', '#718499', '#498cd9', '#32877c', '#fea531', '#9773dd', '#e8362a'][
      id - 15
    ]
    o(1, 2, 28, 27, shell)
    o(2, 3, 26, 25, '#32556c', '#a7e5fa')
    r(12, 2, 6, 1, ink)
    r(12, 3, 6, 1, '#a7e5fa')
    r(4, 10, 1, 3, '#568dae')
    r(23, 9, 1, 3, '#568dae')
    r(24, 12, 2, 7, '#253d58')
    if (id === 15) {
      b(7, 14, 15, 12, '#fff3ce', 4)
      o(4, 6, 22, 13, '#9a2635')
      b(6, 8, 17, 9, '#ef4d45', 4, '#ef4d45')
      o(12, 8, 7, 6, '#fff7de', '#fff7de')
      r(6, 13, 3, 3, white)
      r(21, 12, 3, 3, white)
      r(10, 19, 2, 3, ink)
      r(16, 19, 2, 3, ink)
      r(13, 22, 2, 1, '#bd4d53')
      r(8, 21, 2, 1, '#eb8876')
      r(18, 21, 2, 1, '#eb8876')
      r(9, 18, 9, 1, '#eaba86')
      r(17, 10, 2, 2, '#ffd2a6')
    } else if (id === 16) {
      for (const x of [8, 16]) {
        b(x, 6, 6, 11, '#ffe7ef', 2)
        r(x + 2, 7, 2, 6, '#f4959d')
      }
      b(5, 13, 19, 14, '#fef3f1', 5)
      r(9, 13, 11, 3, '#fef3f1')
      for (const x of [9, 17]) {
        r(x, 17, 2, 3, ink)
        r(x - 2, 20, 3, 2, '#f493a8')
      }
      r(13, 19, 2, 2, '#b85b7e')
      r(12, 21, 4, 1, '#884361')
      l(20, 9, 24, 13, '#c73872', 2)
      l(24, 9, 20, 13, '#fa6790', 2)
      r(22, 11, 2, 2, '#ffd750')
    } else if (id === 17) {
      for (const x of [8, 12, 16, 20]) {
        l(x, 17, x - 2, 22, '#8ecaff', 2)
        r(x, 23, 2, 1, '#ffa4f5')
      }
      o(4, 7, 22, 14, '#8644ea')
      b(6, 10, 16, 8, '#ae81fd', 3, '#ae81fd')
      b(5, 15, 20, 5, '#75faff')
      r(7, 16, 14, 2, '#caffff')
      r(10, 12, 2, 3, ink)
      r(16, 12, 2, 3, ink)
      r(14, 9, 2, 1, white)
      r(19, 10, 2, 2, '#ffacf7')
    } else if (id === 18) {
      for (const x of [6, 19]) {
        b(x, 7, 5, 12, white, 1)
        r(x + 1, 9, 3, 6, '#c94546')
        r(x + 1, 8, 3, 1, '#e2e6f8')
      }
      b(5, 12, 20, 13, white, 4)
      r(7, 12, 16, 9, white)
      r(11, 11, 8, 1, ink)
      r(14, 12, 1, 2, '#d73c35')
      l(6, 14, 11, 18, '#d73c35', 2)
      l(21, 14, 16, 18, '#d73c35', 2)
      r(14, 13, 1, 4, '#ea4528')
      r(8, 18, 4, 1, ink)
      r(17, 18, 4, 1, ink)
      r(13, 21, 3, 2, ink)
      r(7, 20, 2, 1, '#f59184')
      r(20, 20, 2, 1, '#f59184')
    } else if (id === 19) {
      o(5, 6, 20, 22, '#161e46')
      o(6, 12, 17, 14, white)
      r(9, 14, 2, 4, ink)
      r(17, 14, 2, 4, ink)
      r(11, 18, 6, 2, '#f69630')
      r(12, 20, 4, 1, '#e8621e')
      r(20, 19, 2, 1, '#ef8496')
    } else if (id === 20) {
      for (const x of [5, 17]) o(x, 7, 8, 8, ink)
      o(5, 10, 20, 17, '#fff4e4')
      for (const x of [8, 16]) {
        o(x, 14, 5, 6, ink)
        r(x + 1, 15, 1, 1, white)
      }
      r(13, 19, 3, 2, ink)
      r(14, 21, 1, 1, ink)
      l(20, 22, 25, 14, '#67b945', 2)
      r(21, 17, 3, 1, '#b1ed49')
    } else if (id === 21) {
      for (const x of [10, 18]) {
        r(x, 7, 1, 5, ink)
        r(x - 1, 6, 3, 3, '#ffc844')
      }
      b(5, 11, 20, 14, '#ffce39', 5)
      r(19, 13, 2, 10, '#603239')
      r(23, 15, 1, 6, '#603239')
      r(8, 15, 2, 4, ink)
      r(14, 15, 2, 4, ink)
      r(10, 20, 4, 1, '#b54231')
      r(7, 19, 2, 1, '#fb884e')
    } else if (id === 22) {
      o(5, 7, 19, 18, '#b38ffc')
      b(6, 14, 17, 10, '#e8e2ff', 1, '#e8e2ff')
      for (const x of [6, 12, 18]) r(x, 22, 4, 3, '#c3acff')
      for (const x of [9, 16]) r(x, 14, 2, 4, '#421e76')
      r(12, 19, 3, 2, '#fe7dc9')
      r(22, 12, 1, 5, white)
    } else {
      for (const x of [7, 19]) {
        l(x, 7, x + 1, 13, '#691e2b', 4)
        l(x + 1, 6, x + 2, 12, '#ffd351', 2)
      }
      b(6, 10, 18, 17, '#c5382a', 4)
      b(4, 17, 15, 9, '#ff713c', 3)
      r(6, 20, 2, 1, ink)
      r(11, 20, 2, 1, ink)
      r(6, 23, 11, 1, '#ffdd80')
      l(11, 12, 16, 15, '#581535', 2)
      r(12, 15, 4, 2, '#fff468')
      r(13, 15, 1, 2, ink)
      r(19, 13, 3, 1, '#ffd05a')
      r(20, 16, 3, 1, '#ffd05a')
      r(18, 19, 3, 1, '#ffd05a')
    }
    r(7, 9, 2, 4, white)
    r(6, 10, 4, 2, white)
    r(5, 8, 1, 2, white)
  }
  // Overlapping neck ring, recessed attachment for the foreground arm.
  if (id === 0) {
    r(21, 19, 2, 4, '#741ab1')
    r(23, 21, 2, 3, ink)
  }
  if (id === 2) {
    r(28, 16, 1, 4, '#4d87a2')
    r(27, 20, 1, 2, '#4d87a2')
  }
  if (id === 3) {
    r(9, 6, 11, 3, '#c88382')
    r(10, 6, 9, 1, '#ffe8ea')
    r(19, 7, 1, 2, '#8a4044')
    r(6, 15, 12, 4, '#d33338')
    r(8, 16, 1, 2, white)
    r(14, 16, 2, 2, white)
  }
  if (id === 4) {
    r(11, 11, 3, 1, '#ffed69')
    r(11, 9, 3, 1, '#ffed69')
  }
  if (id === 9) {
    r(11, 19, 1, 3, '#5d6e7c')
    r(7, 19, 2, 1, '#5d6e7c')
  }
  if (id === 12) r(2, 18, 1, 1, '#a65c48')
  r(4, 24, 22, 1, ink)
  r(5, 24, 20, 1, '#45464a')
  r(5, 25, 20, 1, ink)
  r(6, 25, 18, 1, '#353539')
  r(6, 26, 18, 1, ink)
  r(8, 26, 4, 1, '#363638')
  r(14, 26, 8, 1, '#47474b')
  r(7, 27, 7, 1, ink)
  r(8, 27, 4, 1, '#343436')
  // Match all helmets to the original stepped contour, including the rim
  // above the chin. No themed hat, ear or fin may protrude past the glass.
  const inset = [11, 8, 6, 5, 4, 3, 2, 2, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2]
  for (let y = 0; y < 24; y++) {
    const left = y < 2 ? 15 : 1 + inset[y - 2]
    const row = g.rows[y]
    row.fill('', 0, left)
    row.fill('', 30 - left)
    if (y < 2) continue
    row[left] = row[29 - left] = ink
    for (let x = left + 1; x < 29 - left; x++) if (!row[x]) row[x] = '#91c9df'
  }
  for (let y = 24; y < 29; y++) {
    const left = [4, 5, 6, 7, 15][y - 24]
    g.rows[y].fill('', 0, left)
    g.rows[y].fill('', y === 27 ? 14 : 30 - left)
  }
  return render()
}
// Tanks, intakes and vanes are drawn separately from their animated exhaust.
function pack(skin: Jet) {
  const g = grid()
  const { rect: r, box: b, oval: o, line: l, render } = g
  const {
    ports,
    colors: [shade, lit],
  } = JETS[skin]
  const metal = '#46516a',
    dark = '#23233c',
    chrome = '#a5bfd4',
    gold = '#ffd343'
  function tank(x: number, y: number, w: number, c: string, light: string) {
    b(x, y, w, 33 - y, dark, 3)
    b(x + 1, y + 1, w - 2, 28 - y, c, 2)
    r(x + 2, y + 3, 2, Math.max(1, 23 - y), light)
    r(x + 2, 28, w - 4, 1, lit)
    r(x + 2, 30, w - 4, 1, metal)
  }
  function rotor(x: number, y: number, size: number, rim: string, core: string) {
    o(x - size, y - size, size * 2 + 1, size * 2 + 1, rim)
    o(x - size + 2, y - size + 2, size * 2 - 3, size * 2 - 3, dark)
    o(x - 2, y - 2, 5, 5, core, core)
    r(x - 1, y - 1, 2, 2, white)
  }
  function fin(x: number, y: number, dx: number, dy: number, c: string, edge = ink) {
    l(x, y, dx, dy, edge, 4)
    l(x + 1, y + 1, dx + 1, dy + 1, c, 2)
  }
  function vents(x: number, y: number, c: string) {
    for (let i = 0; i < 3; i++) r(x, y + 3 * i, 6, 2, c)
  }
  b(18, 25, 13, 10, dark, 2)
  r(20, 27, 5, 1, chrome)
  switch (skin) {
    case 'polar':
      b(22, 20, 14, 14, '#44252c', 3)
      fin(21, 26, 29, 18, '#603c40')
      b(27, 18, 9, 13, '#59373b', 3)
      r(23, 25, 11, 6, '#59373b')
      r(29, 19, 3, 1, '#a56b54')
      r(23, 26, 12, 1, '#2f1923')
      b(28, 27, 7, 4, '#ad2434')
      r(29, 28, 4, 1, '#ff5951')
      b(35, 25, 4, 7, '#38212b')
      break
    case 'solar':
      o(20, 15, 18, 19, '#a12428')
      o(22, 16, 13, 16, '#ee4232', '#ee4232')
      r(27, 14, 5, 3, dark)
      r(24, 19, 3, 3, '#ff9c52')
      rotor(31, 25, 5, '#e95e25', gold)
      r(26, 31, 7, 2, dark)
      break
    case 'flare':
      for (const p of ports) {
        tank(p - 4, p === 28 ? 14 : 19, 9, '#fa4a25', '#ffb15c')
        r(p - 3, 22, 7, 3, white)
        r(p - 2, 18, 4, 2, white)
      }
      break
    case 'steam':
      tank(22, 18, 15, '#ac6033', '#ffcc7e')
      b(24, 14, 11, 6, metal)
      r(26, 15, 7, 1, chrome)
      r(25, 22, 10, 2, '#ffd294')
      b(35, 21, 5, 9, '#c4773b')
      r(36, 23, 2, 5, dark)
      r(26, 26, 7, 2, ink)
      break
    case 'tide':
      for (const [x, y] of [
        [26, 11],
        [33, 14],
        [38, 21],
      ]) {
        fin(27, 25, x - 2, y, metal)
        o(x - 3, y - 3, 6, 6, dark)
        r(x - 1, y - 1, 2, 2, '#61fffe')
      }
      tank(23, 21, 14, '#254596', '#83a5ff')
      rotor(31, 25, 5, metal, lit)
      break
    case 'prism':
      for (const p of ports) {
        tank(p - 4, 18, 9, '#dd2054', '#ff8b9d')
        fin(p - 2, 20, p + (p === 26 ? -5 : 0), 13, '#e21543')
        r(p - 3, 23, 7, 2, dark)
        r(p - 2, 24, 4, 1, '#ff9827')
      }
      break
    case 'kiln':
      tank(21, 15, 16, '#a34231', '#ff9749')
      for (const y of [18, 22, 26]) {
        r(23, y, 13, 1, '#66333d')
        r(y === 22 ? 27 : 32, y, 1, 4, '#66333d')
      }
      b(26, 23, 9, 7, '#5c2832')
      r(28, 25, 5, 3, '#ff5b20')
      r(29, 26, 3, 2, gold)
      break
    case 'rescue':
      tank(22, 15, 15, white, chrome)
      b(25, 12, 9, 5, '#ef4560', 2)
      r(27, 13, 4, 1, white)
      r(29, 19, 3, 8, '#eb2548')
      r(26, 22, 9, 3, '#eb2548')
      r(24, 28, 11, 2, '#309cc6')
      break
    case 'sprout':
      tank(21, 15, 17, '#ffbd38', '#ffeb63')
      r(27, 19, 2, 3, dark)
      r(33, 19, 2, 3, dark)
      r(28, 25, 6, 1, '#ad5724')
      r(27, 24, 1, 1, dark)
      r(34, 24, 1, 1, dark)
      b(37, 21, 3, 7, '#ed861c')
      break
    case 'frost':
      tank(23, 16, 14, '#769bf0', '#dbedff')
      for (let i = 0; i < 3; i++) fin(26 + i * 4, 23, 25 + i * 5, 10 + i * 3, '#8fefff', shade)
      r(25, 24, 11, 3, white)
      r(28, 25, 5, 1, '#59bdeb')
      break
    case 'rainbow':
      tank(22, 18, 16, '#45306c', '#7f6cea')
      for (const [i, c] of ['#ff607f', '#ffd238', '#5aede1'].entries()) {
        b(24 + i * 4, 13 + i * 2, 6, 14, c, 2)
        r(25 + i * 4, 16 + i * 2, 1, 3, white)
      }
      b(23, 26, 15, 6, dark)
      r(25, 28, 11, 1, '#a883fe')
      break
    case 'orbit':
      o(20, 13, 19, 20, '#483084')
      rotor(30, 22, 8, '#9c5aff', '#fe81be')
      l(20, 26, 39, 17, '#ff9fd9', 2)
      r(23, 25, 4, 1, white)
      r(32, 19, 4, 1, '#ffe28c')
      b(25, 30, 11, 3, metal)
      break
    case 'eclipse':
      for (const p of ports) {
        tank(p - 4, p === 27 ? 13 : 17, 9, '#242138', '#756148')
        r(p - 3, 25, 7, 2, gold)
      }
      b(25, 19, 13, 11, ink, 3)
      rotor(31, 24, 5, gold, '#fff39e')
      r(30, 11, 2, 6, gold)
      r(28, 13, 6, 2, gold)
      break
    case 'oxygen':
      for (const i of [20, 28]) {
        tank(i, 16, 9, '#2879e4', '#b2edff')
        b(i + 2, 13, 5, 5, chrome)
        r(i + 2, 22, 5, 5, '#75e4ff')
      }
      b(22, 26, 15, 6, '#155597')
      r(25, 28, 10, 1, white)
      break
    case 'sunwing':
      for (let i = 3; i >= 0; i--) {
        fin(21, 24 + i * 2, 37 - i, 8 + i * 6, '#ffb021', '#642918')
        l(23, 25 + i * 2, 38 - i, 9 + i * 6, '#fff6a5')
      }
      rotor(29, 26, 7, gold, '#ff6418')
      break
    case 'bloom':
      tank(23, 17, 14, '#a52c68', '#fec7df')
      for (let i = 0; i < 5; i++) {
        const x = 27 + Math.round(6 * Math.cos(i * 1.257)),
          y = 18 + Math.round(6 * Math.sin(i * 1.257))
        o(x, y, 8, 8, '#ff849e')
        r(x + 3, y + 1, 2, 2, '#ffe1df')
      }
      rotor(31, 22, 5, '#fff0b8', gold)
      r(27, 30, 7, 1, '#ffa9c5')
      break
    case 'soda':
      tank(23, 15, 15, '#df2950', '#ffacc6')
      b(25, 12, 11, 5, chrome)
      r(28, 13, 6, 1, white)
      b(25, 19, 11, 9, '#ffede8')
      o(28, 20, 6, 7, '#fc3852')
      r(30, 20, 4, 1, '#2c9551')
      break
    case 'nova':
      fin(23, 23, 35, 12, '#5acbed')
      fin(28, 29, 37, 23, '#7064eb')
      tank(22, 17, 14, '#423b9f', '#7ceaff')
      b(26, 20, 8, 7, '#5aabfc')
      r(28, 21, 4, 5, '#bcfcff')
      r(27, 28, 6, 1, white)
      break
    case 'crystal':
      tank(23, 20, 14, '#54397d', '#bda6f1')
      for (let j = 0; j < 16; j++) {
        const w = Math.min(6, j, 15 - j)
        r(31 - w, 10 + j, 2 * w + 1, 1, ink)
        if (w > 0) r(32 - w, 10 + j, 2 * w - 1, 1, '#9041df')
        r(31, 10 + j, w, 1, '#74e8ff')
      }
      r(29, 15, 2, 7, white)
      r(25, 26, 11, 2, '#df80ff')
      break
    case 'bee':
      for (const p of ports) {
        tank(p - 4, 19, 9, gold, '#fff2a0')
        r(p - 3, 23, 7, 3, ink)
      }
      for (const x of [23, 30]) o(x, 12, 9, 10, '#ddf8fa')
      rotor(31, 22, 6, '#eba821', gold)
      break
    case 'leaf':
      for (const p of ports) {
        tank(p - 4, 19, 9, '#2a9958', '#bbf872')
        fin(p - 2, 23, p + (p === 26 ? -5 : 2), 12, '#98dc32')
        r(p - 2, 26, 4, 2, '#ffdf67')
      }
      break
    case 'sonic':
      tank(22, 12, 16, '#492b71', '#ba75eb')
      rotor(30, 18, 4, '#f9579a', '#4cd4df')
      rotor(30, 26, 6, '#806aff', '#f58aff')
      break
    case 'lunar':
      tank(22, 20, 15, '#315199', '#a0bbff')
      o(23, 10, 16, 17, '#ffdf69')
      o(27, 10, 12, 13, '#302a63')
      r(32, 13, 2, 7, white)
      r(30, 15, 6, 2, white)
      break
    case 'ink':
      b(25, 12, 10, 7, dark)
      r(27, 13, 6, 1, chrome)
      tank(21, 16, 16, '#594498', '#d2c3f8')
      vents(28, 19, '#27223d')
      b(34, 26, 5, 6, '#8b52e3')
      break
    default:
      if (isMotif(skin)) shell(skin, g)
      else themedPack(skin, g)
  }
  for (const p of ports) {
    b(p - 3, 31, 7, 5, metal)
    r(p - 2, 32, 4, 1, chrome)
    r(p - 2, 34, 5, 1, shade)
    r(p - 1, 34, 3, 1, lit)
  }
  return render()
}

// Six common attachment points, rendered back to front.
const suits = {
  ...uniforms,
  ...fabrics,
  polar: ['#fdfdfb', '#d8d9dc', '#343435', '#ed3535'],
  sprout: ['#e5793b', '#a56140', '#6e3820', '#f3373c'],
  solar: ['#5197e6', '#476c9e', '#204872', '#d948da'],
  tide: ['#8b9fb1', '#495668', '#223344', '#80f293'],
  prism: ['#b567ed', '#813ca1', '#462365', '#7eeafa'],
  eclipse: ['#4c4145', '#292527', '#18131b', '#f9c451'],
  bloom: ['#e73e58', '#ab2940', '#542633', '#ffe378'],
  nova: ['#7061f9', '#5f3fac', '#292458', '#4ffcff'],
  ranger: ['#83b548', '#468253', '#1a433d', '#ffd054'],
  pilot: ['#c67343', '#754434', '#431c2a', '#6af4ff'],
  sailor: ['#f3f4fd', '#97b3da', '#1b3192', '#f54a34'],
  solarflare: ['#bf3326', '#752133', '#3c1c31', '#ffce29'],
}
function suit(skin: BeastLook['body'], part: string) {
  const g = grid()
  const { rect: r, box: b, line: l, render } = g
  const [c, mid, dark, led] = suits[skin]
  const mono = skin === 'polar'
  if (part === 'foot-l' || part === 'foot-r') {
    const far = part === 'foot-l',
      x = far ? 9 : 15
    b(x, 35, 7, 5, far ? (mono ? '#28252a' : '#89878b') : mono ? '#343536' : white, 2)
    r(x + 1, 36, 5, 1, far ? '#575664' : mid)
    r(x + 1, 37, 5, 1, far ? (mono ? '#201f23' : '#88898e') : mono ? '#393838' : white)
  } else if (part === 'arm') {
    b(13, 26, 9, 12, mid, 2)
    r(14, 27, 6, 2, dark)
    r(16, 27, 3, 1, mid)
    r(13, 28, 8, 2, c)
    r(15, 28, 1, 5, mid)
    r(19, 28, 1, 5, mid)
    r(14, 30, 7, 3, c)
    r(15, 30, 1, 3, mid)
    r(19, 30, 1, 3, mid)
    r(15, 33, 5, 2, dark)
    r(16, 33, 3, 2, mono ? '#303436' : skin === 'eclipse' ? led : white)
    r(16, 35, 3, 1, dark)
    r(15, 37, 5, 1, mono ? '#343536' : white)
    if (skin === 'tide') {
      b(14, 28, 8, 5, '#91bed4')
      r(15, 29, 6, 1, white)
    }
    if (skin === 'prism') {
      r(15, 29, 5, 1, led)
      r(17, 28, 1, 4, led)
    }
    if (skin === 'eclipse') {
      b(14, 28, 9, 5, '#7b5025')
      r(15, 29, 6, 1, led)
      r(16, 31, 5, 1, '#e7a127')
    }
    if (skin === 'ranger') {
      l(13, 28, 20, 34, '#854a2d', 2)
      r(17, 31, 2, 2, '#ffdd69')
    }
    if (skin === 'pilot') {
      b(13, 27, 9, 4, '#f4cf8d')
      r(17, 29, 2, 7, '#613423')
      r(19, 31, 2, 2, '#84beff')
    }
    if (skin === 'sailor') {
      l(13, 27, 17, 31, dark, 2)
      l(20, 27, 17, 31, dark, 2)
      r(17, 31, 2, 4, led)
    }
    if (skin === 'solarflare') {
      b(13, 27, 11, 5, '#821836')
      l(13, 27, 18, 30, led, 2)
      l(22, 27, 18, 30, led, 2)
      for (const x of [14, 18, 22]) r(x, 26, 2, 3, '#ff7327')
    }
    if (skin === 'nova') {
      l(18, 30, 25, 36, dark, 3)
      l(18, 30, 26, 36, '#5b42cc', 2)
      r(24, 35, 2, 1, led)
      r(18, 29, 2, 1, led)
    }
  } else {
    b(7, 27, 14, 10, dark, 2)
    r(9, 29, 6, 7, mid)
    b(6, 29, 9, 7, '#363638')
    r(7, 30, 5, 5, '#484849')
    r(7, 31, 1, 2, '#bfb6a4')
    r(9, 31, 2, 1, led)
    r(8, 34, 3, 1, '#232326')
    if (skin === 'bloom') {
      b(6, 27, 10, 4, '#ee3445')
      r(8, 28, 6, 1, '#ff9391')
      l(9, 29, 5, 35, dark, 2)
      l(9, 29, 5, 34, c, 2)
    }
    if (skin === 'eclipse') {
      r(8, 30, 5, 1, led)
      r(10, 30, 1, 4, led)
    }
  }
  if (isMotif(skin)) jacket(skin, part, g)
  else if (skin in THEMES) themedSuit(skin as keyof typeof uniforms, part, g)
  return render()
}

// Each row is a complete look made from independent, obtainable cards.
export const EXHIBIT: BeastLook[] = CATALOG.head.slice(0, 24).map(([head], i) => ({
  head,
  body: CATALOG.body[[0, 2, 1, 2, 2, 0, 1, 2, 1, 1, 0, 2, 0, 2, 1, 6, 6, 7, 7, 10, 8, 9, 4, 11][i]][0],
  back: CATALOG.back[[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 8, 11, 10, 12, 13, 15, 16, 17, 18, 22, 20, 19, 23, 14][i]][0],
  scene: 'polar',
}))
for (const [head] of CATALOG.head)
  if (isMotif(head) && !(head in THEMES))
    EXHIBIT.push({ head, body: CATALOG.body[20 + (EXHIBIT.length % 20)][0], back: head, scene: 'polar' })

const parts = ['back', 'foot-l', 'foot-r', 'suit', 'arm', 'head'] as const
type Layer = (typeof parts)[number]
const cache = new Map<string, { runs: Run[]; bounds: number[] }>()
function pixels(look: BeastLook, layer: Layer) {
  const slot = layer === 'head' || layer === 'back' ? layer : 'body'
  const key = layer + '-' + look[slot]
  const found = cache.get(key)
  if (found) return found
  const drawing =
    layer === 'head'
      ? helmet(CATALOG.head.findIndex(([skin]) => skin === look.head))
      : layer === 'back'
        ? pack(look.back)
        : suit(look.body, layer)
  cache.set(key, drawing)
  return drawing
}
export const bounds = { head: [0, 1, 30, 28], body: [4, 25, 25, 16], full: [0, 0, 42, 46] }
export function layers(look: BeastLook, part?: Exclude<Slot, 'scene'>) {
  return parts
    .filter((layer) => !part || (part === 'body' ? layer !== 'head' && layer !== 'back' : layer === part))
    .map((layer) => ({ layer, runs: pixels(look, layer).runs }))
}

// A narrow backpack and a wide prop must have similar visual weight when
// printed alone. Crop to the painted pixels, keeping their attachment intact.
export function artBounds(look: BeastLook, part?: Exclude<Slot, 'scene'>) {
  if (part === 'back') {
    const [left, top, width] = pixels(look, part).bounds
    return [left, top, Math.max(width, 46 - left), 53 - top]
  }
  return bounds[part ?? 'full']
}
export function printBeast(
  ctx: CanvasRenderingContext2D,
  look: BeastLook,
  x: number,
  y: number,
  size: number,
  part?: Exclude<Slot, 'scene'>,
) {
  const [left, top, width, height] = artBounds(look, part)
  ctx.save()
  ctx.translate(x, y)
  const scale = size / Math.max(width, height)
  ctx.scale(scale, scale)
  ctx.translate(-left - width / 2, -top - height / 2)
  if (!part || part === 'back') {
    jetRects(look.back, 1, 0.46).forEach((rects, i) => {
      ctx.fillStyle = JETS[look.back].colors[i]
      pixelPath(rects)(ctx)
    })
  }
  for (const { runs } of layers(look, part))
    for (const run of runs) {
      ctx.fillStyle = run.color
      pixelPath(run.rects)(ctx)
    }
  ctx.restore()
}
