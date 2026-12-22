import type { Grid } from './pixelArt'
export const fabrics = {
  crane: ['#ecefe3', '#749ac3', '#283756', '#fc5338'],
  lotus: ['#f795b7', '#b4477c', '#502253', '#72ffce'],
  samurai: ['#7664ec', '#552d91', '#26194b', '#fbf36c'],
  peach: ['#fda4ab', '#d44871', '#70294f', '#97ffdb'],
  clock: ['#e9a448', '#925331', '#392743', '#71fff4'],
  orca: ['#4e96ec', '#235197', '#101d3a', '#9cfff6'],
  scarab: ['#58db91', '#157373', '#143958', '#eaff73'],
  pirate: ['#5866ca', '#2b3c8c', '#1b183b', '#ffc850'],
  comet: ['#4297f5', '#3954a9', '#252455', '#ff789c'],
  cactus: ['#81cb51', '#448348', '#304341', '#ffac4c'],
  opera: ['#f84163', '#972651', '#391742', '#4cffff'],
  cocoa: ['#d08548', '#86442f', '#412237', '#ffd89a'],
  medusa: ['#e685ff', '#9952c5', '#38215d', '#55ffeb'],
  magma: ['#fd6a32', '#9e2c40', '#3f2340', '#ffea58'],
  pixel: ['#31dfe0', '#447ee8', '#231d56', '#ff48a1'],
  moth: ['#b788fa', '#624da9', '#222052', '#fff5a2'],
  clown: ['#e34a76', '#952557', '#411e58', '#64fff0'],
  king: ['#ffb62d', '#bf531c', '#331d46', '#fff887'],
  reed: ['#65cdb0', '#2d8078', '#173451', '#f6e289'],
  snow: ['#cff4fd', '#6ba6da', '#254283', '#fd485c'],
  slime: ['#aade45', '#519a31', '#295942', '#dcf979'],
  puff: ['#f6b548', '#df5d26', '#5b3348', '#9bffff'],
  toad: ['#ff5847', '#c33439', '#66243a', '#ffdf99'],
  knight: ['#786afa', '#494085', '#1c1334', '#ffec74'],
  chick: ['#ffe245', '#fe8a35', '#853631', '#fffacb'],
  owl: ['#df8c4c', '#984543', '#462539', '#fde480'],
  alien: ['#87ff7b', '#33b681', '#1c4961', '#c679ff'],
  cassette: ['#ea76b3', '#7c47a4', '#321a59', '#38ffe6'],
  mummy: ['#eddab2', '#b49680', '#483051', '#66fa95'],
  swan: ['#c5edff', '#639fde', '#2d438f', '#fff677'],
  radish: ['#ff9635', '#d15722', '#682d4a', '#7eec37'],
  raccoon: ['#aab4ca', '#66718a', '#292640', '#f79a3c'],
}
export type Motif = keyof typeof fabrics
export const motifs = Object.keys(fabrics) as Motif[]
export const isMotif = (id: string): id is Motif => Object.prototype.hasOwnProperty.call(fabrics, id)
const ink = '#18132c',
  white = '#fffae6'
