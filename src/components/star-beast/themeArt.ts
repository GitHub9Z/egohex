import type { Motif } from './expedition'
import type { Theme as AllThemes } from '@/lib/starBeast'
import type { Grid } from './pixelArt'

type Theme = Exclude<AllThemes, Motif>
const k = '#100e23',
  w = '#fffce8',
  gold = '#ffce31',
  red = '#f53137',
  cyan = '#56ffff'
export const uniforms = {
  lion: ['#ed2c39', '#a01430', '#521633', '#ffdf4f'],
  abyss: ['#278fbc', '#294e88', '#152042', '#53ffdc'],
  rally: ['#ff7114', '#ec321e', '#221e39', '#5dfdfc'],
  witch: ['#9151e9', '#5b288d', '#281644', '#fdbd54'],
  melon: ['#95ed41', '#2d9854', '#104648', '#ff4461'],
  tomb: ['#fdb533', '#be6624', '#132b5e', '#61ffe0'],
  vinyl: ['#141236', '#453482', '#130e2d', '#b3ff26'],
  chef: ['#fef5dc', '#cea382', '#603441', '#eb2147'],
} satisfies Record<Theme, string[]>

export function themedHead(s: Theme, g: Grid) {
  const { box: b, rect: r, oval: o, line: l } = g
  function tip(x: number, y: number, d: number, c: string) {
    for (let i = 0; i < 8; i++) {
      const x0 = x + Math.floor(d * i * 0.4)
      r(x0, y + i, i + 2, 1, k)
      if (i) r(x0 + 1, y + i, i, 1, c)
    }
  }
  function shine(x: number, y: number, c = w) {
    r(x - 1, y, 3, 1, c)
    r(x, y - 1, 1, 3, c)
  }
  switch (s) {
    case 'lion': {
      o(3, 5, 24, 20, '#ce1334')
      o(1, 4, 8, 8, gold)
      o(21, 3, 8, 9, gold)
      o(23, 5, 4, 5, red)
      b(5, 3, 18, 9, red, 4)
      o(11, 1, 7, 8, gold)
      o(13, 3, 3, 4, '#0bb9a2')
      for (const x of [2, 15]) {
        o(x, 7, 12, 12, w)
        o(x + 2, 9, 8, 8, gold)
        o(x + 3, 10, 5, 6, k)
        r(x + 4, 10, 2, 2, w)
        r(x + 6, 14, 1, 1, w)
        b(x, 6, 11, 4, w, 2)
        r(x + 2, 8, 5, 1, '#fbb86c')
      }
      b(4, 18, 20, 8, w, 2)
      r(6, 20, 16, 3, '#79102c')
      for (const x of [7, 11, 15, 19]) r(x, 20, 2, 2, w)
      b(9, 15, 10, 5, red, 2)
      r(11, 17, 2, 1, k)
      r(15, 17, 2, 1, k)
      b(23, 17, 5, 7, '#eb333d', 2)
      r(24, 19, 3, 2, gold)
      for (const x of [5, 9, 14, 19]) r(x, 24, 2, 2, '#ffcf87')
      break
    }
    case 'abyss': {
      l(19, 10, 14, 3, k, 2)
      l(15, 3, 7, 3, k, 2)
      l(8, 3, 6, 7, k, 2)
      o(3, 4, 7, 7, '#21ebef')
      o(5, 5, 3, 4, w, w)
      tip(22, 5, -1, '#a260ff')
      o(3, 8, 25, 19, '#283375')
      o(6, 9, 19, 13, '#3664a6', '#3664a6')
      b(1, 14, 22, 12, '#10203d', 5, cyan)
      b(3, 15, 18, 10, k, 4)
      for (const x of [4, 9, 14, 18]) {
        r(x, 15, 3, 2, w)
        r(x + 1, 17, 1, 2, cyan)
        r(x, 22, 2, 2, cyan)
        r(x + 1, 21, 1, 1, w)
      }
      for (const x of [8, 14]) r(x, 18, 2, 3, '#ff96ff')
      o(19, 9, 7, 7, '#5bfff8')
      o(20, 10, 4, 5, k)
      r(21, 10, 2, 2, w)
      for (let i = 0; i < 3; i++) l(24, 17 + i * 2, 27, 15 + i * 2, '#74e6ff')
      shine(13, 12)
      break
    }
    case 'rally': {
      b(3, 3, 25, 23, '#f95721', 9)
      r(10, 4, 10, 2, '#ffbb2a')
      l(20, 5, 24, 10, '#ff971e', 2)
      l(12, 4, 18, 10, w, 3)
      l(15, 4, 21, 10, k, 2)
      b(1, 10, 23, 10, '#17405b', 4)
      r(3, 12, 17, 2, cyan)
      r(4, 14, 13, 2, '#168fcb')
      l(11, 11, 7, 15, w, 2)
      b(2, 19, 18, 7, '#ff6a14', 2)
      r(3, 20, 14, 1, '#ffc229')
      for (let x = 5; x < 12; x += 3) r(x, 22, 2, 2, k)
      o(20, 12, 8, 8, k)
      o(22, 14, 4, 4, cyan)
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) r(19 + 2 * i, 20 + j * 2, 2, 2, (i + j) % 2 ? w : k)
      break
    }
    case 'witch': {
      b(5, 11, 20, 15, '#342347', 5)
      r(7, 16, 14, 7, '#1b1637')
      for (const x of [9, 16]) {
        r(x, 17, 3, 4, gold)
        r(x + 1, 17, 1, 2, w)
      }
      r(12, 22, 3, 1, '#e595fa')
      for (let j = 0; j < 11; j++) {
        const x = 17 - Math.floor(j * 1.18)
        r(x, j + 1, Math.floor(j * 1.72) + 5, 1, k)
        if (j) r(x + 1, j + 1, Math.floor(j * 1.72) + 3, 1, j > 7 ? '#b33071' : '#703acc')
      }
      r(18, 2, 6, 2, '#9569fc')
      l(15, 4, 11, 8, '#ad77f9', 2)
      b(1, 11, 28, 5, '#633498', 2)
      r(4, 12, 20, 1, '#cb91fc')
      b(9, 8, 7, 5, gold)
      r(11, 9, 3, 2, '#f07f4d')
      o(19, 6, 5, 5, gold, gold)
      o(21, 5, 4, 4, '#703acc', '#703acc')
      shine(5, 7, gold)
      shine(25, 19, gold)
      break
    }
    case 'melon': {
      tip(16, 1, -1, '#409d5b')
      o(2, 6, 26, 20, '#21a052')
      o(3, 7, 23, 17, '#81d531', '#81d531')
      for (let i = 0; i < 3; i++) l(9 + i * 5, 7, 7 + i * 5, 11, '#238a48', 2)
      b(1, 12, 23, 14, w, 6)
      b(3, 14, 19, 11, '#ff4a5f', 4, '#ff4a5f')
      for (const x of [6, 11, 16]) {
        r(x, 14, 3, 2, w)
        r(x + 1, 16, 1, 1, w)
      }
      for (const x of [7, 15]) {
        r(x, 18, 2, 3, k)
        r(x - 2, 21, 3, 1, '#ff9b76')
      }
      r(10, 22, 4, 1, k)
      o(20, 8, 5, 6, k)
      r(21, 9, 2, 2, w)
      for (let i = 0; i < 3; i++) r(24, 15 + i * 2, 3, 1, '#005750')
      break
    }
    case 'tomb': {
      tip(4, 1, 0, gold)
      tip(24, 1, -1, gold)
      l(6, 4, 8, 10, '#172b68', 2)
      l(23, 4, 22, 10, '#172b68', 2)
      b(3, 7, 24, 19, '#142043', 6)
      for (const x of [4, 21]) {
        b(x, 10, 6, 16, gold, 2)
        for (let j = 0; j < 3; j++) r(x + 1, 13 + 4 * j, 4, 2, '#2161b0')
      }
      b(7, 9, 15, 14, '#1f2650', 4)
      l(8, 14, 12, 16, cyan, 2)
      l(19, 14, 15, 16, cyan, 2)
      b(6, 19, 12, 6, '#27233e', 3)
      r(7, 19, 5, 2, gold)
      r(10, 23, 5, 1, '#fcb04b')
      r(6, 9, 18, 2, gold)
      o(11, 6, 7, 7, gold)
      r(13, 7, 3, 4, cyan)
      shine(14, 8)
      break
    }
    case 'vinyl': {
      b(3, 4, 24, 21, '#5242ae', 8)
      b(5, 6, 20, 18, k, 6)
      tip(5, 2, 0, '#f357ed')
      tip(22, 2, -1, cyan)
      b(3, 9, 23, 17, '#2d2055', 6)
      b(1, 12, 23, 10, '#1a1731', 4, '#b5ff38')
      for (let i = 0; i < 9; i++) {
        const h = [2, 4, 6, 2, 3, 5, 3, 4, 2][i]
        r(4 + i * 2, 19 - h, 1, h, i < 4 ? cyan : '#fd4ce7')
      }
      r(11, 23, 5, 1, cyan)
      b(22, 10, 7, 13, '#a6ff19', 3)
      b(24, 12, 5, 9, '#45309a', 2)
      r(25, 14, 2, 5, '#ff87f4')
      break
    }
    case 'chef': {
      tip(4, 8, 0, '#eb843f')
      tip(23, 8, -1, '#f58c57')
      b(3, 12, 24, 14, '#fff0ce', 6)
      r(4, 16, 4, 5, '#ff9149')
      r(20, 15, 5, 4, '#ffad51')
      for (const x of [8, 17]) {
        r(x, 17, 2, 4, k)
        r(x - 1, 21, 3, 1, '#fa9577')
      }
      r(12, 20, 3, 1, '#d25d54')
      r(13, 21, 1, 2, k)
      r(11, 22, 5, 1, k)
      for (const x of [3, 22]) for (const y of [20, 22]) r(x, y, 4, 1, '#77332d')
      o(3, 4, 11, 9, w)
      o(15, 4, 11, 9, w)
      o(8, 1, 13, 11, w)
      b(6, 9, 17, 6, w, 1)
      r(7, 9, 15, 3, w)
      for (const x of [8, 13, 19]) r(x, 8, 2, 4, '#ecd3cb')
      r(7, 12, 15, 2, red)
      break
    }
  }
}

