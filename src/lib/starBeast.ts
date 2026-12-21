export const SLOTS = ['head', 'body', 'back', 'scene'] as const
export type Slot = (typeof SLOTS)[number]
export const SLOT_NAME = { head: '头部', body: '身体', back: '喷射器', scene: '背景' }
export const DRAW_PRICE = 6
export type DrawCount = 1 | 10
export const RARITIES = ['R', 'SR', 'SSR'] as const
export type Rarity = 'N' | (typeof RARITIES)[number]

// The stable id of a card is slot + skin. Inventory order is independent of art order.
export const CATALOG = {
  head: [
    ['polar', '紫晶骑士', 'N'],
    ['rhino', '小犀牛', 'SR'],
    ['duck', '小黄鸭', 'R'],
    ['cube', '红方块', 'SR'],
    ['solar', '笑脸豆', 'R'],
    ['prism', '小恶魔', 'SR'],
    ['hound', '星际猎犬', 'SSR'],
    ['tide', '暗哨', 'SR'],
    ['sprout', '小青鳄', 'R'],
    ['cat', '夜视猫', 'R'],
    ['frog', '呱呱', 'R'],
    ['cyborg', '机械战警', 'SR'],
    ['bat', '夜行蝠', 'SR'],
    ['eclipse', '黑金国王', 'SSR'],
    ['toast', '奶油吐司', 'R'],
    ['bloom', '蘑菇精', 'R'],
    ['bunny', '樱花兔', 'R'],
    ['nova', '星云水母', 'SR'],
    ['fox', '白面灵狐', 'SR'],
    ['penguin', '小企鹅', 'R'],
    ['panda', '竹林熊猫', 'R'],
    ['bee', '蜜糖蜂', 'R'],
    ['ghost', '幽灵团', 'R'],
    ['dragon', '赤焰龙', 'SSR'],
    ['lion', '金睛醒狮', 'SSR'],
    ['abyss', '幽光鮟鱇', 'SSR'],
    ['rally', '飞驰橘盔', 'R'],
    ['witch', '月桂巫帽', 'SR'],
    ['melon', '西瓜鲨', 'R'],
    ['tomb', '青金胡狼', 'SSR'],
    ['vinyl', '跳频耳机', 'R'],
    ['chef', '猫咪主厨', 'R'],
    ['crane', '丹顶鹤', 'SR'],
    ['lotus', '莲灯精', 'R'],
    ['samurai', '雷角兜', 'SSR'],
    ['peach', '蜜桃冻', 'R'],
    ['clock', '怀表绅士', 'SR'],
    ['orca', '虎鲸帽', 'R'],
    ['scarab', '独角甲虫', 'SR'],
    ['pirate', '骷髅船长', 'SR'],
    ['comet', '星星信使', 'R'],
    ['cactus', '仙人球仔', 'R'],
    ['opera', '翎羽花旦', 'SSR'],
    ['cocoa', '可可熊', 'R'],
    ['medusa', '珊瑚精灵', 'SR'],
    ['magma', '熔岩石灵', 'R'],
    ['pixel', '摇杆小子', 'SR'],
    ['moth', '月光蝶', 'SSR'],
    ['clown', '小丑团长', 'R'],
    ['king', '黎明隼', 'SSR'],
    ['reed', '斗笠剑客', 'SR'],
    ['snow', '雪人团', 'R'],
    ['slime', '青柠果冻', 'R'],
    ['puff', '橙鼓河豚', 'R'],
    ['toad', '红伞菌', 'R'],
    ['knight', '黑曜圣骑', 'SSR'],
    ['chick', '蛋壳鸡仔', 'R'],
    ['owl', '棕羽夜枭', 'SR'],
    ['alien', '天线访客', 'R'],
    ['cassette', '复古磁带', 'SR'],
    ['mummy', '绷带幽灵', 'R'],
    ['swan', '冰晶天鹅', 'SSR'],
    ['radish', '萝卜大王', 'R'],
    ['raccoon', '浣熊侦探', 'SR'],
  ],
  body: [
    ['polar', '月白舱服', 'N'],
    ['sprout', '橙光舱服', 'R'],
    ['solar', '深空蓝', 'R'],
    ['tide', '钛合金', 'SR'],
    ['prism', '脉冲紫', 'SR'],
    ['eclipse', '曜金战甲', 'SSR'],
    ['bloom', '树莓围巾', 'R'],
    ['nova', '银河披风', 'SR'],
    ['ranger', '森林游侠', 'R'],
    ['pilot', '飞行夹克', 'R'],
    ['sailor', '水手服', 'R'],
    ['solarflare', '熔岩龙甲', 'SSR'],
    ['lion', '鎏金狮袍', 'SR'],
    ['abyss', '潜渊鳞甲', 'SSR'],
    ['rally', '方格赛车服', 'SSR'],
    ['witch', '星屑斗篷', 'R'],
    ['melon', '泳圈背心', 'R'],
    ['tomb', '圣甲护卫', 'SR'],
    ['vinyl', '电音夹克', 'SR'],
    ['chef', '红结围裙', 'R'],
    ['crane', '白羽云衣', 'R'],
    ['lotus', '荷叶流苏', 'SR'],
    ['samurai', '紫电胴甲', 'SSR'],
    ['peach', '苏打背带', 'R'],
    ['clock', '黄铜礼服', 'SR'],
    ['orca', '浮冰棉袄', 'R'],
    ['scarab', '叶脉重铠', 'SSR'],
    ['pirate', '远航大衣', 'R'],
    ['comet', '航空邮服', 'R'],
    ['cactus', '荒原披肩', 'SR'],
    ['opera', '琉璃戏袍', 'SR'],
    ['cocoa', '华夫格背心', 'R'],
    ['medusa', '虹鳞纱裙', 'SR'],
    ['magma', '岩浆背心', 'R'],
    ['pixel', '游戏厅夹克', 'SR'],
    ['moth', '星蝶礼裙', 'SSR'],
    ['clown', '双色燕尾', 'R'],
    ['king', '日冕长袍', 'SR'],
    ['reed', '青衫剑衣', 'R'],
    ['snow', '红绒冬衣', 'R'],
  ],
  back: [
    ['polar', '岩芯一号', 'N'],
    ['solar', '赤焰涡轮', 'R'],
    ['flare', '警戒火箭', 'R'],
    ['steam', '蒸汽锅炉', 'R'],
    ['tide', '电弧阵列', 'SR'],
    ['prism', '双钳推进', 'SR'],
    ['kiln', '熔炉引擎', 'R'],
    ['rescue', '急救推进', 'SR'],
    ['sprout', '微笑脉冲', 'R'],
    ['frost', '冰川引擎', 'SR'],
    ['rainbow', '虹光引擎', 'SR'],
    ['orbit', '引力核心', 'SSR'],
    ['eclipse', '黑金引擎', 'SSR'],
    ['oxygen', '深潜气舱', 'SR'],
    ['sunwing', '太阳神翼', 'SSR'],
    ['bloom', '樱花涡扇', 'R'],
    ['soda', '汽泡推进', 'R'],
    ['nova', '彗星引擎', 'SR'],
    ['crystal', '晶棱引擎', 'SR'],
    ['bee', '蜂巢涡轮', 'R'],
    ['leaf', '翠羽双翼', 'R'],
    ['sonic', '音浪炮', 'R'],
    ['lunar', '月牙引擎', 'R'],
    ['ink', '墨迹喷筒', 'R'],
    ['lion', '连珠花炮', 'SSR'],
    ['abyss', '水母脉冲', 'R'],
    ['rally', '氮气双涡轮', 'SR'],
    ['witch', '秘药熔炉', 'SSR'],
    ['melon', '冰瓜汽泵', 'R'],
    ['tomb', '日轮圣甲虫', 'R'],
    ['vinyl', '重低音炮', 'SSR'],
    ['chef', '拉面锅炉', 'R'],
    ['crane', '鹤羽风箱', 'SR'],
    ['lotus', '碧莲花灯', 'R'],
    ['samurai', '太鼓雷鸣', 'SR'],
    ['peach', '软糖气罐', 'R'],
    ['clock', '发条飞轮', 'SSR'],
    ['orca', '冰核反应堆', 'SR'],
    ['scarab', '锹甲双刃', 'R'],
    ['pirate', '海盗舰炮', 'SSR'],
    ['comet', '信封推进', 'R'],
    ['cactus', '左轮火筒', 'R'],
    ['opera', '锦扇火轮', 'SSR'],
    ['cocoa', '巧克力喷泉', 'R'],
    ['medusa', '海葵波束', 'SR'],
    ['magma', '裂地钻头', 'SR'],
    ['pixel', '点阵街机', 'R'],
    ['moth', '荧蝶双翼', 'SR'],
    ['clown', '礼花大炮', 'SR'],
    ['king', '黄金星盘', 'SSR'],
    ['reed', '墨竹剑匣', 'SR'],
    ['snow', '雪橇尾焰', 'R'],
    ['slime', '酸雨喷罐', 'R'],
    ['puff', '珍珠气泡', 'SR'],
    ['toad', '孢子花炮', 'R'],
    ['knight', '圣光长枪', 'SSR'],
    ['chick', '蛋壳火花', 'R'],
    ['owl', '报时沙漏', 'SR'],
    ['alien', '飞碟光束', 'R'],
    ['cassette', '磁带回旋', 'SR'],
    ['mummy', '幽冥之眼', 'R'],
    ['swan', '钻石天翼', 'SSR'],
    ['radish', '胡萝卜炮', 'R'],
    ['raccoon', '探照灯塔', 'R'],
  ],
  scene: [
    ['polar', '浮空原野', 'N'],
    ['sprout', '萤火森林', 'R'],
    ['solar', '落日海湾', 'R'],
    ['tide', '极光雪夜', 'SR'],
    ['prism', '霓虹港口', 'SR'],
    ['eclipse', '黄金神殿', 'SSR'],
    ['bloom', '樱花小径', 'R'],
    ['nova', '星环基地', 'SR'],
    ['dunes', '流沙遗迹', 'R'],
    ['lagoon', '珊瑚浅海', 'R'],
    ['orchard', '风车牧场', 'R'],
    ['rift', '赤月火山', 'SSR'],
    ['lion', '上元灯市', 'R'],
    ['abyss', '失落海城', 'SR'],
    ['rally', '云端赛道', 'R'],
    ['witch', '月影魔堡', 'SSR'],
    ['melon', '椰岛浪花', 'SR'],
    ['tomb', '沙海金字塔', 'SSR'],
    ['vinyl', '午夜声场', 'R'],
    ['chef', '雨巷面馆', 'SR'],
    ['crane', '雾海仙山', 'SR'],
    ['lotus', '莲池月渡', 'R'],
    ['samurai', '雷雨鸟居', 'SSR'],
    ['peach', '桃子工厂', 'R'],
    ['clock', '钟楼黄昏', 'SR'],
    ['orca', '蓝冰峡湾', 'R'],
    ['scarab', '巨树栈道', 'SR'],
    ['pirate', '沉船宝岛', 'R'],
    ['comet', '夜航邮局', 'SR'],
    ['cactus', '余晖峡谷', 'R'],
    ['opera', '水上戏楼', 'SSR'],
    ['cocoa', '饼干村', 'R'],
    ['medusa', '水晶海沟', 'SR'],
    ['magma', '地心矿井', 'R'],
    ['pixel', '方块都市', 'SR'],
    ['moth', '午夜花房', 'SSR'],
    ['clown', '森林马戏团', 'R'],
    ['king', '悬空王城', 'SSR'],
    ['reed', '雨落竹林', 'R'],
    ['snow', '松林雪屋', 'R'],
  ],
} as const satisfies Record<Slot, readonly (readonly [string, string, Rarity])[]>
export type BeastLook = { [S in Slot]: (typeof CATALOG)[S][number][0] }
export const THEMES = {
  lion: '醒狮贺岁',
  abyss: '深海奇航',
  rally: '极速拉力',
  witch: '魔法之夜',
  melon: '盛夏冲浪',
  tomb: '砂金秘境',
  vinyl: '霓虹音浪',
  chef: '深夜食堂',
  crane: '云间鹤舞',
  lotus: '莲灯夜游',
  samurai: '雷霆武士',
  peach: '桃气汽水',
  clock: '发条纪元',
  orca: '极地考察',
  scarab: '翡翠森林',
  pirate: '宝岛航线',
  comet: '彗星邮局',
  cactus: '西部回声',
  opera: '锦绣戏台',
  cocoa: '可可奇遇',
  medusa: '幻彩深渊',
  magma: '地心探险',
  pixel: '街机风暴',
  moth: '静夜花园',
  clown: '梦幻马戏',
  king: '沙漠王座',
  reed: '竹影江湖',
  snow: '初雪冬夜',
} as const
export type Theme = keyof typeof THEMES
export const themeLooks = (Object.keys(THEMES) as Theme[]).map((skin) => ({
  head: skin,
  body: skin,
  back: skin,
  scene: skin,
}))
export const themeName = (look: BeastLook) => themeLooks.find((t) => SLOTS.every((s) => t[s] === look[s]))?.head
export type CardId = { [S in Slot]: `${S}-${BeastLook[S]}` }[Slot]
export type Card = {
  [S in Slot]: {
    id: `${S}-${BeastLook[S]}`
    name: string
    slot: S
    skin: BeastLook[S]
    tier: Rarity
  }
}[Slot]

