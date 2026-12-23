import { svgPath } from './canvas'
import { wake } from './jetEngines'
import { jetAccents, type JetStamp } from './jetAccents'
import type { BeastLook } from '@/lib/starBeast'
export type Jet = BeastLook['back']

// Nozzle centers share the 42 x 46 body grid. A paired motor emits two
// separate streams, not a larger, centered one. The mouth ends at y=35.
function motor(ports: number[], bright: string, shade: string, spark: string, name: string) {
  const colors = [shade, bright, spark, '#fffde4']
  // Two paint passes let details cross the hot core without getting washed out.
  return { ports, colors, inks: [bright + '3d', ...colors, ...colors], name }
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
  ink: motor([30], '#8954cd', '#34205f', '#eda5ff', '墨滴飞溅'),
} satisfies Record<Jet, ReturnType<typeof motor>>

export function jetPaths(skin: Jet, frame: number, thrust = 0.5, wind = 0, stretch = 0.5) {
  return jetRects(skin, frame, thrust, wind, stretch).map(svgPath)
}

// Shared by canvas, SVG and the album. The plume grows along its own axis.
// Symbols are placed on that axis but keep their aspect ratio as thrust changes.
export function jetRects(
  skin: Jet,
  frame: number,
  thrust = 0.5,
  wind = 0,
  stretch = 0.5,
  reuse?: number[][],
) {
  const { ports, inks } = JETS[skin]
  const paths: number[][] = reuse?.length === inks.length ? reuse : inks.map(() => [])
  for (const layer of paths) layer.length = 0
  const power = Math.min(1.18, Math.max(0, thrust))
  const height = (0.23 + 0.77 * power) * stretch
  const compact = stretch < 1
  const width = (compact ? 0.64 : 1.22) * (0.64 + 0.36 * power)
  const centre = (ports[0] + ports[ports.length - 1]) / 2
  const slope = 0.32 + wind
  const time = Math.max(0, frame)
  const drift = Math.sin(time * 0.17) * power * 1.65
  function mark(x: number, y: number, w: number, h: number, ink: number) {
    const v = Math.round(y * height)
    const size = Math.max(1, Math.round(w * width))
    const bottom = Math.round((y + h) * height)
    const u = Math.round(x + v * slope + drift * (y / 48) ** 2 - (size - 1) / 2)
    // Join successive identical scanlines, important on devices without Path2D.
    const layer = paths[ink]
    const last = layer.length - 4
    const top = 35 + v
    const rows = Math.max(1, bottom - v)
    if (
      last >= 0 &&
      layer[last] === u &&
      layer[last + 2] === size &&
      top >= layer[last + 1] &&
      top <= layer[last + 1] + layer[last + 3]
    ) {
      layer[last + 3] = Math.max(layer[last + 3], top + rows - layer[last + 1])
    } else layer.push(u, top, size, rows)
  }
  for (const port of ports) {
    wake(
      skin,
      time,
      power,
      (x, y, w, h, ink) => mark(port + x * width, y, w, h, ink),
      Math.sign(port - centre),
      compact,
    )
  }
  // Keep thumbnails inexpensive. Show the full animation in the selected preview.
  if (!compact) {
    const stampScale = Math.min(width, height)
    const stamp: JetStamp = (x, y, dx, dy, w, h, ink) => {
      const v = Math.round(y * height)
      const size = Math.max(1, Math.ceil(w * stampScale))
      const u = Math.round(
        centre + x * width + dx * stampScale + v * slope + drift * (y / 48) ** 2 - (size - 1) / 2,
      )
      paths[ink].push(u, 35 + v + Math.round(dy * stampScale), size, Math.max(1, Math.ceil(h * stampScale)))
    }
    jetAccents(
      skin,
      time,
      (x, y, w, h, ink) => {
        // Long strokes must bend with the stream, not fall vertically between endpoints.
        const n = Math.ceil(h / 1.8)
        for (let i = 0; i < n; i++) mark(centre + x * width, y + (h * i) / n, w, h / n, ink)
      },
      stamp,
    )
  }
  return paths
}
