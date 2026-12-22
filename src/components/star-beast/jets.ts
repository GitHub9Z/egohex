import { svgPath } from './canvas'
import { isMotif, motifs } from './expedition'
import type { BeastLook } from '@/lib/starBeast'
export type Jet = BeastLook['back']

// Nozzle centers share the 42 x 46 body grid. A paired motor emits two
// separate streams, not a larger, centered one. The mouth ends at y=35.
function motor(ports: number[], bright: string, shade: string, spark: string, name: string) {
  return { ports, colors: [shade, bright, spark, '#fffde4'], name }
}
export const JETS = {
  crane: motor([26, 36], '#ecefe3', '#749ac3', '#fc5338', '鹤羽风箱尾迹'),
  lotus: motor([31], '#f795b7', '#b4477c', '#72ffce', '碧莲花灯尾迹'),
  samurai: motor([26, 36], '#7664ec', '#552d91', '#fbf36c', '太鼓雷鸣尾迹'),
  peach: motor([26, 36], '#fda4ab', '#d44871', '#97ffdb', '软糖气罐尾迹'),
  clock: motor([31], '#e9a448', '#925331', '#71fff4', '发条飞轮尾迹'),
  orca: motor([26, 36], '#4e96ec', '#235197', '#9cfff6', '冰核反应堆尾迹'),
  scarab: motor([26, 36], '#58db91', '#157373', '#eaff73', '锹甲双刃尾迹'),
  pirate: motor([31], '#5866ca', '#2b3c8c', '#ffc850', '海盗舰炮尾迹'),
  comet: motor([26, 36], '#4297f5', '#3954a9', '#ff789c', '信封推进尾迹'),
  cactus: motor([26, 36], '#81cb51', '#448348', '#ffac4c', '左轮火筒尾迹'),
  opera: motor([31], '#f84163', '#972651', '#4cffff', '锦扇火轮尾迹'),
  cocoa: motor([26, 36], '#d08548', '#86442f', '#ffd89a', '巧克力喷泉尾迹'),
  medusa: motor([26, 36], '#e685ff', '#9952c5', '#55ffeb', '海葵波束尾迹'),
  magma: motor([31], '#fd6a32', '#9e2c40', '#ffea58', '裂地钻头尾迹'),
  pixel: motor([26, 36], '#31dfe0', '#447ee8', '#ff48a1', '点阵街机尾迹'),
  moth: motor([26, 36], '#b788fa', '#624da9', '#fff5a2', '荧蝶双翼尾迹'),
  clown: motor([31], '#e34a76', '#952557', '#64fff0', '礼花大炮尾迹'),
  king: motor([26, 36], '#ffb62d', '#bf531c', '#fff887', '黄金星盘尾迹'),
  reed: motor([26, 36], '#65cdb0', '#2d8078', '#f6e289', '墨竹剑匣尾迹'),
  snow: motor([31], '#cff4fd', '#6ba6da', '#fd485c', '雪橇尾焰尾迹'),
  slime: motor([26, 36], '#aade45', '#519a31', '#dcf979', '酸雨喷罐尾迹'),
  puff: motor([26, 36], '#f6b548', '#df5d26', '#9bffff', '珍珠气泡尾迹'),
  toad: motor([31], '#ff5847', '#c33439', '#ffdf99', '孢子花炮尾迹'),
  knight: motor([26, 36], '#786afa', '#494085', '#ffec74', '圣光长枪尾迹'),
  chick: motor([26, 36], '#ffe245', '#fe8a35', '#fffacb', '蛋壳火花尾迹'),
  owl: motor([31], '#df8c4c', '#984543', '#fde480', '报时沙漏尾迹'),
  alien: motor([26, 36], '#87ff7b', '#33b681', '#c679ff', '飞碟光束尾迹'),
  cassette: motor([26, 36], '#ea76b3', '#7c47a4', '#38ffe6', '磁带回旋尾迹'),
  mummy: motor([31], '#eddab2', '#b49680', '#66fa95', '幽冥之眼尾迹'),
  swan: motor([26, 36], '#c5edff', '#639fde', '#fff677', '钻石天翼尾迹'),
  radish: motor([26, 36], '#ff9635', '#d15722', '#7eec37', '胡萝卜炮尾迹'),
  raccoon: motor([31], '#aab4ca', '#66718a', '#f79a3c', '探照灯塔尾迹'),
  lion: motor([27, 36], '#ffaf19', '#e73127', '#ffe462', '烟花齐放'),
  abyss: motor([31], '#00fbdc', '#2353bc', '#d988ff', '浮游光须'),
  rally: motor([27, 36], '#37bcff', '#1057e3', '#afffff', '双轨氮焰'),
  witch: motor([31], '#db68ff', '#6f2edf', '#ffde62', '星符螺旋'),
  melon: motor([31], '#fe4d6b', '#259c58', '#c5ff43', '冰瓜飞溅'),
  tomb: motor([31], '#f4ab21', '#ad4a18', '#26ffdb', '金砂棱锥'),
  vinyl: motor([31], '#ff42e4', '#5a28db', '#b9ff13', '跳动频谱'),
  chef: motor([31], '#ffcb27', '#d1591a', '#fff0bb', '拉面蒸汽'),
  polar: motor([30], '#ffb334', '#ea4625', '#ffe656', '火星尾焰'),
  solar: motor([29], '#ff6831', '#a81c46', '#ffc743', '烈焰爆燃'),
  flare: motor([28, 35], '#ff642e', '#ae2431', '#ffe141', '双列信号弹'),
  steam: motor([30], '#e6f9fa', '#7595c2', '#9ec6ea', '蒸汽云团'),
  tide: motor([31], '#5ef5ff', '#4542c2', '#c4fbff', '分叉闪电'),
  prism: motor([26, 36], '#ff296d', '#982551', '#ffac29', '剪刀交叉焰'),
  kiln: motor([30], '#ffa727', '#a12531', '#ff5e14', '熔岩飞溅'),
  rescue: motor([30], '#26eac4', '#007e89', '#a4ffbb', '治疗十字'),
  sprout: motor([31], '#ffcc23', '#d76c19', '#ffef56', '方格脉冲'),
  frost: motor([30], '#6fdcff', '#5662cc', '#defbff', '六角冰晶'),
  rainbow: motor([31], '#ff4e87', '#9041df', '#48f4cd', '三色彩带'),
  orbit: motor([30], '#bd7bff', '#6a36d1', '#ff8dcd', '引力星环'),
  eclipse: motor([27, 35], '#ffc225', '#b96d16', '#ffef8b', '鎏金星尘'),
  oxygen: motor([30], '#319cff', '#3d5bbd', '#aefaff', '水泡上浮'),
  sunwing: motor([31], '#ffce22', '#f36b1b', '#ffed87', '日冕光矛'),
  bloom: motor([30], '#ff7baf', '#c33a76', '#ffd2de', '落樱花雨'),
  soda: motor([31], '#fb6680', '#c53157', '#fff0d9', '汽水喷泉'),
  nova: motor([30], '#4bc8ff', '#6747dd', '#9bfcff', '彗星拖尾'),
  crystal: motor([30], '#d288ff', '#6538ba', '#76f3ff', '棱镜碎片'),
  bee: motor([28, 35], '#ffcd31', '#b66b12', '#ffe590', '蜂巢光网'),
  leaf: motor([26, 35], '#8be230', '#1b9673', '#ddfc57', '回旋叶片'),
  sonic: motor([31], '#ee55ff', '#6e37bd', '#5af3ef', '音爆波纹'),
  lunar: motor([30], '#78a2ff', '#5143c4', '#fbef7c', '弯月星轨'),
  ink: motor([30], '#554580', '#261f45', '#b782ed', '墨滴飞溅'),
} satisfies Record<Jet, ReturnType<typeof motor>>