export function portrait(key: Motif, g: Grid) {
  const { box: b, oval: o, line: l, rect: r } = g
  const [c, m, d, a] = fabrics[key]
  const eye = (x: number, y: number) => {
    o(x, y, 4, 6, ink)
    r(x + 1, y + 1, 2, 2, white)
  }
  const gem = (x: number, y: number) => {
    r(x - 2, y, 5, 1, a)
    r(x, y - 2, 1, 5, a)
    r(x, y, 1, 1, white)
  }
  const mask = (base = c) => {
    o(2, 5, 24, 20, m)
    o(3, 5, 21, 18, base, base)
    eye(6, 12)
    eye(16, 12)
    r(10, 19, 5, 1, d)
  }
  const beak = () => {
    b(8, 16, 8, 4, '#ffb92a')
    r(9, 17, 5, 1, '#fff689')
  }
  const ears = () => {
    for (const x of [2, 17]) {
      o(x, 3, 9, 10, d)
      o(x + 2, 5, 5, 6, c)
    }
  }
  const visor = () => {
    b(2, 10, 23, 10, d, 3)
    r(5, 12, 17, 2, m)
    for (const x of [6, 16]) l(x, 14, x + 3, 15, a, 2)
  }
  switch (key) {
    case 'crane':
    case 'swan':
    case 'king':
      mask(key === 'crane' ? white : c)
      o(6, 2, 15, 7, a)
      l(4, 10, 9, 12, d, 2)
      l(20, 10, 16, 12, d, 2)
      beak()
      if (key !== 'crane')
        for (const x of [5, 12, 19]) {
          l(12, 9, x, 1, d, 3)
          l(12, 9, x, 1, a, 2)
          gem(x, 2)
        }
      if (key === 'swan') o(10, 4, 6, 6, m)
      break
    case 'lotus':
    case 'medusa':
    case 'moth':
      for (let j = 0; j < 7; j++) {
        const x = 1 + j * 3
        o(x, 2 + Math.abs(3 - j) * 2, 7, 15, j % 2 ? m : c)
      }
      o(5, 10, 19, 14, key === 'lotus' ? white : d)
      gem(14, 8)
      for (const x of [8, 16]) {
        o(x, 14, 4, 6, key === 'lotus' ? d : a)
        r(x + 1, 15, 1, 2, white)
      }
      if (key === 'medusa') for (const x of [3, 6, 18, 22]) l(x, 17, x - 2, 24, a, 2)
      if (key === 'moth')
        for (const x of [2, 21]) {
          o(x, 6, 6, 13, c)
          o(x + 1, 9, 4, 6, a)
          l(14, 10, x, 1, a, 1)
        }
      break
    case 'samurai':
    case 'knight':
    case 'scarab':
      mask()
      visor()
      for (const x of [2, 24]) {
        l(13, 10, x, 1, ink, 4)
        l(13, 10, x, 1, a, 2)
        b(x - 1, 14, 5, 8, m)
      }
      if (key === 'scarab') {
        l(13, 10, 13, 1, d, 4)
        l(14, 4, 18, 1, a, 2)
      } else if (key === 'knight') {
        r(11, 4, 3, 20, a)
        r(4, 11, 18, 3, a)
      } else {
        o(10, 6, 7, 6, '#fa4536')
        for (const x of [6, 17]) l(x, 18, x + 2, 22, white, 2)
      }
      break
    case 'peach':
    case 'radish':
    case 'slime':
      mask()
      o(12, 1, 10, 6, '#8ddb47')
      l(14, 7, 10, 1, '#399e50', 2)
      if (key === 'slime') {
        o(3, 3, 9, 9, c, c)
        r(6, 6, 5, 2, white)
        r(20, 17, 4, 2, a)
      }
      if (key === 'peach') {
        r(3, 17, 5, 2, m)
        r(17, 17, 5, 2, m)
        o(11, 18, 4, 4, '#be344f')
      }
      if (key === 'radish') for (const y of [10, 13, 17, 21]) r(y % 2 ? 20 : 3, y, 5, 1, m)
      break
    case 'clock':
      mask()
      b(6, 1, 15, 8, d)
      r(7, 5, 13, 2, c)
      b(2, 8, 24, 3, m)
      o(13, 11, 11, 11, a)
      l(18, 13, 18, 16, ink)
      l(18, 16, 21, 17, ink)
      l(22, 18, 24, 24, c)
      break
    case 'orca':
      mask(d)
      o(1, 15, 21, 10, white)
      o(16, 8, 7, 5, white)
      eye(6, 10)
      l(13, 6, 18, 0, d, 4)
      break
    case 'pirate':
      mask(white)
      b(4, 3, 19, 9, d, 4)
      r(2, 10, 24, 2, a)
      o(11, 4, 6, 6, white)
      r(12, 6, 1, 2, d)
      r(15, 6, 1, 2, d)
      l(11, 11, 22, 19, ink, 2)
      o(14, 12, 8, 7, ink)
      for (const x of [9, 12, 15]) r(x, 20, 1, 3, d)
      break
    case 'comet':
      mask()
      b(3, 3, 21, 9, c, 3)
      b(1, 9, 16, 4, d)
      b(9, 3, 10, 6, white)
      l(9, 4, 14, 7, m)
      l(14, 7, 18, 4, m)
      gem(21, 16)
      break
    case 'cactus':
      mask()
      for (const x of [1, 22]) b(x, 9, 5, 9, c, 2)
      b(6, 2, 15, 7, '#c3823e')
      b(2, 8, 25, 4, '#f8b847')
      l(8, 18, 17, 21, d, 2)
      gem(18, 7)
      break
    case 'opera':
      mask(white)
      for (let j = 0; j < 7; j++) o(2 + j * 3, 3 + Math.abs(j - 3), 6, 6, j % 2 ? a : c)
      for (const x of [4, 20]) l(x, 9, x, 20, c, 2)
      l(5, 11, 10, 14, d, 2)
      l(20, 11, 15, 14, d, 2)
      o(11, 18, 4, 3, c)
      gem(14, 10)
      break
    case 'cocoa':
    case 'raccoon':
    case 'owl':
      ears()
      mask()
      if (key === 'raccoon') {
        for (const x of [2, 13]) o(x, 10, 11, 9, d)
        eye(6, 11)
        eye(16, 11)
      }
      if (key === 'owl') {
        for (const x of [2, 13]) {
          o(x, 8, 12, 13, a)
          o(x + 3, 10, 7, 9, d)
          r(x + 4, 11, 3, 3, white)
        }
        beak()
      } else {
        o(8, 15, 9, 8, key === 'raccoon' ? white : a)
        o(10, 16, 5, 4, ink)
        if (key === 'cocoa') r(7, 7, 11, 2, d)
      }
      break
    case 'magma':
      mask(m)
      visor()
      for (let j = 0; j < 4; j++) {
        l(j * 5 + 2, 6, j * 4 + 8, 11, c, 2)
        l(j * 4 + 8, 11, j * 4 + 5, 14, a)
      }
      break
    case 'pixel':
    case 'cassette':
      b(1, 5, 26, 18, c, 3)
      visor()
      if (key === 'pixel') {
        r(13, 1, 3, 7, white)
        o(10, 1, 8, 6, a)
        r(5, 20, 6, 2, a)
      } else {
        for (const x of [7, 19]) o(x - 3, 11, 7, 7, a)
        r(6, 6, 16, 2, white)
        b(7, 19, 14, 5, m)
      }
      break
    case 'clown':
      for (const x of [1, 18]) for (const y of [5, 10, 15]) o(x, y, 9, 9, c)
      o(5, 5, 18, 18, white)
      eye(8, 10)
      eye(16, 10)
      o(10, 13, 8, 7, '#fb333c')
      l(6, 11, 9, 7, a, 2)
      l(20, 11, 17, 7, a, 2)
      break
    case 'reed':
      mask(d)
      visor()
      for (let i = 0; i < 10; i++) r(13 - i, 2 + i, 3 + i * 2, 2, i % 2 ? a : '#bc7939')
      r(0, 12, 29, 2, ink)
      l(2, 12, 24, 12, a)
      break
    case 'snow':
      mask(white)
      b(5, 2, 18, 8, a, 3)
      b(3, 8, 23, 4, c)
      o(15, 0, 7, 6, white)
      l(14, 16, 7, 18, '#ff742b', 2)
      break
    case 'puff':
      mask()
      o(1, 17, 24, 8, white)
      o(9, 15, 7, 5, m)
      for (const x of [3, 9, 17, 23]) l(x, 4, x, 10, a, 2)
      break
    case 'toad':
      mask(a)
      o(0, 2, 28, 12, c)
      for (const x of [3, 11, 20]) o(x, x === 11 ? 3 : 6, 6, 6, white)
      break
    case 'chick':
      mask()
      beak()
      for (let i = 0; i < 6; i++) l(i * 4, 5, i * 4 + 3, i % 2 ? 11 : 8, white, 4)
      break
    case 'alien':
      mask()
      for (const x of [6, 19]) {
        l(x, 10, x, 3, d, 2)
        o(x - 2, 1, 6, 6, a)
        o(x - 3, 11, 8, 8, ink)
        r(x, 12, 2, 3, white)
      }
      break
    case 'mummy':
      mask(d)
      for (let i = 0; i < 4; i++) l(2, 4 + i * 5, 25, 8 + i * 5, c, 3)
      b(7, 10, 13, 8, d)
      o(10, 11, 7, 6, a)
      r(13, 12, 2, 3, ink)
      break
  }
}