export function themedSuit(s: Theme, part: string, g: Grid) {
  const { rect: r, box: b, line: l, oval: o } = g
  const [base, shade, dark, accent] = uniforms[s]
  if (part.startsWith('foot')) {
    const x = part === 'foot-l' ? 10 : 16
    r(x, 36, 5, 2, dark)
    r(x, 37, 3, 1, accent)
    return
  }
  if (part === 'suit') {
    b(6, 27, 14, 10, dark, 2)
    r(7, 29, 8, 5, base)
    r(7, 34, 8, 2, shade)
    r(7, 32, 8, 1, accent)
    if (s === 'chef' || s === 'lion' || s === 'tomb') {
      l(6, 27, 11, 31, accent, 2)
      l(14, 27, 10, 31, accent, 2)
      if (s === 'chef') b(8, 30, 4, 4, red)
    } else if (s === 'melon') {
      b(4, 31, 17, 6, w, 3)
      r(7, 32, 4, 4, accent)
    } else if (s === 'witch') {
      l(9, 27, 5, 34, dark, 3)
      l(10, 28, 6, 35, base, 1)
      r(7, 29, 3, 3, gold)
    } else if (s === 'vinyl' || s === 'rally') {
      l(7, 28, 12, 33, accent, 2)
      r(7, 33, 3, 2, w)
    } else {
      b(5, 29, 9, 6, shade)
      r(7, 31, 5, 2, cyan)
    }
    return
  }
  b(13, 27, 10, 8, base, 2)
  r(14, 28, 5, 1, w)
  r(14, 32, 8, 2, shade)
  if (s === 'lion') {
    b(12, 26, 12, 5, gold, 2)
    r(14, 28, 8, 1, red)
    for (const x of [14, 17, 20]) r(x, 31, 2, 3, accent)
  } else if (s === 'tomb') {
    for (let i = 0; i < 3; i++) {
      r(14, 28 + i * 2, 8, 1, dark)
      r(14, 29 + i * 2, 8, 1, gold)
    }
    o(16, 28, 5, 5, accent)
  } else if (s === 'rally') {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) r(14 + 2 * i, 29 + j * 2, 2, 2, (i + j) % 2 ? w : k)
  } else if (s === 'abyss') {
    for (let j = 0; j < 3; j++) {
      l(15 + j * 2, 29, 18 + j * 2, 26, dark, 3)
      l(16 + j * 2, 30, 19 + j * 2, 27, accent)
    }
    r(15, 33, 5, 1, cyan)
  } else if (s === 'chef') {
    r(14, 32, 8, 2, red)
    r(17, 29, 2, 2, k)
    r(21, 32, 2, 4, red)
  } else if (s === 'witch') {
    l(18, 28, 25, 35, dark, 3)
    l(19, 28, 26, 35, base, 1)
    r(14, 31, 6, 1, gold)
    r(16, 29, 2, 5, gold)
    r(24, 35, 3, 1, accent)
  } else if (s === 'melon') {
    b(12, 31, 13, 6, accent, 2)
    r(16, 32, 4, 4, w)
    r(14, 32, 8, 1, '#ffc6b9')
  } else {
    r(14, 28, 8, 2, accent)
    l(20, 29, 15, 33, accent, 2)
    r(14, 33, 8, 1, cyan)
  }
}

