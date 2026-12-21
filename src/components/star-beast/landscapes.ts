import type { BeastLook } from '@/lib/starBeast'

type Skin = BeastLook['scene']
// One native pixel surface per location, shared by the stage, thumbnails and printed cards.
const cache = new Map<Skin, HTMLCanvasElement>()
export function landscape(skin: Skin) {
  const previous = cache.get(skin)
  if (previous) return previous
  const canvas = document.createElement('canvas')
  const w = (canvas.width = 192),
    h = (canvas.height = 108)
  const ctx = canvas.getContext('2d')!
  let seed = 418
  const rng = (n: number) => {
    seed = (seed * 16807) % 2147483647
    return Math.floor((seed / 2147483647) * n)
  }
  function r(x: number, y: number, width: number, height: number, c: string) {
    ctx.fillStyle = c
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height))
  }
  function disc(x: number, y: number, size: number, c: string) {
    for (let i = -size; i <= size; i++) {
      const span = Math.round(Math.sqrt(size * size - i * i))
      r(x - span, y + i, 2 * span + 1, 1, c)
    }
  }
  function sky(stops: string[], end = 80) {
    stops.forEach((c, i) => r(0, (i * end) / stops.length, w, Math.ceil(end / stops.length) + 1, c))
    r(0, end, w, h - end, stops[stops.length - 1])
  }
  function star(x: number, y: number, size: number, c = '#fffbe2') {
    r(x - size, y, size * 2 + 1, 1, c)
    r(x, y - size, 1, size * 2 + 1, c)
  }
  function clouds(y: number, c: string, step: number) {
    for (let i = 0; i < 210; i += step) {
      const y0 = y + rng(11)
      for (let j = 0; j < step; j += 2) {
        const offset = Math.floor((Math.sin((j / step) * Math.PI) * step) / 3 + rng(3))
        r(i + j, y0 - offset, 2, 48, c)
      }
    }
  }
  function cloud(x: number, y: number, c: string, tint: string) {
    r(x - 7, y + 2, 37, 1, tint)
    r(x - 3, y, 29, 3, tint)
    r(x, y - 2, 21, 4, c)
    r(x + 4, y - 5, 11, 5, c)
    r(x + 6, y - 7, 6, 2, c)
    r(x + 15, y - 4, 4, 3, c)
    r(x - 6, y + 1, 14, 1, c)
    r(x + 16, y, 9, 1, c)
    r(x - 12, y + 2, 3, 1, c)
  }
  function ridge(y: number, c: string, crest: string, height: number, step: number) {
    for (let i = -step; i < w; i += step) {
      const peak = height - rng(8),
        center = i + rng(7)
      for (let j = -step; j <= step; j += 2) {
        const a = peak - Math.floor((Math.abs(j) * peak) / step) - rng(3)
        r(center + j, y - a, 2, Math.max(0, a + 16), j < 0 ? crest : c)
      }
    }
  }
  function pine(x: number, y: number, size: number, shadow: string, light: string) {
    r(x - 1, y - size, 2, size, shadow)
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4 + j; i++) {
        r(x - i, y - size + j * 4 + i, 2 * i + 1, 2, shadow)
        r(x - i, y - size + j * 4 + i, 1 + i, 1, light)
      }
  }
  function tree(x: number, y: number, tone: string, mid: string, lit: string) {
    r(x - 1, y - 13, 4, 14, '#533952')
    r(x, y - 10, 1, 10, '#ac6452')
    for (let a = 0; a < 8; a++) r(x + a, y - 5 - a, 2, 2, '#593951')
    for (const [dx, dy, s] of [
      [-5, -11, 6],
      [5, -12, 6],
      [0, -17, 7],
      [7, -17, 4],
      [-6, -16, 4],
    ]) {
      disc(x + dx, y + dy, s, tone)
      disc(x + dx, y + dy - 2, s - 1, mid)
      r(x + dx - 2, y + dy - s, 4, 2, lit)
      r(x + dx - 3, y + dy - s + 2, 2, 1, lit)
    }
  }
  function rock(x: number, y: number, s: number) {
    for (let i = 0; i < s; i++) {
      const a = Math.floor((s - i) * 0.82) + rng(3)
      r(x - a, y + i, a * 2, 1, '#423a65')
      r(x - a + 1, y + i, a, 1, '#776887')
      if (i % 5 === 1) r(x - 3, y + i, 4, 2, '#313052')
    }
    r(x - s, y, s * 2, 3, '#286359')
    r(x - s + 1, y - 2, s * 2 - 2, 4, '#7ac04c')
    r(x - s + 2, y - 3, s * 2 - 4, 2, '#ccf967')
    for (let i = 0; i < s; i += 2) r(x - s + rng(2 * s), y, 1, rng(5), '#15805f')
  }
  function field(y: number, colors: string[]) {
    r(0, y, w, h - y, colors[0])
    for (let i = 0; i < 400; i++) {
      const dx = rng(w),
        dy = y + rng(h - y)
      r(dx, dy, rng(5) + 1, 1, colors[1 + rng(colors.length - 1)])
    }
  }
  function stars() {
    for (let i = 0; i < 92; i++) star(rng(w), rng(68), i % 11 === 1 ? 1 : 0, i % 3 ? '#fffdcf' : '#a2e5ff')
  }
  switch (skin) {
    case 'lion': {
      sky(['#1b1346', '#363176', '#8f357c', '#e05a68', '#ffbd64'])
      stars()
      disc(148, 24, 13, '#fff5bd')
      for (const cx of [24, 62, 175]) {
        const cy = cx === 62 ? 16 : 34
        for (let j = 0; j < 12; j++)
          for (let k = 6; k < 23; k += 3) {
            const a = (j * Math.PI) / 6
            star(
              cx + Math.sin(a) * k,
              cy + Math.cos(a) * k + (k * k) / 120,
              k === 15 ? 1 : 0,
              j % 2 ? '#ffd054' : '#fff4c3',
            )
          }
      }
      field(86, ['#46204c', '#5d3053', '#8b3854'])
      for (let i = -3; i < 8; i++) {
        const x = i * 31,
          y = 61 + rng(12)
        r(x, y, 30, 25, '#93233c')
        for (let j = 0; j < 4; j++) r(x + 4 + j * 6, y + 3, 3, 9, '#ffba3b')
        for (let j = 0; j < 7; j++) r(x + 3 - j * 2, y - 8 + j, 24 + j * 4, 3, '#2a193b')
        r(x - 7, y, 43, 2, '#fda136')
      }
      for (let i = 0; i < 10; i++) {
        const x = i * 22,
          y = 10 + Math.sin(i * 0.38) * 14
        r(x, 0, 1, y + 7, '#471937')
        disc(x, y + 10, 5, '#ef3532')
        r(x - 2, y + 6, 4, 8, '#ff8744')
        r(x - 1, y + 8, 2, 5, '#ffdf62')
        r(x - 3, y + 15, 6, 1, '#471937')
        r(x, y + 16, 1, 4, '#ffb01f')
      }
      break
    }
    case 'abyss': {
      sky(['#00bdcc', '#237cbd', '#274796', '#24217c', '#151445', '#110b33'], 108)
      for (let j = 0; j < 5; j++) for (let y = 0; y < 73; y++) r(j * 55 - y * 0.56, y, 10 + y * 0.15, 1, '#65fdff1a')
      for (const x of [16, 36, 144, 165]) {
        const top = 35 + rng(19)
        r(x, top, 10, 60, '#141b50')
        r(x + 1, top, 3, 45, '#2f4c82')
        r(x - 3, top - 1, 16, 5, '#102052')
        r(x - 3, top - 2, 16, 2, '#23899c')
        r(x + 3, top + 6, 2, 18, '#33cce2')
      }
      ridge(98, '#0b0f31', '#382061', 25, 16)
      for (let i = 0; i < 44; i++) {
        const x = rng(192),
          y = 65 + rng(42),
          color = i % 3 ? '#ec5fb4' : '#20ecdc'
        r(x, y, 1, 109 - y, '#3648aa')
        disc(x, y, 1 + rng(3), color)
        r(x - 1, y - 1, 2, 1, '#fffbd9')
      }
      for (let i = 0; i < 38; i++) star(rng(192), rng(72), i % 8 ? 0 : 1, '#79fffe')
      for (const x of [30, 56, 132, 141, 156]) {
        const y = 13 + rng(26)
        r(x, y, 6, 2, '#7df2fd')
        r(x + 6, y - 1, 2, 4, '#86ffff')
      }
      break
    }
    case 'rally': {
      sky(['#344ac0', '#3073ec', '#5cc9fa', '#9fe8fa', '#fff4bc'], 58)
      cloud(41, 22, '#ffffff', '#aad6f7')
      cloud(147, 29, '#fff6c5', '#9bd5fb')
      ridge(68, '#46458f', '#6967c3', 25, 34)
      field(66, ['#413863', '#55446c', '#746483'])
      r(0, 61, 192, 5, '#fff3df')
      for (let x = -8; x < 192; x += 18) r(x, 61, 10, 5, '#fa3b21')
      for (let x = 0; x < 192; x += 33) r(x, 85, 19, 3, '#fff1ce')
      for (const x of [17, 169]) {
        r(x, 14, 6, 47, '#292244')
        r(x + 1, 15, 2, 46, '#dcecff')
        bFlag(x - 11, 48)
      }
      function bFlag(x: number, y: number) {
        r(x, y, 24, 12, '#ff6527')
        for (let i = 0; i < 5; i++)
          for (let j = 0; j < 2; j++) r(x + 3 + j * 9 + 4 - Math.abs(2 - i) * 2, y + 1 + i * 2, 4, 2, '#ffe851')
      }
      r(16, 9, 160, 12, '#201a34')
      for (let i = 0; i < 39; i++)
        for (let j = 0; j < 2; j++) if ((i + j) % 2) r(18 + 4 * i, 11 + 4 * j, 4, 4, '#fffde1')
      break
    }
    case 'witch': {
      sky(['#180e44', '#352181', '#7334ba', '#b967ce', '#f0a4b6'])
      stars()
      disc(53, 29, 20, '#ffeca3')
      disc(61, 23, 18, '#7138b6')
      clouds(83, '#612989', 19)
      for (const x of [2, 15, 28, 40, 122, 136, 151, 166, 176]) {
        const y = 31 + rng(43)
        r(x, y, 15, 84, '#20163e')
        for (let j = 0; j < 12; j++) r(x + 7 - j, y - 24 + j * 2, 2 * j + 1, 3, '#191132')
        for (let j = y + 3; j < 92; j += 9) r(x + 4, j, 3, 5, j % 3 ? '#ffdc7a' : '#ff8267')
        star(x + 7, y - 25, 2, '#ffb740')
      }
      clouds(95, '#130f32', 21)
      for (let i = 0; i < 45; i++) star(rng(192), 70 + rng(38), rng(2), '#e48fff')
      break
    }
    case 'melon': {
      sky(['#2a9ef6', '#58caff', '#a8f3ff', '#fffacb'], 52)
      disc(139, 22, 12, '#ffec71')
      cloud(116, 33, '#fffde2', '#89d1ff')
      cloud(23, 15, '#fffde2', '#a9e1ff')
      field(50, ['#1fbbcf', '#09a1d6', '#7bffe5', '#ffffff'])
      for (let x = 0; x < 192; x++) {
        const y = 82 + Math.round(3 * Math.sin(x * 0.1))
        r(x, y, 1, 30, '#ffde84')
        r(x, y - 2, 1, 4, '#fff9dd')
      }
      for (const x of [21, 168]) {
        const d = x === 21 ? -1 : 1
        for (let i = 0; i < 54; i++) r(x + i * 0.28 * d, 37 + i, 5, 2, i % 5 ? '#824032' : '#ac6637')
        for (let j = -2; j <= 2; j++)
          for (let i = 0; i < 18; i++) {
            const y = 37 - i * (2 - Math.abs(j) * 0.71) + i * i * 0.084
            r(x + j * i, y, 5, 6, '#057668')
            r(x + j * i, y, 4, 2, '#79ce42')
          }
        disc(x + 1, 41, 3, '#bc5427')
        disc(x + 6, 39, 3, '#753826')
      }
      break
    }
    case 'tomb': {
      sky(['#242062', '#63357c', '#c9585b', '#fc9341', '#ffd581', '#ffe694'])
      disc(55, 38, 18, '#fff1a0')
      for (const [x, h] of [
        [71, 24],
        [39, 38],
        [153, 51],
        [119, 19],
      ]) {
        for (let i = 0; i < h; i++) {
          r(x - i, 77 - h + i, i * 2 + 1, 1, '#8b424a')
          r(x - i, 77 - h + i, Math.ceil(i * 0.71), 1, '#ffc35a')
          if (i < 7) r(x - i, 77 - h + i, i * 2 + 1, 1, '#fff2ab')
        }
      }
      field(77, ['#db6943', '#ed8c4a', '#ffad55'])
      for (let x = 0; x < 192; x++) r(x, 91 + Math.sin(x * 0.051) * 6, 1, 28, '#78364b')
      for (const x of [12, 174]) {
        r(x, 28, 7, 67, '#41243d')
        r(x, 29, 2, 64, '#feac36')
        for (let j = 0; j < 5; j++) r(x + 3 - j, 21 + j * 2, 1 + 2 * j, 2, '#ffda5a')
        for (let j = 0; j < 7; j++) r(x + 3, 35 + j * 6, 2, 3, '#60ffda')
      }
      break
    }
    case 'vinyl': {
      sky(['#100833', '#2a1159', '#4528a9', '#fa36ab', '#ffac64'])
      stars()
      for (let j = 0; j < 90; j++)
        for (let n = 0; n < 4; n++)
          r(
            (n % 2 ? 18 : 165) + (n % 2 ? 1 : -1) * j * (0.33 + n * 0.32),
            85 - j,
            2 + j * 0.1,
            1,
            n % 2 ? '#00fdf821' : '#ff6acf40',
          )
      for (let x = 0; x < 192; x += 5) {
        const h = 4 + rng(35)
        for (let j = 0; j < h; j += 4) r(x, 83 - j, 4, 3, j < 14 ? '#00fff2' : j > 26 ? '#fff139' : '#ff47cf')
      }
      r(0, 85, 192, 23, '#190f4e')
      for (let i = 0; i < 23; i++) {
        for (let j = -9; j < 10; j++) r(94 + j * (9 + i * 0.55), 85 + i, 1, 1, '#b053dc')
        if ([0, 3, 8, 16].includes(i)) r(0, 85 + i, 192, 1, '#df76f7')
      }
      for (const x of [16, 172]) {
        r(x - 12, 28, 25, 58, '#15102f')
        for (const y of [43, 70]) {
          disc(x, y, 11, '#7132b7')
          disc(x, y, 9, '#241753')
          disc(x, y, 5, y === 43 ? '#ea28da' : '#23fcf2')
          disc(x, y, 3, '#191331')
        }
      }
      break
    }
    case 'chef': {
      sky(['#141434', '#352452', '#b4474a'])
      r(0, 18, 192, 8, '#2a1431')
      for (let i = 0; i < 14; i++) {
        const x = i * 14
        r(x, 26, 13, 50, '#5c2841')
        r(x + 1, 29, 10, 33, '#ffb15b')
        for (let j = 0; j < 5; j++) r(x + 1, 34 + j * 6, 10, 1, '#9e4733')
        r(x, 23, 13, 13, '#bd223a')
        r(x + 3, 27, 7, 2, '#fff8be')
      }
      for (const x of [22, 42, 150, 172]) {
        r(x, 0, 2, 30, '#140e27')
        disc(x, 31, 8, '#ff5836')
        r(x - 5, 19, 11, 23, '#ff7730')
        r(x - 4, 21, 9, 17, '#ffdd70')
        r(x - 5, 18, 11, 3, '#411b38')
        r(x - 5, 41, 11, 3, '#411b38')
        for (let i = 0; i < 3; i++) r(x - 5, 24 + i * 6, 11, 1, '#f57d28')
      }
      r(0, 65, 192, 9, '#271a37')
      r(0, 65, 192, 2, '#f49442')
      field(78, ['#2b2247', '#363057', '#513253'])
      for (let i = 0; i < 78; i++) r(rng(192), rng(106), 1, 3 + rng(5), '#a7d6ff59')
      for (let i = 0; i < 55; i++) r(rng(192), 80 + rng(27), 5 + rng(9), 1, i % 2 ? '#d14c54' : '#ffb053')
      break
    }
    case 'polar': {
      sky(['#459de8', '#58b3f4', '#62c1fa', '#73cef9', '#8addfa', '#abecff', '#dafaff'])
      disc(137, 28, 10, '#fff8b6')
      cloud(118, 35, '#fff', '#c8f1ff')
      cloud(43, 28, '#fff', '#cbf6ff')
      cloud(3, 43, '#effaff', '#bfefff')
      cloud(159, 46, '#fff', '#c4eeff')
      clouds(62, '#fffdf5', 23)
      clouds(69, '#bbecfa', 27)
      ridge(88, '#6aa3c9', '#79c2d1', 24, 26)
      ridge(92, '#357b99', '#429995', 19, 16)
      rock(38, 56, 14)
      tree(39, 54, '#206865', '#44a062', '#b9ef52')
      r(30, 58, 4, 28, '#68d8f7')
      r(30, 58, 1, 25, '#d0ffff')
      r(32, 68, 1, 9, '#c4ffff')
      rock(155, 53, 10)
      rock(137, 62, 6)
      for (let i = 0; i < 192; i += 6) if (i < 54 || i > 144) pine(i, 88, 10 + rng(16), '#185769', '#2b9972')
      field(83, ['#6dbc48', '#b6e552', '#489a4c', '#95cf45'])
      for (let x = 0; x < w; x += 3) r(x, 80 + rng(5), 3, 3, '#c1eb53')
      for (let i = 0; i < 39; i++) {
        const x = rng(w),
          y = 84 + rng(22)
        if (x < 64 || x > 128) {
          r(x, y, 1, 3, '#327345')
          star(x, y - 1, 1, i % 2 ? '#fff9d1' : '#ff9f45')
          r(x, y - 1, 1, 1, '#fe6532')
        }
      }
      break
    }
    case 'sprout': {
      sky(['#102f4c', '#154864', '#17677a', '#25818a', '#49aaa3', '#6ec6a9'])
      for (let i = 0; i < w; i += 7) pine(i, 81, 26 + rng(22), '#175e65', '#1e7273')
      for (const i of [16, 38, 145, 169, 184]) {
        r(i, 0, 7, 90, '#17293e')
        r(i + 6, 0, 3, 82, '#244157')
        tree(i, 50 + rng(18), '#113549', '#196059', '#65b468')
        for (let j = 0; j < 33; j++) disc(i - 6 + rng(21), rng(25), rng(7) + 2, '#102f41')
      }
      field(80, ['#174d49', '#287a4f', '#256151', '#2d8865'])
      for (let i = 0; i < 24; i++) {
        const x = rng(w),
          y = 48 + rng(48)
        disc(x, y, 3, '#cefa4c24')
        star(x, y, i % 3 ? 0 : 1, '#f9ffa5')
      }
      break
    }
    case 'solar': {
      sky(['#814d9e', '#b7589a', '#e66886', '#ff8e76', '#ffa661', '#ffc775', '#ffdc80'], 65)
      disc(136, 46, 14, '#fffaa0')
      cloud(31, 37, '#fc9f78', '#ffbc7f')
      cloud(148, 49, '#ffa270', '#ffe591')
      ridge(70, '#99517e', '#da6881', 17, 35)
      field(65, ['#b7527b', '#e05f78', '#f37e78', '#903f7a'])
      for (let i = 0; i < 66; i++) r(127 + rng(22) - rng(16), 65 + rng(40), 2 + rng(12), 1, '#ffcc75')
      for (const i of [18, 36, 163, 177]) {
        for (let t = 0; t < 42; t++) r(i + Math.round(6 * Math.sin(0.06 * t)), 100 - t, 3, 2, '#482648')
        for (let d = 0; d < 7; d++)
          for (let t = 0; t < 15; t++)
            r(i + 5 + t * Math.cos(d * 1.2), 59 - t * Math.sin(d * 1.2) - Math.sin(t * 0.2) * 6, 3, 2, '#492348')
      }
      break
    }
    case 'tide': {
      sky(['#171d52', '#1e3471', '#265899', '#368db4', '#47bac9', '#91dfd8'])
      for (let x = 0; x < w; x++) {
        const y = 33 + Math.floor(10 * Math.sin(x * 0.039) + 4 * Math.sin(x * 0.113))
        for (let i = 0; i < 6; i++) r(x, y - i * 4, 1, 5, 'rgba(98,255,210,' + (0.44 - i * 0.07) + ')')
      }
      stars()
      disc(52, 36, 9, '#d2fff2')
      disc(55, 33, 8, '#285284')
      ridge(87, '#40568b', '#d0edff', 35, 28)
      ridge(84, '#253a71', '#7896da', 20, 20)
      for (let i = 4; i < w; i += 7) pine(i, 86, 12 + rng(13), '#162d56', '#88cde3')
      field(85, ['#c6effb', '#8ec7ef', '#efffff'])
      break
    }
    case 'prism': {
      sky(['#271751', '#562882', '#953a9c', '#e55ea4', '#fc98b6', '#ffaa8f'])
      stars()
      disc(131, 44, 13, '#ffce9f')
      for (let j = 0; j < 2; j++)
        for (let x = 0; x < w; ) {
          const size = 5 + rng(12),
            y = 36 + rng(25) + j * 12
          r(x, y, size, 90 - y, j ? '#1d173e' : '#592b74')
          r(x + 1, y - 3, size - 3, 3, '#372457')
          if (rng(2)) {
            r(x + 2, y - 12, 1, 9, '#321d55')
            r(x + 2, y - 12, 1, 1, '#ff577e')
          }
          for (let a = 2; a < size - 1; a += 3)
            for (let b = y + 3; b < 85; b += 4) if (rng(3)) r(x + a, b, 2, 2, rng(3) ? '#37639b' : '#ff9b79')
          if (j && rng(2)) r(x + 1, y + 1, size - 2, 1, rng(2) ? '#ff62cc' : '#5bfbfb')
          x += size
        }
      field(84, ['#291d50', '#402978', '#522967', '#4a5b84'])
      for (let x = 0; x < w; x += 24) {
        r(x, 84, 21, 1, '#ff4e9f')
        r(x + 2, 85, 21, 1, '#50a9fb')
      }
      break
    }
    case 'eclipse': {
      sky(['#802236', '#ad3520', '#e05c19', '#fc971d', '#ffbc34', '#ffda68'])
      for (let i = 0; i < 48; i++) {
        const d = (i * Math.PI) / 24
        for (let t = 31; t < 67; t++) r(96 + Math.cos(d) * t, 50 + Math.sin(d) * t, 1 + t * 0.031, 2, '#ffed7933')
      }
      disc(96, 50, 34, '#ffcd30')
      disc(96, 50, 32, '#fff195')
      disc(96, 50, 29, '#fffeda')
      clouds(75, '#ffe49d', 24)
      for (const x of [18, 42, 141, 165]) {
        const y = x === 42 || x === 141 ? 36 : 20
        r(x, y, 10, 90 - y, '#96422a')
        r(x + 1, y, 7, 90 - y, '#ffb327')
        r(x + 4, y, 2, 90 - y, '#fff5ae')
        for (const yy of [y, y + 5, 79]) {
          r(x - 3, yy, 16, 5, '#9f441e')
          r(x - 2, yy, 14, 2, '#ffda49')
        }
        star(x + 5, y - 6, 3)
      }
      field(85, ['#b65326', '#fc9225', '#e07725'])
      r(0, 85, w, 2, '#fffa83')
      for (let i = 0; i < 34; i++) star(rng(w), rng(78), i % 2)
      break
    }
    case 'bloom': {
      sky(['#9666b6', '#d487cd', '#f4abd3', '#ffd6d6', '#ffe8ce'])
      disc(54, 38, 12, '#fff4db')
      cloud(36, 42, '#ffdcda', '#f6bad0')
      ridge(78, '#a571ad', '#d593c1', 21, 25)
      field(76, ['#ef9bb3', '#c576a9', '#ffd6d5'])
      for (const x of [7, 26, 45, 137, 159, 182]) {
        r(x, 48, 5, 38, '#593660')
        r(x + 3, 48, 2, 32, '#9a4d74')
        tree(x, 58 + rng(14), '#993a70', '#ed6392', '#ffb2c9')
        tree(x + 5, 45 + rng(12), '#a73f77', '#f780a6', '#ffdae0')
      }
      for (let i = 0; i < 80; i++) r(rng(w), rng(108), 2, 1, '#fff1f3')
      break
    }
    case 'dunes': {
      sky(['#723d85', '#d16877', '#fc9164', '#ffad71', '#ffe99a'], 70)
      disc(137, 35, 15, '#fff9b2')
      cloud(25, 30, '#ffc586', '#fb9d79')
      ridge(82, '#b45349', '#da7845', 29, 45)
      field(76, ['#e89553', '#efb660', '#c97344', '#ffcc67'])
      for (const x of [24, 42, 145, 168]) {
        const y = 39 + rng(19)
        r(x, y, 10, 88 - y, '#943f39')
        r(x, y, 6, 88 - y, '#ffbd52')
        r(x - 3, y - 5, 16, 6, '#7b3841')
        for (let j = y + 4; j < 80; j += 8) r(x, j, 9, 1, '#c46242')
      }
      for (let x = 0; x < w; x++) r(x, 87 + Math.cos(x * 0.05) * 5, 1, 4, '#ffd570')
      break
    }
    case 'lagoon': {
      sky(['#b6fff4', '#52dbe3', '#2db6d3', '#2487bb', '#24579c', '#15336d'], 96)
      for (let i = 0; i < 6; i++) for (let y = 0; y < 73; y++) r(i * 35 - y * 0.6, y, 4 + i, 1, '#d3ffff22')
      field(84, ['#234981', '#527fc0', '#182358'])
      for (const x of [10, 29, 45, 145, 161, 178])
        for (let i = 0; i < 6; i++) {
          const len = 12 + rng(25),
            c = ['#ff9285', '#8e7dde', '#ff5592'][i % 3]
          for (let y = 0; y < len; y++) r(x + Math.sin(y * 0.19) * 4 + 2 * i, 91 - y, 3, 2, c)
        }
      for (let i = 0; i < 35; i++) {
        const x = rng(190),
          y = rng(88)
        disc(x, y, 2, '#cdffff66')
        r(x - 1, y - 1, 1, 1, '#d8feff')
      }
      for (const x of [30, 48, 60, 141, 157]) {
        const y = 23 + rng(32)
        r(x, y, 7, 3, '#ffbd40')
        r(x + 6, y - 1, 2, 5, '#ff8751')
        r(x + 1, y + 1, 1, 1, '#27333f')
      }
      break
    }
    case 'orchard': {
      sky(['#55b7ee', '#7cdcee', '#a3eefb', '#fff5bc'], 76)
      cloud(54, 31, '#fff', '#d3eafd')
      cloud(129, 24, '#fff', '#d3eafd')
      ridge(80, '#62ab69', '#92d85b', 16, 42)
      field(75, ['#87c73c', '#b7e956', '#ffee77'])
      for (const x of [34, 146]) {
        r(x - 6, 45, 13, 36, '#fff1c3')
        r(x + 4, 45, 4, 36, '#cc976b')
        for (let j = 0; j < 10; j++) r(x - j, 39 + j, j * 2 + 1, 1, '#da5551')
        r(x - 2, 71, 5, 10, '#713941')
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 18; j++) {
            const a = (i * Math.PI) / 2 + 0.65
            r(x + j * Math.cos(a), 47 + j * Math.sin(a), j > 6 ? 4 : 2, 3, '#794458')
          }
        disc(x + 1, 48, 2, '#ffdc4d')
      }
      for (let i = 0; i < 60; i++) star(rng(w), 84 + rng(24), 1, i % 2 ? '#ffe467' : '#fff')
      break
    }
    case 'rift': {
      sky(['#230e3a', '#45113b', '#882342', '#d83a32', '#ff7834', '#ffb752'], 77)
      stars()
      disc(133, 37, 22, '#ff5036')
      disc(130, 33, 18, '#290f36')
      ridge(82, '#52203d', '#cb352a', 40, 35)
      ridge(95, '#331635', '#852035', 32, 22)
      field(83, ['#2e1a33', '#663045', '#441837'])
      for (const x of [32, 61, 131, 163])
        for (let j = 0; j < 32; j++) {
          r(x + Math.sin(j * 0.24) * 5, 77 + j, 5, 1, '#ff491e')
          r(x + Math.sin(j * 0.24) * 5, 77 + j, 2, 1, '#ffda60')
        }
      for (let i = 0; i < 70; i++) star(rng(w), rng(h), i % 9 === 0 ? 1 : 0, '#ffb84f')
      break
    }
    case 'nova': {
      sky(['#0d113a', '#151756', '#242676', '#454391', '#825bc2'])
      stars()
      disc(134, 38, 16, '#876bd4')
      disc(137, 36, 13, '#bca0ff')
      for (let i = -27; i <= 27; i++) r(134 + i, 39 - i * 0.28, 2, 3, '#ffb3c9')
      for (let i = -26; i <= 26; i++) r(134 + i, 38 - i * 0.28, 2, 1, '#ffee95')
      disc(40, 31, 6, '#80f4fa')
      disc(38, 30, 5, '#43b3d2')
      ridge(85, '#412874', '#7559aa', 23, 26)
      ridge(87, '#2a2355', '#4e367f', 13, 17)
      field(83, ['#413969', '#282343', '#62538c'])
      for (const x of [26, 158]) {
        r(x, 55, 5, 29, '#171c43')
        r(x + 1, 57, 2, 21, '#77f9f0')
        r(x - 2, 53, 9, 3, '#ddfaff')
      }
      break
    }
  }
  cache.set(skin, canvas)
  return canvas
}