export const STARTER: BeastLook = { head: 'polar', body: 'polar', back: 'polar', scene: 'polar' }
export const CARDS: Card[] = SLOTS.flatMap((slot) => {
  const entries = CATALOG[slot]
  return entries.map(
    ([skin, name, tier]) =>
      ({
        id: slot + '-' + skin,
        name,
        slot,
        skin,
        tier,
      }) as Card,
  )
})
export const FREE_CARDS = CARDS.filter((card) => card.tier === 'N').map((card) => card.id)
const rank = { N: 0, R: 1, SR: 2, SSR: 3 }
export const INVENTORY = [...CARDS].sort((a, b) => rank[b.tier] - rank[a.tier])
const byId = new Map<string, Card>(CARDS.map((c) => [c.id, c]))
export const cardById = (id: unknown) => (typeof id === 'string' ? byId.get(id) : undefined)
export const partName = (look: BeastLook, slot: Slot) => cardById(slot + '-' + look[slot])?.name ?? ''
export function wear(look: BeastLook, card: Card): BeastLook {
  return { ...look, [card.slot]: card.skin }
}

// Historical receipts covered the whole family. Never infer a bundle from a
// new receipt, even where its card id was already in the original catalogue.
const legacy: Partial<Record<CardId, CardId[]>> = {
  'head-sprout': ['head-frog', 'head-cat'],
  'head-solar': ['head-toast', 'head-duck'],
  'head-tide': ['head-cyborg', 'head-rhino'],
  'head-prism': ['head-cube', 'head-bat'],
  'head-eclipse': ['head-hound'],
  'head-bloom': ['head-bunny'],
  'head-nova': ['head-fox'],
  'back-sprout': ['back-kiln'],
  'back-solar': ['back-flare', 'back-steam'],
  'back-tide': ['back-rescue', 'back-oxygen'],
  'back-prism': ['back-rainbow', 'back-frost'],
  'back-eclipse': ['back-orbit', 'back-sunwing'],
  'back-bloom': ['back-soda'],
  'back-nova': ['back-crystal'],
}
export function ownedCards(draws: { card: CardId; single?: true }[] = []) {
  const owned = new Set(FREE_CARDS)
  for (const draw of draws) {
    owned.add(draw.card)
    if (!draw.single) for (const extra of legacy[draw.card] ?? []) owned.add(extra)
  }
  return [...owned]
}
export type StoredLook = Partial<BeastLook> & { variants?: Partial<Record<Slot, number>> }
export function restoreLook(stored?: StoredLook): BeastLook {
  let look = STARTER
  for (const slot of SLOTS) {
    const base = cardById(slot + '-' + stored?.[slot])
    if (!base) continue
    const variant = stored?.variants?.[slot] ?? 0
    look = wear(look, cardById(legacy[base.id]?.[variant - 1]) ?? base)
  }
  return look
}