export function themedPack(s: Theme, g: Grid) {
  const { box: b, oval: o, rect: r, line: l } = g
  const navy = '#2b2553'
  b(23, 21, 15, 13, navy, 3)
  switch (s) {
    case 'lion':
      for (const x of [23, 32]) {
        b(x, 15, 8, 18, red, 2)
        for (const y of [17, 22, 27]) r(x + 1, y, 6, 2, gold)
        r(x + 1, 17, 1, 12, w)
      }
      o(26, 19, 11, 11, gold)
      o(28, 21, 7, 7, '#bc202c')
      r(30, 22, 3, 5, gold)
      r(29, 23, 5, 2, gold)
      break
    case 'abyss':
      for (let i = 0; i < 4; i++) l(25 + i * 4, 21, 27 + i * 3, 30, cyan, 2)
      o(22, 13, 19, 14, '#9634f3')
      b(22, 21, 19, 6, '#4531c9', 2)
      r(24, 22, 15, 2, cyan)
      r(26, 17, 3, 2, '#fcc5ff')
      r(32, 15, 3, 2, w)
      for (let i = 0; i < 3; i++) r(26 + i * 4, 27, 2, 4, '#e8acff')
      break
    case 'rally':
      for (const x of [23, 32]) {
        b(x, 16, 8, 17, '#ff6213', 2)
        r(x + 1, 18, 6, 2, '#ffc729')
        b(x + 1, 21, 6, 9, navy)
        l(x + 2, 26, x + 4, 23, cyan, 2)
        r(x + 1, 30, 6, 1, w)
      }
      l(34, 18, 38, 12, k, 3)
      l(35, 18, 39, 13, red, 2)
      break
    case 'witch':
      b(27, 15, 9, 9, '#a0fffd')
      b(26, 13, 11, 4, '#d27449')
      o(22, 18, 18, 15, '#9573ed')
      b(24, 23, 14, 8, '#ec40ee', 3, '#ec40ee')
      r(25, 23, 11, 1, '#ffe1ff')
      r(28, 21, 3, 3, w)
      r(35, 25, 2, 2, gold)
      r(29, 26, 2, 4, gold)
      r(28, 27, 4, 2, gold)
      r(26, 32, 10, 1, gold)
      break
    case 'melon':
      o(22, 15, 18, 18, '#2eac62')
      o(24, 17, 14, 14, '#ff4563', w)
      for (let i = 0; i < 5; i++) r(27 + ((i * 5) % 9), 20 + i * 2, 1, 2, k)
      l(33, 21, 37, 13, k, 3)
      l(34, 21, 38, 13, '#ffe050', 1)
      r(26, 30, 11, 2, '#a4ed36')
      break
    case 'tomb':
      for (let j = 0; j < 4; j++) {
        l(30, 20 + j * 2, 38, 12 + j * 3, k, 3)
        l(31, 21 + j * 2, 39, 13 + j * 3, j % 2 ? cyan : gold, 2)
      }
      o(22, 18, 15, 14, gold)
      o(25, 20, 9, 10, '#006582')
      r(29, 21, 1, 8, cyan)
      r(26, 23, 7, 1, cyan)
      o(26, 13, 8, 8, '#f66f25', gold)
      break
    case 'vinyl':
      b(23, 13, 16, 20, '#5541a2', 2)
      r(25, 15, 12, 2, '#daff23')
      o(24, 17, 14, 14, '#ef56f4')
      o(26, 19, 10, 10, navy)
      o(28, 21, 6, 6, cyan)
      r(29, 22, 2, 1, w)
      for (let i = 0; i < 3; i++) r(38, 21 + i * 3, 2, 2, '#adff21')
      break
    case 'chef':
      for (const x of [26, 30]) l(x, 24, x + 7, 12, '#703322', 2)
      b(22, 20, 18, 12, red, 5)
      b(21, 19, 20, 5, w, 2)
      for (let i = 0; i < 4; i++) r(25 + i * 3, 18 - (i % 2), 3, 3, gold)
      r(24, 25, 14, 2, w)
      r(27, 29, 8, 1, gold)
      o(30, 16, 7, 6, w)
      r(32, 17, 3, 3, '#ff8d12')
      break
  }
}