export function shell(key: Motif, g: Grid) {
  const { box: b, oval: o, line: l, rect: r } = g
  const [base, shade, dark, trim] = fabrics[key]
  const i = motifs.indexOf(key)
  b(22, 17, 18, 16, dark, 3)
  for (const x of [21, 33]) {
    b(x, 14, 8, 18, base, 3)
    r(x + 1, 18, 2, 9, white)
    r(x + 5, 17, 2, 12, shade)
  }
  switch (i % 8) {
    case 0:
      for (let j = 0; j < 4; j++) {
        l(30, 26 + j * 2, 42 - j, 7 + j * 6, ink, 3)
        l(30, 26 + j * 2, 42 - j, 8 + j * 6, j % 2 ? base : trim, 2)
      }
      break
    case 1:
      for (let j = 0; j < 5; j++) o(20 + j * 4, 9 + Math.abs(2 - j) * 3, 8, 15, j % 2 ? shade : base)
      break
    case 2:
      for (const x of [24, 35]) {
        b(x, 9, 5, 12, dark)
        r(x + 1, 10, 3, 8, trim)
      }
      o(23, 14, 17, 17, base)
      o(25, 16, 13, 13, shade)
      break
    case 3:
      b(22, 9, 17, 23, shade, 4)
      b(24, 11, 13, 16, base)
      for (let j = 0; j < 4; j++) o(24 + j * 3, 14 + (j % 2) * 4, 5, 5, trim)
      break
    case 4:
      for (let j = 0; j < 10; j++) {
        const a = (j * Math.PI) / 5
        b(29 + Math.round(10 * Math.cos(a)), 18 + Math.round(10 * Math.sin(a)), 5, 5, base)
      }
      o(22, 11, 18, 18, shade)
      break
    case 5:
      for (const x of [22, 32]) {
        l(x + 3, 22, x + 7, 8, dark, 4)
        l(x + 3, 22, x + 7, 8, trim, 2)
      }
      b(22, 17, 19, 8, shade)
      break
    case 6:
      for (const x of [20, 35]) {
        l(x, 9, x + 3, 24, dark, 4)
        l(x, 9, x + 3, 24, base, 2)
      }
      o(24, 12, 15, 16, base)
      break
    case 7:
      for (const x of [21, 33]) {
        b(x, 8, 9, 22, shade)
        r(x + 1, 10, 7, 3, trim)
        o(x, 5, 9, 8, dark)
        o(x + 2, 6, 5, 5, trim)
      }
      break
  }
  const y = 20 + (i % 3)
  o(25, y - 4, 13, 13, dark)
  o(27, y - 2, 9, 9, trim)
  o(29, y, 5, 5, shade)
  for (let n = 0; n <= Math.floor(i / 8); n++) r(27 + n * 3, 28, 2, 2, trim)
  r(30, y + 1, 3, 2, white)
}
export function jacket(key: Motif, part: string, g: Grid) {
  const { rect: r, box: b, line: l, oval: o } = g
  const [c, m, d, a] = fabrics[key]
  const i = motifs.indexOf(key)
  if (part === 'suit') {
    b(6, 27, 15, 10, m, 2)
    r(7, 28, 11, 6, c)
    l(7, 28, 12, 33, d, 2)
    l(12, 32, 16, 28, a, 2)
    r(7, 34, 12, 2, d)
    r(9 + (i % 3), 34, 3, 2, a)
    if (i % 3 === 0) l(8, 29, 4, 35, a, 2)
  } else if (part === 'arm') {
    b(14, 27, 8, 8, m, 2)
    r(15, 28, 6, 4, c)
    if (i % 4 === 0) o(15, 28, 6, 6, a)
    else if (i % 4 === 1) {
      l(15, 28, 20, 32, a)
      l(15, 32, 20, 28, a)
    } else if (i % 4 === 2) {
      r(15, 29, 6, 1, d)
      r(15, 31, 6, 1, a)
    } else {
      r(17, 28, 2, 5, a)
      r(15, 30, 6, 1, a)
    }
    r(14, 34, 8, 2, d)
  } else {
    const x = part === 'foot-l' ? 10 : 16
    r(x, 36, 5, 2, m)
    r(x, 37, 3, 1, a)
  }
}