// Shape the exhaust in local coordinates. The plume bends away from travel,
// lengthens on acceleration, then breaks into a different particle pattern for each engine.
export function jetPaths(skin: Jet, frame: number, thrust = 0.5, wind = 0, stretch = 1) {
  return jetRects(skin, frame, thrust, wind, stretch).map(svgPath)
}
export function jetRects(skin: Jet, frame: number, thrust = 0.5, wind = 0, stretch = 1) {
  const { ports } = JETS[skin]
  const paths: number[][] = [[], [], [], []]
  const tick = Math.floor(frame) % 120
  const pulse = Math.sin(tick * 1.61)
  const height = (0.55 + thrust * 0.72) * stretch
  function dot(x: number, y: number, color: number, w = 1, h = 1) {
    const v = Math.round(y * height)
    const u = Math.round(x + v * (0.32 + wind))
    const hh = Math.max(1, Math.ceil(h * height))
    paths[color].push(u, 35 + v, w, hh)
  }
  function spark(x: number, y: number, c: number, s = 1) {
    dot(x - s, y, c, 2 * s + 1)
    dot(x, y - s, c, 1, 2 * s + 1)
    dot(x, y, 3)
  }
  function ring(x: number, y: number, r: number, c: number) {
    dot(x - r + 1, y - 1, c, r * 2 - 1)
    dot(x - r + 1, y + 1, c, r * 2 - 1)
    dot(x - r, y, c)
    dot(x + r, y, c)
  }
  function beam(x: number, length: number, slope: number, outer = 0, core = 2) {
    for (let y = 0; y < length; y++) {
      const u = x + y * slope,
        r = y < length * 0.32 ? 2 : y < length * 0.74 ? 1 : 0
      dot(u - r, y, outer, 2 * r + 1, 2)
      if (r) dot(u - r + 1, y, 1, r * 2 - 1, 2)
    }
    for (let y = 0; y < length * 0.5; y++) dot(x + y * slope, y, core, 1, 2)
    dot(x - 1, 0, 3, 3)
  }
  const x = ports[0],
    t = tick % 6,
    len = Math.round(9 + pulse * 2)
  if (isMotif(skin)) {
    const i = motifs.indexOf(skin)
    ports.forEach((p, j) => {
      const dir = j ? 1 : -1
      beam(p, len + 3 + (i % 7), dir * ((i % 5) - 2) * 0.11)
      for (let k = 0; k < 4; k++) {
        const y = (tick * (1 + (i % 3) * 0.5) + k * 6 + i) % 24
        const u = p + dir * (2 + (i % 4)) * Math.sin(y * 0.3 + tick * 0.21 + i)
        if (i % 4 === 0) spark(u, y, 2, 1)
        if (i % 4 === 1) ring(u, y, 1 + (k % 3), 2)
        if (i % 4 === 2) dot(u, y, 1 + (k % 3), 2, 3)
        if (i % 4 === 3) {
          dot(u, y, 1, 3)
          dot(u + dir, y + 2, 2, 2, 2)
        }
      }
    })
    return paths
  }
  switch (skin) {
    case 'lion':
      ports.forEach((p, i) => {
        beam(p, 5, 0)
        const n = (tick + i * 5) % 10
        for (let j = 0; j < 8; j++) {
          const a = (j * Math.PI) / 4
          dot(p + n * 0.66 * Math.cos(a), 8 + n * 0.56 * Math.sin(a) + n * 0.18, (j + i + t) % 3, n < 4 ? 2 : 1, 2)
        }
      })
      break
    case 'abyss':
      for (let j = -2; j <= 2; j++)
        for (let i = 0; i < 15 - Math.abs(j) * 2; i++)
          dot(x + j * 1.7 + Math.sin(i * 0.46 - tick * 0.41 + j) * 1.9, i, i < 3 ? 3 : (i + t) % 6 === 0 ? 2 : 1)
      break
    case 'rally':
      ports.forEach((p, j) => {
        beam(p, 14 + ((t + j) % 3), 0)
        for (let i = 0; i < 3; i++) dot(p + (i - 1) * 3, 2 + ((tick * 2 + 4 * i + j) % 11), 2, 1, 6)
        dot(p - 2, 7 + t, 3, 5)
      })
      break
    case 'witch':
      beam(x, 6, 0)
      for (let i = 0; i < 16; i++) {
        const u = x + Math.sin(tick * 0.5 - i * 0.65) * i * 0.42
        if ((i + t) % 7 === 0) spark(u, i, 2, 2)
        else dot(u, i, i % 2, 2, 2)
      }
      break
    case 'melon':
      for (let j = 0; j < 3; j++) {
        const y = 2 + ((tick + j * 5) % 15),
          u = x + (j - 1) * y * 0.42
        dot(u - 3, y, 0, 7, 2)
        dot(u - 2, y - 1, 2, 5)
        dot(u - 1, y - 3, 1, 3, 3)
        dot(u, y - 3, 3)
      }
      break
    case 'tomb':
      for (let j = 0; j < 3; j++) {
        const y = 2 + ((tick + j * 5) % 15)
        for (let i = 0; i < 5; i++) dot(x - 4 + i, y + i, j, 9 - 2 * i)
        dot(x, y, 3, 1, 3)
      }
      break
    case 'vinyl':
      for (let j = -3; j <= 3; j++) {
        const h = 4 + Math.round((Math.sin(j * 2 + tick * 0.7) + 1) * 5)
        for (let i = 0; i < h; i += 3) dot(x + j * 2, i, i > 9 ? 2 : (j + 3) % 2, 1, 2)
        dot(x + j * 2, h + 1, 3)
      }
      break
    case 'chef':
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 13; i++) dot(x + j * 2 - 2 + 1.5 * Math.sin(i * 0.75 + tick * 0.5), i, j, 1, 2)
      for (let j = 0; j < 3; j++) ring(x + (j - 1) * 4, 10 + ((tick + 3 * j) % 7), 2, 3)
      break
    case 'polar':
      beam(x, len, 0.08)
      for (let i = 0; i < 4; i++) dot(x + ((i * 5 + tick) % 7) - 3, 6 + ((tick * 2 + i * 3) % 9), (i % 2) + 1, 1, 2)
      break
    case 'solar':
      for (let y = 0; y < 15; y++) {
        const a = x + Math.sin(y * 0.72 - tick) * y * 0.19,
          r = Math.max(0, Math.round((14 - y) / 4 + pulse * 0.6))
        dot(a - r, y, 0, 2 * r + 1, 2)
        if (r) dot(a - r + 1, y, 1, 2 * r - 1, 2)
        if (y < 9) dot(a - 1, y, 2, 2)
      }
      dot(x - 1, 0, 3, 3, 4)
      break
    case 'flare':
      ports.forEach((p, i) => {
        beam(p, 5 + ((t + 3 * i) % 6), i ? 0.16 : -0.16)
        for (let j = 0; j < 2; j++) dot(p + (i ? 2 : -2), 9 + ((tick + i * 3 + j * 4) % 8), i + 1, 2, 2)
      })
      break
    case 'steam':
      for (let i = 0; i < 4; i++) {
        const y = (i * 4 + tick) % 16,
          u = x + Math.sin(i * 3 + tick * 0.52) * y * 0.24,
          r = 1 + Math.floor(y / 5)
        dot(u - r, y, 0, 2 * r + 1, 3)
        dot(u - r + 1, y - 1, 2, 2 * r - 1, 5)
        dot(u - r, y, 1, r + 1, 2)
      }
      break
    case 'tide':
      for (let i = 0; i < 16; i++) {
        const u = x + Math.sin(i * 0.75 + tick * 2) * 2
        dot(u - 1, i, 0, 4, 2)
        dot(u, i, 1, 2, 2)
        dot(u, i, 3)
        if (i > 4 && i < 12) dot(u - (i - 4) * 0.56, i, 2, 2)
      }
      break
    case 'prism':
      ports.forEach((p, i) => beam(p, 14, (i ? -1 : 1) * (0.56 + pulse * 0.13)))
      spark(x + 5, 8, 2, 2)
      break
    case 'kiln':
      beam(x, 6, 0)
      for (let i = 0; i < 7; i++) {
        const y = ((tick + 3 * i) % 13) + 3,
          u = x + (i % 2 ? -1 : 1) * y * (i % 4) * 0.14
        dot(u - 1, y, 0, 3, 3)
        dot(u, y, 2, 2, 2)
        dot(u, y, 1)
      }
      break
    case 'rescue':
      beam(x, 6, 0)
      for (let i = 0; i < 3; i++) spark(x + (i - 1) * 4, 4 + ((tick + i * 5) % 13), 1 + (i % 2), i === 1 ? 2 : 1)
      break
    case 'sprout':
      for (let i = 0; i < 4; i++) {
        const y = (t + i * 4) % 16,
          size = 8 - Math.floor(y * 0.43)
        dot(x - Math.floor(size / 2), y, 0, size, 3)
        dot(x - Math.floor(size / 2), y, 2, size, 1)
      }
      break
    case 'frost':
      beam(x, 5, 0)
      for (let i = 0; i < 2; i++) {
        const y = 6 + ((t + 5 * i) % 10),
          u = x + (i ? 3 : -3)
        spark(u, y, 1, 3)
        for (const d of [-2, 2]) {
          dot(u + d, y - 2, 2)
          dot(u + d, y + 2, 2)
        }
      }
      break
    case 'rainbow':
      for (let y = 0; y < 15; y++)
        for (const j of [0, 1, 2]) {
          const a = 2 * Math.sin(tick * 0.65 - y * 0.49)
          dot(x + a + (j - 1) * 3 - 1, y, j, 3, 2)
          if ((y + tick) % 7 === 0) dot(x + a + (j - 1) * 3, y, 3)
        }
      break
    case 'orbit':
      beam(x, 12, 0, 0, 3)
      for (let i = 0; i < 2; i++) {
        const y = 3 + ((tick + i * 7) % 13)
        ring(x, y, 3 + Math.round(y / 4), i + 1)
        spark(x + Math.cos(tick * 0.7 + i * 3) * 5, y, i + 1)
      }
      break
    case 'eclipse':
      ports.forEach((p, i) => beam(p, 8 + Math.round((i ? 1 : -1) * pulse * 2), i ? 0.22 : -0.19))
      for (let i = 0; i < 5; i++)
        spark(x + ((i * 11) % 17) - 4, 6 + ((tick + i * 4) % 11), (i % 2) + 1, i === 2 ? 2 : 1)
      break
    case 'oxygen':
      for (let i = 0; i < 5; i++) {
        const y = (tick + 3 * i) % 16,
          u = x + Math.sin(i + tick * 0.45) * 4
        ring(u, y, 1 + (i % 2), 1)
        dot(u - 1, y - 1, 3)
      }
      break
    case 'sunwing':
      for (const d of [-1, 1]) beam(x + 2 * d, len + 1, d * 0.42, 0, 2)
      beam(x, 17, 0, 1, 3)
      spark(x, 10, 2, 3)
      break
    case 'bloom':
      beam(x, 5, 0)
      for (let i = 0; i < 5; i++) {
        const y = 3 + ((tick + i * 3) % 14),
          u = x + Math.sin(tick * 0.35 + i * 4) * y * 0.46
        dot(u, y, 0, 2, 2)
        dot(u - 1, y + 1, 1, 2, 2)
        dot(u, y, 2)
      }
      break
    case 'soda':
      beam(x, 7, 0)
      for (let i = 0; i < 5; i++) {
        const y = 2 + ((tick * 2 + i * 3) % 14),
          u = x + (i % 2 ? -1 : 1) * Math.sqrt(y) * 1.2
        dot(u, y, 1, 2, 2)
        dot(u, y, 3)
      }
      break
    case 'nova':
      beam(x, 17, 0.23, 0, 3)
      for (let i = 0; i < 4; i++) dot(x - 4 + i * 3, 4 + ((t + i * 3) % 8), 2, 1, 5)
      spark(x + 4, 13 + pulse * 2, 2, 2)
      break
    case 'crystal':
      for (let i = 0; i < 4; i++) {
        const y = 1 + ((t + i * 4) % 15),
          u = x + (i % 2 ? -1 : 1) * y * 0.34
        dot(u, y, 0, 1, 5)
        dot(u - 1, y + 1, 1, 3, 3)
        dot(u, y + 1, 2, 1, 2)
        dot(u + 1, y + 2, 3)
      }
      break
    case 'bee':
      ports.forEach((p, i) => {
        for (let j = 0; j < 2; j++) {
          const y = 1 + ((tick + j * 7 + 3 * i) % 13)
          ring(p, y, 2, 1)
          dot(p - 1, y, 2, 3)
        }
      })
      break
    case 'leaf':
      ports.forEach((p, i) => {
        beam(p, 5, i ? 0.13 : -0.13)
        for (let j = 0; j < 2; j++) {
          const y = 5 + ((tick + 5 * j + i) % 11),
            u = p + Math.sin(y * 0.62) * 3
          dot(u - 1, y, 0, 3, 3)
          dot(u, y - 1, 1, 2, 3)
          dot(u + 1, y - 1, 2)
        }
      })
      break
    case 'sonic':
      for (let i = 0; i < 3; i++) {
        const y = 2 + ((tick + i * 5) % 15),
          r = 2 + Math.round(y * 0.36)
        dot(x - r + 2, y, i, 2 * r - 3, 2)
        for (const d of [-1, 1]) dot(x + r * d - 1, y - 2, i, 3, 2)
      }
      break
    case 'lunar':
      beam(x, 6, 0)
      for (let y = 3; y < 16; y++) dot(x + Math.sin(y * 0.42 - tick * 0.5) * 4, y, 1, 2, 2)
      spark(x + Math.sin(5 - tick * 0.5) * 4, 12, 2, 2)
      break
    case 'ink':
      for (let i = 0; i < 6; i++) {
        const y = (tick + i * 3) % 16,
          u = x + ((i % 3) - 1) * y * 0.44
        dot(u - 1, y, 0, 3, 4)
        dot(u - 2, y + 1, 0, 5, 2)
        dot(u, y + 1, 2)
      }
      break
  }
  return paths
}
