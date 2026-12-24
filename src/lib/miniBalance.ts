import { CARDS, SLOT_NAME } from './starBeast'
// Values are in player-facing units. One spark is 10,000 ledger units.
// Keep the catalog independent of the game so the same constraints drive the editor and server.
export type BalanceField = {
  key: string
  group: string
  section: string
  label: string
  unit: string
  base: number
  min: number
  max: number
  step: number
}
export type Settings = Readonly<Record<string, number>>
export type Balance = { revision: number; values: Settings }
export const fields: BalanceField[] = []
const defaults: Record<string, number> = Object.create(null)
function section(group: string, section: string) {
  return (key: string, label: string, base: number, unit: string, min: number, max: number, step = 1) => {
    if (key in defaults) throw new Error('Duplicate parameter ' + key)
    defaults[key] = base
    fields.push({ key, group, section, label, base, unit, min, max, step })
  }
}
const income = section('航线与奖励', '飞行结算')
income('incomePct', '火花发放比例 · 实跑、宝箱、展柜、航站及宝物与套装回收', 40, '%', 0, 100)
income('mentorPct', '直属师傅奖励 · 按实跑到账额', 5, '%', 0, 100)
income('initial', '新玩家初始火花', 0, '火花', 0, 10000, 0.0001)
income('meter', '每米收益', 0.0008, '火花', 0, 0.1, 0.0001)
income('coin', '每枚金币收益', 0.0024, '火花', 0, 0.5, 0.0001)
income('chestBase', '宝箱保底', 1, '火花', 0, 500)
income('chestStep', '宝箱递增间距', 500, '米', 1, 100000)
income('chestAdd', '每档增加', 1, '火花', 0, 500)
income('chestMax', '单局宝箱上限', 5, '火花', 0, 500)
income('missionMeters', '挑战距离', 100, '米', 0, 100000)
income('missionCoins', '挑战金币', 50, '枚', 0, 10000)
income('missionRides', '挑战骑乘次数', 1, '次', 0, 100)
income('missionBonus', '完成挑战奖励', 10, '枚金币', 0, 1000)
income('nearEvery', '擦边奖励间隔', 3, '次', 1, 100)
income('nearCoins', '擦边奖励', 6, '枚金币', 0, 1000)
income('duplicate', '重复道具折算', 3, '枚金币', 0, 100)
for (const [i, name] of ['浮空原野', '极光雪夜', '霓虹港口', '赤月火山'].entries()) {
  const route = section('航线与奖励', name)
  route('gate' + i, '装备门槛', [0, 1.5, 5, 13][i], '火花', 0, 10000, 0.0001)
  route('reward' + i, '收益倍率', [1, 1.5, 2.25, 3.5][i], '倍', 0, 30, 0.01)
  route('pace' + i, '初始速度', [100, 110, 120, 130][i], 'px/s', 50, 260)
}
const pack = section('卡包与商店', '收集进度')
pack('welcome', '初始卡包', 2, '包', 0, 100)
pack('pack', '每包所需里程', 500, '米', 1, 100000)
pack('scene', '每张背景所需里程', 600, '米', 1, 100000)
pack('rideChance', '额外龙骑皮肤概率', 8, '%', 0, 100, 0.01)
pack('pitySR', 'SR 保底包数', 10, '包', 1, 1000)
pack('pitySSR', 'SSR 保底包数', 50, '包', 1, 10000)
for (const [i, t] of ['R', 'SR', 'SSR'].entries()) {
  const set = section('卡包与商店', t + ' 套装')
  set('odds' + t, '飞行纪念包概率', [85, 13, 2][i], '%', 0, 100, 0.01)
  set('buy' + t, '商店售价', [4, 12, 30][i], '火花', 0.0001, 100000, 0.0001)
  set('sell' + t, '官方回收', [0.4, 1.5, 5][i], '火花', 0, 100000, 0.0001)
}
for (const [id, name, price, rates] of [
  ['stardust', '星尘包', 5, [75, 21, 4]],
  ['starlight', '星辉包', 10, [58, 33, 9]],
  ['legend', '传说包', 20, [35, 45, 20]],
  ['myth', '至尊包', 40, [20, 50, 30]],
] as const) {
  const offer = section('卡包与商店', name + ' · 价格')
  offer('pack_' + id, '每包价格', price, '火花', 0.0001, 100000, 0.0001)
  const chance = section('卡包与商店', name + ' · 概率')
  ;(['R', 'SR', 'SSR'] as const).forEach((tier, i) =>
    chance('odds_' + id + '_' + tier, tier + ' 概率', rates[i], '%', 0, 100, 0.01),
  )
}
const kit = section('起飞道具', '携带与被动效果')
kit('capacity', '最多携带', 6, '件', 1, 6)
kit('radar', '探宝雷达 · 拾取范围', 12, 'px', 0, 80)
kit('core', '龙能核心 · 初始能量', 30, '%', 0, 100)
kit('lens', '聚焦镜 · 瞄准容差', 3, 'px', 0, 40)
kit('wing', '远航翼 · 里程加成', 20, '%', 0, 300)
kit('boost', '弹射引擎 · 起飞冲刺', 3, '秒', 0.1, 60, 0.1)
const durations: Record<string, [string, number, number]> = {
  // The in-flight rush keeps its length: it sets the pace of precision routes.
  rush: ['破障冲刺', 4.5, 2.6],
  magnet: ['强力磁场', 9, 6.5],
  double: ['双倍金币', 9, 6.5],
  slow: ['时空缓流', 7, 4.8],
  stream: ['星屑航道', 8, 5],
}
for (const [id, [name, manual, drop]] of Object.entries(durations)) {
  const duration = section('起飞道具', '持续时间')
  duration('manual_' + id, name + ' · 手动', manual, '秒', 0.1, 60, 0.1)
  duration('drop_' + id, name + ' · 途中', drop, '秒', 0.1, 60, 0.1)
}
const vault = section('展柜与宝物', '展位与收益')
vault('slots', '新账号初始展位', 3, '格', 1, 100)
vault('slotBase', '首次扩容价格', 0.5, '火花', 0.0001, 1000, 0.0001)
vault('slotStep', '每次递增系数', 0.25, '火花', 0, 1000, 0.0001)
vault('slotCurve', '次数平方系数', 0.05, '火花', 0, 1000, 0.0001)
vault('yieldCap', '最低待领上限', 1, '火花', 0, 1000, 0.0001)
vault('yieldDays', '可累计日收益', 1, '天', 0, 30, 0.01)
const land = section('航站', '限购与交易')
land('hold', '每人限持', 2, '块', 1, 4)
land('perTrack', '单航线限持', 1, '块', 1, 4)
land('landSale', '地价回收比例', 75, '%', 0, 100, 0.01)
land('buildingSale', '建筑回收比例', 50, '%', 0, 100, 0.01)
land('premium', '客流最高溢价', 150, '%', 0, 1000, 0.1)
land('halfTraffic', '半溢价日均客流', 50, '人', 1, 100000)
land('days', '客流统计窗口', 7, '天', 1, 30)
land('maxLevel', '可建最高等级', 10, '级', 1, 10)
for (const [i, meters] of [0, 20, 42, 68, 105, 150, 205, 275, 365, 480, 10000].entries()) {
  section('航站', '地价锚点 · 区间内按比例插值')(
    'land' + i,
    meters + ' m',
    [199999999, 99999999, 9999999, 1299, 299, 99, 45, 22, 12, 6, 0.6][i],
    '火花',
    0.01,
    300000000,
    0.01,
  )
}
for (let i = 1; i <= 10; i++) {
  const floor = section('航站', '建筑 Lv.' + i)
  floor('cost' + i, '累计建造费', [0, 0, 5, 12, 24, 42, 68, 104, 152, 216, 300][i], '火花', 0, 1000000, 0.01)
  floor(
    'pass' + i,
    '每位访客奖励',
    [0, 0.02, 0.05, 0.1, 0.13, 0.16, 0.19, 0.22, 0.25, 0.28, 0.32][i],
    '火花',
    0,
    100,
    0.0001,
  )
}
const fly = section('速度与障碍', '加速曲线')
fly('accel', '最高附加速度', 130, 'px/s', 0, 300)
fly('halfTime', '达到一半增速', 58, '秒', 1, 600)
fly('densityStart', '开始加密障碍', 100, '米', 0, 5000)
fly('densitySpan', '障碍加密过程', 650, '米', 10, 10000)
fly('densityGap', '最终缩短间距', 30, 'px', 0, 70)
const obstacle = section('速度与障碍', '障碍间距与强度')
obstacle('intro', '首个障碍位置', 170, 'px', 140, 500)
obstacle('basicGap', '普通障碍间距', 155, 'px', 110, 500)
obstacle('gapSpread', '间距随机范围', 46, 'px', 1, 200)
obstacle('gapLevel', '每级地图间距缩短', 4, 'px', 0, 20)
obstacle('armLevel', '每级障碍加长', 2, 'px', 0, 10)
obstacle('mountGap', '坐骑段间距', 218, 'px', 160, 600)
obstacle('rocketGap', '导弹段间距', 245, 'px', 150, 600)
obstacle('laserGap', '激光段间距', 330, 'px', 160, 800)
obstacle('rocketEvery', '导弹间隔', 7, '段', 4, 100)
obstacle('laserEvery', '激光间隔', 7, '段', 6, 100)
obstacle('rotorEvery', '旋转障碍间隔', 7, '段', 2, 100)
obstacle('rotorRoll', '额外旋转障碍基数', 5, '段', 4, 100)
obstacle('introSafe', '起步普通障碍数量', 3, '段', 2, 40)
obstacle('rotation', '旋转角速度', 0.034, '弧度/帧', 0, 0.1, 0.001)
obstacle('lock', '导弹锁定距离', 160, 'px', 60, 250)
obstacle('missile', '导弹相对速度', 2.6, '倍', 1, 6, 0.1)
obstacle('laserWarn', '激光预警距离', 410, 'px', 120, 600)
obstacle('laserOn', '激光提前判定', 10, 'px', 0, 35)
obstacle('laserOff', '激光延后判定', 36, 'px', 5, 55)
const loot = section('掉落与撤离', '沿途刷新')
loot('mountEvery', '随机龙骑间隔', 14, '段', 2, 100)
loot('toolEvery', '道具刷新间隔', 6, '段', 3, 100)
loot('shieldOneIn', '护盾保留率分母', 3, '分之一', 1, 100)
loot('chestEvery', '宝箱候选间隔', 3, '段', 2, 100)
loot('chestChance', '候选宝箱出现概率', 25, '%', 0, 100, 0.01)
loot('cacheEvery', '宝物泡泡间隔', 3, '段', 1, 100)
loot('guardEvery', '守卫间隔', 2, '个泡泡', 1, 100)
loot('guardHP', '守卫生命', 3, '次', 1, 20)
loot('shotInterval', '射击间隔', 7, '帧', 1, 40)
loot('bag', '背包格数', 6, '格', 1, 6)
loot('coinGap', '金币列间距', 18, 'px', 12, 48)
for (const [i, rows] of [3, 2, 1, 3, 1, 2, 2, 3, 1].entries())
  loot('rows' + i, '第 ' + (i + 1) + ' 段金币', rows, '排', 1, 3)
const gate = section('掉落与撤离', '撤离门')
gate('firstExit', '首个撤离口', 108, '米', 30, 2000)
gate('firstRandom', '首个随机区间', 45, '米', 1, 500)
gate('exitGap', '后续撤离口间距', 160, '米', 30, 3000)
gate('exitRandom', '后续随机区间', 60, '米', 1, 1000)
gate('swingEvery', '每几个门出现移动门', 2, '个', 1, 50)
gate('exitWidth', '开放距离', 5, '米', 2, 20)
gate('exitHeight', '单侧判定高度', 20, 'px', 16, 42)
gate('swing', '门移动幅度', 22, 'px', 0, 30)
gate('period', '移动周期', 132, '帧', 30, 600)
gate('alert', '门预告距离', 28, '米', 5, 120)
const depth = section('掉落与撤离', '宝物品质 · 每千次')
depth('depth', '深度每级距离', 180, '米', 1, 5000)
depth('depthMax', '最大深度', 10, '级', 0, 50)
depth('redStep', '普通红色递增间隔', 5, '级', 1, 50)
for (const [i, kind] of ['普通', '守卫'].entries()) {
  const rarity = section('掉落与撤离', kind + '泡泡 · 每千次')
  const k = i ? 'guard' : 'normal'
  rarity(k + 'Red', '红色基础', [1, 3][i], '‰', 0, 1000)
  rarity(k + 'RedAdd', '红色递增', 1, '‰', 0, 1000)
  rarity(k + 'Gold', '金色基础', [3, 16][i], '‰', 0, 1000)
  rarity(k + 'GoldAdd', '金色每级递增', [2, 6][i], '‰', 0, 1000)
  rarity(k + 'Purple', '紫色基础', [44, 180][i], '‰', 0, 1000)
  rarity(k + 'PurpleAdd', '紫色每级递增', 10, '‰', 0, 1000)
  rarity(k + 'Blue', '蓝色基础', [288, 801][i], '‰', 0, 1000)
  rarity(k + 'BlueAdd', '蓝色每级增减', [8, -17][i], '‰', -100, 100)
}
const runes = section('符文与拾取', '符文与冲刺')
runes('aim2', '完美容差', 9, 'px', 0, 70)
runes('aim1', '精准容差', 19, 'px', 0, 70)
runes('runeRadius', '符文拾取距离', 26, 'px', 5, 100)
runes('rideRuneRadius', '骑乘符文距离', 33, 'px', 5, 100)
for (const [i, name] of ['星屑', '星芒', '流光', '辉光', '星河', '极光', '完美共鸣'].entries())
  runes('rune' + i, name, [12, 16, 19, 22, 36, 50, 82][i], '米', 1, 5000)
const pickup = section('符文与拾取', '拾取与生效范围')
pickup('coinRadius', '金币拾取', 22, 'px', 5, 150)
pickup('toolRadius', '道具拾取', 35, 'px', 5, 150)
pickup('rideToolRadius', '骑乘道具拾取', 42, 'px', 5, 150)
pickup('rideRadius', '龙骑拾取', 42, 'px', 5, 150)
pickup('lootRadius', '泡泡拾取', 39, 'px', 5, 120)
pickup('rideLootRadius', '骑乘泡泡拾取', 56, 'px', 5, 120)
pickup('magnet', '磁场金币吸力', 88, 'px', 10, 200)
pickup('pull', '磁场宝物吸力', 65, 'px', 10, 150)
pickup('vortex', '风卷万物吸力', 138, 'px', 10, 150)
pickup('streamEvery', '星轨结算间隔', 12, '帧', 1, 90)
pickup('streamCoins', '星轨金币', 3, '枚', 0, 100)
pickup('streamRadius', '星轨容差', 26, 'px', 1, 100)
pickup('double', '金币道具倍率', 2, '倍', 1, 20)
const energy = section('龙骑技能', '蓄能与保护')
energy('charge', '满能量', 360, '点', 1, 6000)
energy('autoCharge', '每帧回复', 1, '点', 0, 100)
energy('coinCharge', '金币充能', 4, '点', 0, 100)
energy('chargeMax', '单帧金币充能上限', 18, '点', 0, 1000)
energy('toolCharge', '道具充能', 24, '点', 0, 1000)
energy('lootCharge', '宝物充能', 36, '点', 0, 1000)
energy('guard', '骑乘保护', 90, '帧', 0, 600)
energy('bail', '落龙保护', 36, '帧', 0, 600)
energy('mountWait', '落龙后禁骑', 120, '米', 0, 2000)
energy('blinkCooldown', '瞬移冷却', 51, '帧', 1, 600)
energy('flipCooldown', '重力反转冷却', 12, '帧', 1, 600)
energy('burn', '龙息攻击距离', 148, 'px', 30, 220)
energy('blinkBonus', '幻月金币倍率', 2, '倍', 1, 20)
const scale = section('龙骑技能', '速度倍率')
for (const [i, id] of [
  'bikeSpeed',
  'gravitySpeed',
  'slowSpeed',
  'rushSpeed',
  'boostBike',
  'boostGravity',
  'boostSpeed',
].entries())
  scale(
    id,
    ['雷霆突进', '引力奇点', '时空缓流', '破障冲刺', '迅雷龙大招叠加符文', '逆星龙大招叠加符文', '符文冲刺'][
      i
    ],
    [1.95, 0.5, 0.58, 1.19, 2.1, 1.1, 1.65][i],
    '倍',
    0.1,
    4,
    0.01,
  )
section('起飞道具', '商店售价')('tool_boost', '弹射引擎', 0.18, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_armor', '护盾舱', 0.28, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_radar', '探宝雷达', 0.16, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_core', '龙能核心', 0.24, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_lens', '聚焦镜', 0.2, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_wing', '远航翼', 0.3, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_rush', '破障冲刺', 0.32, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_magnet', '强力磁场', 0.16, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_double', '双倍金币', 0.2, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_slow', '时空缓流', 0.18, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_stream', '星屑航道', 0.22, '火花', 0, 1000, 0.0001)
section('起飞道具', '商店售价')('tool_shield', '备用护盾', 0.35, '火花', 0, 1000, 0.0001)
section('龙骑皮肤', '迅雷龙')('skin_race', '赤焰奔雷', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '云羽龙')('skin_petal', '樱花云羽', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '烛火龙')('skin_jade', '青玉游龙', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '迅雷龙')('skin_sun', '黑金疾影', 90, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '云羽龙')('skin_nebula', '星云幻羽', 90, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '烛火龙')('skin_frost', '霜蓝极光', 90, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '岩甲龙')('skin_oni', '赤鬼将军', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '岩甲龙')('skin_seraph', '白金圣铠', 90, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '逆星龙')('skin_shark', '深蓝渊星', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '逆星龙')('skin_nova', '日蚀之刃', 90, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '幻月龙')('skin_sakura', '春日花嫁', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '幻月龙')('skin_oracle', '九霄灵梦', 90, '火花', 0, 100000, 0.0001)
section('部件加成', '金币吸力')('perk_magnet_R', 'R', 4, 'px', 0, 100)
section('部件加成', '金币吸力')('perk_magnet_SR', 'SR', 8, 'px', 0, 100)
section('部件加成', '金币吸力')('perk_magnet_SSR', 'SSR', 12, 'px', 0, 100)
section('部件加成', '寻宝范围')('perk_loot_R', 'R', 5, 'px', 0, 100)
section('部件加成', '寻宝范围')('perk_loot_SR', 'SR', 9, 'px', 0, 100)
section('部件加成', '寻宝范围')('perk_loot_SSR', 'SSR', 14, 'px', 0, 100)
section('部件加成', '符文准心')('perk_aim_R', 'R', 1, 'px', 0, 100)
section('部件加成', '符文准心')('perk_aim_SR', 'SR', 2, 'px', 0, 100)
section('部件加成', '符文准心')('perk_aim_SSR', 'SSR', 4, 'px', 0, 100)
section('部件加成', '金币收益')('perk_coin_R', 'R', 8, '%', 0, 500)
section('部件加成', '金币收益')('perk_coin_SR', 'SR', 16, '%', 0, 500)
section('部件加成', '金币收益')('perk_coin_SSR', 'SSR', 25, '%', 0, 500)
section('部件加成', '骑乘无敌')('perk_guard_R', 'R', 12, '帧', 0, 600)
section('部件加成', '骑乘无敌')('perk_guard_SR', 'SR', 24, '帧', 0, 600)
section('部件加成', '骑乘无敌')('perk_guard_SSR', 'SSR', 36, '帧', 0, 600)
section('部件加成', '初始龙能')('perk_charge_R', 'R', 8, '%', 0, 100)
section('部件加成', '初始龙能')('perk_charge_SR', 'SR', 16, '%', 0, 100)
section('部件加成', '初始龙能')('perk_charge_SSR', 'SSR', 25, '%', 0, 100)
section('部件加成', '道具时长')('perk_duration_R', 'R', 18, '帧', 0, 600)
section('部件加成', '道具时长')('perk_duration_SR', 'SR', 36, '帧', 0, 600)
section('部件加成', '道具时长')('perk_duration_SSR', 'SSR', 54, '帧', 0, 600)
section('部件加成', '道具范围')('perk_pickup_R', 'R', 4, 'px', 0, 100)
section('部件加成', '道具范围')('perk_pickup_SR', 'SR', 8, 'px', 0, 100)
section('部件加成', '道具范围')('perk_pickup_SSR', 'SSR', 12, 'px', 0, 100)
section('部件加成', '里程')('perk_miles_R', 'R', 6, '%', 0, 500)
section('部件加成', '里程')('perk_miles_SR', 'SR', 12, '%', 0, 500)
section('部件加成', '里程')('perk_miles_SSR', 'SSR', 20, '%', 0, 500)
section('部件加成', '符文冲刺')('perk_rush_R', 'R', 10, '%', 0, 500)
section('部件加成', '符文冲刺')('perk_rush_SR', 'SR', 20, '%', 0, 500)
section('部件加成', '符文冲刺')('perk_rush_SSR', 'SSR', 30, '%', 0, 500)
section('部件加成', '大招时长')('perk_skill_R', 'R', 12, '帧', 0, 600)
section('部件加成', '大招时长')('perk_skill_SR', 'SR', 24, '帧', 0, 600)
section('部件加成', '大招时长')('perk_skill_SSR', 'SSR', 36, '帧', 0, 600)
section('部件加成', '起飞时长')('perk_launch_R', 'R', 18, '帧', 0, 600)
section('部件加成', '起飞时长')('perk_launch_SR', 'SR', 36, '帧', 0, 600)
section('部件加成', '起飞时长')('perk_launch_SSR', 'SSR', 54, '帧', 0, 600)
section('龙骑技能', '大招时长')('skill_bike', '雷霆突进', 168, '帧', 1, 1800)
section('龙骑技能', '大招时长')('skill_ray', '风卷万物', 330, '帧', 1, 1800)
section('龙骑技能', '大招时长')('skill_drake', '焚天龙息', 228, '帧', 1, 1800)
section('龙骑技能', '大招时长')('skill_mech', '山岳壁垒', 216, '帧', 1, 1800)
section('龙骑技能', '大招时长')('skill_gravity', '引力奇点', 312, '帧', 1, 1800)
section('龙骑技能', '大招时长')('skill_blink', '幻月穿梭', 240, '帧', 1, 1800)
section('龙骑技能', '金币拾取半径')('range_bike', '迅雷龙', 68, 'px', 5, 150)
section('龙骑技能', '金币拾取半径')('range_mech', '岩甲龙', 60, 'px', 5, 150)
section('龙骑技能', '金币拾取半径')('range_blink', '幻月龙', 56, 'px', 5, 150)
section('龙骑技能', '金币拾取半径')('range_gravity', '逆星龙', 25, 'px', 5, 150)
section('龙骑技能', '金币拾取半径')('range_drake', '烛火龙', 36, 'px', 5, 150)
section('龙骑技能', '金币拾取半径')('range_ray', '云羽龙', 47, 'px', 5, 150)
section('展柜与宝物', '绿色宝物')('price_leaf', '风向羽 · 回收', 0.08, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '绿色宝物')('daily_leaf', '风向羽 · 日收益', 0.02, '火花', 0, 10, 0.0001)
section('展柜与宝物', '绿色宝物')('price_bottle', '云汽水 · 回收', 0.09, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '绿色宝物')('daily_bottle', '云汽水 · 日收益', 0.016, '火花', 0, 10, 0.0001)
section('展柜与宝物', '绿色宝物')('price_cog', '黄铜齿轮 · 回收', 0.11, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '绿色宝物')('daily_cog', '黄铜齿轮 · 日收益', 0.018, '火花', 0, 10, 0.0001)
section('展柜与宝物', '绿色宝物')('price_acorn', '浮空橡果 · 回收', 0.06, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '绿色宝物')('daily_acorn', '浮空橡果 · 日收益', 0.013, '火花', 0, 10, 0.0001)
section('展柜与宝物', '绿色宝物')('price_kite', '纸鸢 · 回收', 0.1, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '绿色宝物')('daily_kite', '纸鸢 · 日收益', 0.023, '火花', 0, 10, 0.0001)
section('展柜与宝物', '绿色宝物')('price_sprig', '翡翠幼苗 · 回收', 0.07, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '绿色宝物')('daily_sprig', '翡翠幼苗 · 日收益', 0.025, '火花', 0, 10, 0.0001)
section('展柜与宝物', '蓝色宝物')('price_compass', '逆流罗盘 · 回收', 0.18, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '蓝色宝物')('daily_compass', '逆流罗盘 · 日收益', 0.05, '火花', 0, 10, 0.0001)
section('展柜与宝物', '蓝色宝物')('price_crystal', '极光晶簇 · 回收', 0.24, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '蓝色宝物')('daily_crystal', '极光晶簇 · 日收益', 0.058, '火花', 0, 10, 0.0001)
section('展柜与宝物', '蓝色宝物')('price_bell', '引龙铃 · 回收', 0.21, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '蓝色宝物')('daily_bell', '引龙铃 · 日收益', 0.042, '火花', 0, 10, 0.0001)
section('展柜与宝物', '蓝色宝物')('price_anchor', '潮汐锚 · 回收', 0.27, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '蓝色宝物')('daily_anchor', '潮汐锚 · 日收益', 0.037, '火花', 0, 10, 0.0001)
section('展柜与宝物', '蓝色宝物')('price_pearl', '星海蚌珠 · 回收', 0.29, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '蓝色宝物')('daily_pearl', '星海蚌珠 · 日收益', 0.063, '火花', 0, 10, 0.0001)
section('展柜与宝物', '蓝色宝物')('price_ice', '永冻雪花 · 回收', 0.16, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '蓝色宝物')('daily_ice', '永冻雪花 · 日收益', 0.054, '火花', 0, 10, 0.0001)
section('展柜与宝物', '紫色宝物')('price_hourglass', '星砂漏斗 · 回收', 0.55, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '紫色宝物')('daily_hourglass', '星砂漏斗 · 日收益', 0.095, '火花', 0, 10, 0.0001)
section('展柜与宝物', '紫色宝物')('price_egg', '月蚀龙蛋 · 回收', 0.45, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '紫色宝物')('daily_egg', '月蚀龙蛋 · 日收益', 0.12, '火花', 0, 10, 0.0001)
section('展柜与宝物', '紫色宝物')('price_wing', '天使之翼 · 回收', 0.61, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '紫色宝物')('daily_wing', '天使之翼 · 日收益', 0.115, '火花', 0, 10, 0.0001)
section('展柜与宝物', '紫色宝物')('price_moon', '弦月钩 · 回收', 0.7, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '紫色宝物')('daily_moon', '弦月钩 · 日收益', 0.135, '火花', 0, 10, 0.0001)
section('展柜与宝物', '紫色宝物')('price_mask', '幻影面具 · 回收', 0.82, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '紫色宝物')('daily_mask', '幻影面具 · 日收益', 0.108, '火花', 0, 10, 0.0001)
section('展柜与宝物', '紫色宝物')('price_potion', '夜雾灵药 · 回收', 0.42, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '紫色宝物')('daily_potion', '夜雾灵药 · 日收益', 0.156, '火花', 0, 10, 0.0001)
section('展柜与宝物', '金色宝物')('price_crown', '太阳王冠 · 回收', 1.5, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '金色宝物')('daily_crown', '太阳王冠 · 日收益', 0.26, '火花', 0, 10, 0.0001)
section('展柜与宝物', '金色宝物')('price_phoenix', '不死鸟 · 回收', 1.85, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '金色宝物')('daily_phoenix', '不死鸟 · 日收益', 0.31, '火花', 0, 10, 0.0001)
section('展柜与宝物', '金色宝物')('price_planet', '微型星环 · 回收', 2.05, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '金色宝物')('daily_planet', '微型星环 · 日收益', 0.24, '火花', 0, 10, 0.0001)
section('展柜与宝物', '金色宝物')('price_harp', '晨曦竖琴 · 回收', 1.32, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '金色宝物')('daily_harp', '晨曦竖琴 · 日收益', 0.23, '火花', 0, 10, 0.0001)
section('展柜与宝物', '金色宝物')('price_chalice', '曜金圣杯 · 回收', 1.7, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '金色宝物')('daily_chalice', '曜金圣杯 · 日收益', 0.29, '火花', 0, 10, 0.0001)
section('展柜与宝物', '金色宝物')('price_key', '天门之钥 · 回收', 2.2, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '金色宝物')('daily_key', '天门之钥 · 日收益', 0.21, '火花', 0, 10, 0.0001)
section('展柜与宝物', '红色宝物')('price_heart', '龙心石 · 回收', 3.0, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '红色宝物')('daily_heart', '龙心石 · 日收益', 0.4, '火花', 0, 10, 0.0001)
section('展柜与宝物', '红色宝物')('price_sword', '赤焰圣剑 · 回收', 4.2, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '红色宝物')('daily_sword', '赤焰圣剑 · 日收益', 0.48, '火花', 0, 10, 0.0001)
section('展柜与宝物', '红色宝物')('price_eye', '绯月之眼 · 回收', 4.6, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '红色宝物')('daily_eye', '绯月之眼 · 日收益', 0.45, '火花', 0, 10, 0.0001)
section('展柜与宝物', '红色宝物')('price_ember', '焚星火种 · 回收', 3.8, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '红色宝物')('daily_ember', '焚星火种 · 日收益', 0.53, '火花', 0, 10, 0.0001)
section('展柜与宝物', '红色宝物')('price_trident', '熔岩三叉戟 · 回收', 5.5, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '红色宝物')('daily_trident', '熔岩三叉戟 · 日收益', 0.38, '火花', 0, 10, 0.0001)
section('展柜与宝物', '红色宝物')('price_rose', '红莲蔷薇 · 回收', 4.9, '火花', 0, 1000, 0.0001)
section('展柜与宝物', '红色宝物')('daily_rose', '红莲蔷薇 · 日收益', 0.62, '火花', 0, 10, 0.0001)
section('龙骑皮肤', '迅雷龙')('skin_tide-bike', '冰海龙骑', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '迅雷龙')('skin_thorn-bike', '荆棘猎手', 60, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '迅雷龙')('skin_dawn-bike', '曙光战神', 90, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '岩甲龙')('skin_tide-mech', '潜渊泰坦', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '岩甲龙')('skin_thorn-mech', '苍翠巨像', 60, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '岩甲龙')('skin_dawn-mech', '天穹圣盾', 90, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '烛火龙')('skin_tide-drake', '鲸落冰龙', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '烛火龙')('skin_thorn-drake', '森罗木龙', 60, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '烛火龙')('skin_dawn-drake', '鎏金应龙', 90, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '云羽龙')('skin_tide-ray', '薄荷流光', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '云羽龙')('skin_thorn-ray', '花园彩羽', 60, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '云羽龙')('skin_dawn-ray', '皓日神羽', 90, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '逆星龙')('skin_tide-gravity', '极光流星', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '逆星龙')('skin_thorn-gravity', '毒藤星芒', 60, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '逆星龙')('skin_dawn-gravity', '太阳风暴', 90, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '幻月龙')('skin_tide-blink', '极地雪灵', 36, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '幻月龙')('skin_thorn-blink', '幽林魅影', 60, '火花', 0, 100000, 0.0001)
section('龙骑皮肤', '幻月龙')('skin_dawn-blink', '流金天梦', 90, '火花', 0, 100000, 0.0001)

const handling = section('速度与障碍', '飞行操控')
handling('lift', '起跳速度', 67, 'px/s', 0, 200)
handling('brake', '下坠点按保留速度', 76, '%', 0, 100)
handling('maxVy', '垂直限速', 164, 'px/s', 60, 350)
handling('thrust', '喷气推力', 455, 'px/s²', 50, 1200)
handling('gravity', '下坠加速度', 390, 'px/s²', 50, 1200)
const dragon = section('龙骑技能', '操控与出现权重')
for (const [id, label] of Object.entries({
  bike: '迅雷龙',
  mech: '岩甲龙',
  gravity: '逆星龙',
  ray: '云羽龙',
  blink: '幻月龙',
  drake: '烛火龙',
})) {
  dragon('weight_' + id, label + ' · 出现权重', 1, '权重', 0, 1000)
}
dragon('jumpMech', '岩甲龙重跳', 332, 'px/s', 50, 650)
dragon('hover', '岩甲龙悬停', 82, '帧', 1, 600)
dragon('flip', '逆星龙初速', 130, 'px/s', 0, 400)
dragon('jumpBike', '迅雷龙一段跳', 320, 'px/s', 50, 650)
dragon('jumpBike2', '迅雷龙二段跳', 258, 'px/s', 50, 650)
dragon('burst', '迅雷龙破障', 21, '帧', 1, 150)
dragon('flap', '云羽龙拍翼', 167, 'px/s', 40, 400)
dragon('dive', '烛火龙俯冲推力', 360, 'px/s²', 50, 1200)
dragon('rise', '烛火龙爬升推力', 320, 'px/s²', 50, 1200)
dragon('blinkHeight', '幻月龙瞄准幅度', 60, 'px', 10, 88)
dragon('blinkRate', '幻月龙瞄准角速度', 0.057, '弧度/帧', 0.001, 0.12, 0.001)
for (const [id, name] of Object.entries({
  magnet: '磁铁',
  double: '金币倍增',
  rush: '冲刺',
  shield: '护盾',
  slow: '缓流',
  stream: '星轨',
})) {
  section('掉落与撤离', '道具出现权重')('weightTool_' + id, name, 1, '权重', 0, 1000)
}

// Each individual style can override the tier-wide amount, without changing the card ID.
for (const card of CARDS) {
  if (card.tier === 'N') continue
  if (card.slot === 'scene') {
    section('背景', '解锁里程')('scene_' + card.skin, card.name, -1, '米', -1, 1000000)
  } else {
    section('部件微调', SLOT_NAME[card.slot] + ' · ' + card.tier)(
      'part_' + card.id,
      card.name,
      100,
      '%',
      0,
      300,
    )
  }
}
section('宝物权重', '绿色宝物')('variant_leaf', '风向羽', 1, '权重', 0, 1000)
section('宝物权重', '绿色宝物')('variant_bottle', '云汽水', 1, '权重', 0, 1000)
section('宝物权重', '绿色宝物')('variant_cog', '黄铜齿轮', 1, '权重', 0, 1000)
section('宝物权重', '绿色宝物')('variant_acorn', '浮空橡果', 1, '权重', 0, 1000)
section('宝物权重', '绿色宝物')('variant_kite', '纸鸢', 1, '权重', 0, 1000)
section('宝物权重', '绿色宝物')('variant_sprig', '翡翠幼苗', 1, '权重', 0, 1000)
section('宝物权重', '蓝色宝物')('variant_compass', '逆流罗盘', 1, '权重', 0, 1000)
section('宝物权重', '蓝色宝物')('variant_crystal', '极光晶簇', 1, '权重', 0, 1000)
section('宝物权重', '蓝色宝物')('variant_bell', '引龙铃', 1, '权重', 0, 1000)
section('宝物权重', '蓝色宝物')('variant_anchor', '潮汐锚', 1, '权重', 0, 1000)
section('宝物权重', '蓝色宝物')('variant_pearl', '星海蚌珠', 1, '权重', 0, 1000)
section('宝物权重', '蓝色宝物')('variant_ice', '永冻雪花', 1, '权重', 0, 1000)
section('宝物权重', '紫色宝物')('variant_hourglass', '星砂漏斗', 1, '权重', 0, 1000)
section('宝物权重', '紫色宝物')('variant_egg', '月蚀龙蛋', 1, '权重', 0, 1000)
section('宝物权重', '紫色宝物')('variant_wing', '天使之翼', 1, '权重', 0, 1000)
section('宝物权重', '紫色宝物')('variant_moon', '弦月钩', 1, '权重', 0, 1000)
section('宝物权重', '紫色宝物')('variant_mask', '幻影面具', 1, '权重', 0, 1000)
section('宝物权重', '紫色宝物')('variant_potion', '夜雾灵药', 1, '权重', 0, 1000)
section('宝物权重', '金色宝物')('variant_crown', '太阳王冠', 1, '权重', 0, 1000)
section('宝物权重', '金色宝物')('variant_phoenix', '不死鸟', 1, '权重', 0, 1000)
section('宝物权重', '金色宝物')('variant_planet', '微型星环', 1, '权重', 0, 1000)
section('宝物权重', '金色宝物')('variant_harp', '晨曦竖琴', 1, '权重', 0, 1000)
section('宝物权重', '金色宝物')('variant_chalice', '曜金圣杯', 1, '权重', 0, 1000)
section('宝物权重', '金色宝物')('variant_key', '天门之钥', 1, '权重', 0, 1000)
section('宝物权重', '红色宝物')('variant_heart', '龙心石', 1, '权重', 0, 1000)
section('宝物权重', '红色宝物')('variant_sword', '赤焰圣剑', 1, '权重', 0, 1000)
section('宝物权重', '红色宝物')('variant_eye', '绯月之眼', 1, '权重', 0, 1000)
section('宝物权重', '红色宝物')('variant_ember', '焚星火种', 1, '权重', 0, 1000)
section('宝物权重', '红色宝物')('variant_trident', '熔岩三叉戟', 1, '权重', 0, 1000)
section('宝物权重', '红色宝物')('variant_rose', '红莲蔷薇', 1, '权重', 0, 1000)
const collision = section('速度与障碍', '碰撞与判定')
collision('arcRadius', '电网半径', 13, 'px', 3, 32)
collision('tipRadius', '电网端点半径', 17, 'px', 3, 36)
collision('laserRadius', '激光半径', 16, 'px', 3, 38)
collision('rocketReach', '导弹判定半宽', 20, 'px', 4, 46)
collision('rideRocketReach', '骑乘导弹判定半宽', 26, 'px', 4, 50)
collision('nearMargin', '擦边容差', 10, 'px', 0, 32)
collision('runeWidth', '符文水平容差', 19, 'px', 4, 58)
collision('arcLength', '电网基础半长', 25, 'px', 5, 60)
collision('arcSpread', '电网长度波动', 16, 'px', 1, 40)
collision('rotorLength', '旋转电网基础半长', 29, 'px', 5, 60)
collision('rotorSpread', '旋转长度波动', 9, 'px', 1, 40)
collision('guardRange', '守卫射击距离', 232, 'px', 50, 500)
collision('guardAim', '守卫射击容差', 31, 'px', 5, 90)
collision('guardRideAim', '骑乘射击容差', 42, 'px', 5, 110)
collision('guardRate', '宝物吸附速度', 30, '%', 1, 100)
const dynamics = section('龙骑技能', '飞行物理')
dynamics('mechFall', '岩甲龙落速上限', 380, 'px/s', 40, 550)
dynamics('mechRise', '岩甲龙上升阻力', 458, 'px/s²', 50, 1200)
dynamics('mechDrop', '岩甲龙下坠加速度', 805, 'px/s²', 50, 1600)
dynamics('mechGlide', '岩甲龙悬停落速', 18, 'px/s', 0, 150)
dynamics('mechImpact', '岩甲龙冲击时间', 12, '帧', 1, 120)
dynamics('gravityPull', '逆星龙加速度', 690, 'px/s²', 50, 1400)
dynamics('gravityMax', '逆星龙限速', 272, 'px/s', 50, 450)
dynamics('bikeBrake', '迅雷龙松开跳速', 185, 'px/s', 30, 550)
dynamics('bikeFall', '迅雷龙最大落速', 293, 'px/s', 50, 550)
dynamics('bikeUp', '迅雷龙上升阻力', 465, 'px/s²', 50, 1200)
dynamics('bikeDown', '迅雷龙下坠加速度', 583, 'px/s²', 50, 1200)
dynamics('rayGlide', '云羽龙滑翔落速', 39, 'px/s', 0, 300)
dynamics('rayFall', '云羽龙下坠限速', 199, 'px/s', 30, 550)
dynamics('rayUp', '云羽龙滑翔阻力', 253, 'px/s²', 50, 1200)
dynamics('rayDown', '云羽龙下坠加速度', 342, 'px/s²', 50, 1200)
dynamics('drakeUp', '烛火龙上升限速', 135, 'px/s', 30, 450)
dynamics('drakeDown', '烛火龙俯冲限速', 150, 'px/s', 30, 450)
dynamics('disMount', '落龙弹起速度', 121, 'px/s', 0, 350)

const contact = section('速度与障碍', '导弹与骑乘判定')
contact('rocketAbove', '导弹判定上沿', 16, 'px', 3, 40)
contact('rocketBelow', '导弹判定下沿', 15, 'px', 3, 40)
contact('rocketRider', '骑手侧判定高度', 30, 'px', 3, 60)
contact('tipStart', '端点起始位置', 92, '%', 0, 100)
contact('tilt', '固定电网最大倾角', 0.79, '弧度', 0, 1.57, 0.01)
const combat = section('龙骑技能', '骑乘与破障')
combat('inertia', '骑乘时保留垂直速度', 32, '%', 0, 100)
combat('impactSpeed', '岩甲龙重击所需落速', 66, 'px/s', 0, 550)
combat('impactReach', '岩甲龙重击距离', 52, 'px', 1, 80)
combat('impactBase', '岩甲龙冲击基础半径', 10, 'px', 1, 90)
combat('impactStep', '岩甲龙冲击每帧扩散', 5, 'px', 0, 30)
combat('impactCap', '岩甲龙冲击最大半径', 60, 'px', 1, 100)
combat('ramReach', '迅雷龙撞击距离', 53, 'px', 1, 80)
combat('ramRadius', '迅雷龙撞击半径', 12, 'px', 1, 60)
combat('interceptReach', '烛火龙拦截导弹距离', 66, 'px', 0, 180)
combat('interceptHeight', '烛火龙拦截导弹容差', 17, 'px', 0, 100)
combat('smashX', '冲刺破守卫水平容差', 30, 'px', 1, 100)
combat('smashY', '冲刺破守卫垂直容差', 43, 'px', 1, 100)
pickup('streamWave', '星轨起伏幅度', 36, 'px', 0, 40)
pickup('streamPeriod', '星轨半个周期', 84, '帧', 10, 300)
loot('rowGap', '金币行间距', 16, 'px', 10, 26, 2)
loot('cacheOffset', '宝物偏离航线', 34, 'px', 0, 42)

export const factory: Balance = { revision: 0, values: Object.freeze({}) }
export const baseline: Settings = Object.freeze(defaults)
let current = factory
export const currentBalance = () => current
export const rule = (key: string) => current.values[key] ?? baseline[key]
// Apply once at the source, before credits enter a wallet or a claimable balance.
export const scaledIncome = (units: number) => Math.floor((units * rule('incomePct')) / 100)
export const sparkUnits = (key: string) => Math.round(rule(key) * 10000)
// Only the single-player mini app owns a persistent session. Never call during server requests.
// On an iPhone, a property read on the 685-value object decoded from a reply took 0.23 ms,
// and a flight tick calls rule() about 40 times. Copy it once, at login or on a new
// revision, into the same shape as the built-in defaults, which read fast.
export function setClientBalance(data: Balance = factory) {
  if (data === factory) {
    current = factory
    return
  }
  // A revision fixes every published value. Only incomePct is filled in for older flights.
  if (
    current !== factory &&
    data.revision === current.revision &&
    data.values.incomePct === current.values.incomePct
  )
    return
  const values: Record<string, number> = Object.create(null)
  for (const key in baseline) values[key] = baseline[key]
  for (const [key, value] of Object.entries(data.values))
    if (key in values && typeof value === 'number') values[key] = value
  current = { revision: data.revision, values: Object.freeze(values) }
}

// Bind just a synchronous calculation. No IO or promises inside this scope.
// The service selects an immutable snapshot before calling any game function.
export function withBalance<T>(config: Balance, calculate: () => T): T {
  const previous = current
  try {
    current = config
    return calculate()
  } finally {
    current = previous
  }
}
export function weights<T extends string>(items: readonly T[], prefix: string, draw: number) {
  let total = 0
  for (const id of items) total += rule(prefix + id)
  let target = draw * total
  for (const id of items) if ((target -= rule(prefix + id)) < 0) return id
  return items[items.length - 1]
}
export function distribution(guard: boolean, depth: number, read = rule) {
  const k = guard ? 'guard' : 'normal'
  const red = read(k + 'Red') + (guard ? depth : Math.floor(depth / read('redStep'))) * read(k + 'RedAdd')
  const gold = read(k + 'Gold') + depth * read(k + 'GoldAdd')
  const purple = read(k + 'Purple') + depth * read(k + 'PurpleAdd')
  const blue = read(k + 'Blue') + depth * read(k + 'BlueAdd')
  return { red, gold, purple, blue, green: 1000 - red - gold - purple - blue }
}
export function validateBalance(input: unknown): string | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return '配置格式无效'
  const entries = Object.entries(input)
  for (const [key] of entries) if (!Object.hasOwn(baseline, key)) return '包含未知参数'
  const read = (key: string) => (input as Settings)[key] ?? baseline[key]
  for (const { key, min, max, step, section, label } of fields) {
    if (!Object.hasOwn(input, key)) continue
    const n = (input as Settings)[key]
    if (!Number.isFinite(n) || n < min || n > max || Math.abs(n / step - Math.round(n / step)) > 0.00001)
      return section + ' · ' + label + ' 应在 ' + min + ' 至 ' + max + ' 之间，步长 ' + step
  }
  for (const ids of [
    ['leaf', 'bottle', 'cog', 'acorn', 'kite', 'sprig'],
    ['compass', 'crystal', 'bell', 'anchor', 'pearl', 'ice'],
    ['hourglass', 'egg', 'wing', 'moon', 'mask', 'potion'],
    ['crown', 'phoenix', 'planet', 'harp', 'chalice', 'key'],
    ['heart', 'sword', 'eye', 'ember', 'trident', 'rose'],
  ])
    if (!ids.some((id) => read('variant_' + id) > 0)) return '每个颜色至少保留一种可掉落的宝物'
  const tiers = ['R', 'SR', 'SSR']
  if (tiers.reduce((n, t) => n + Math.round(read('odds' + t) * 100), 0) !== 10000)
    return 'R、SR、SSR 概率之和必须为 100%'
  for (const [id, name] of [
    ['stardust', '星尘包'],
    ['starlight', '星辉包'],
    ['legend', '传说包'],
    ['myth', '至尊包'],
  ] as const)
    if (tiers.reduce((n, t) => n + Math.round(read('odds_' + id + '_' + t) * 100), 0) !== 10000)
      return name + '的 R、SR、SSR 概率之和必须为 100%'
  if (tiers.some((t) => read('sell' + t) > read('buy' + t))) return '回收价格不能超过售价'
  if (read('chestMax') < read('chestBase')) return '宝箱上限不能低于保底'
  if (read('perTrack') > read('hold')) return '单航线限持不能超过总限持'
  if (read('impactCap') < read('impactBase')) return '岩甲龙冲击最大半径不能小于基础半径'
  if (read('aim1') < read('aim2')) return '完美容差不能超过精准容差'
  if (read('basicGap') - read('gapLevel') * 3 - read('densityGap') < 80)
    return '高难度航线最小间距不得低于 80 px'
  for (const prefix of ['weight_', 'weightTool_'])
    if (!fields.some((f) => f.key.startsWith(prefix) && read(f.key) > 0))
      return '龙骑和途中道具各至少保留一个非零权重'
  for (let i = 2; i <= 10; i++)
    if (read('cost' + i) < read('cost' + (i - 1))) return '累计建造费不能随等级下降'
  for (let i = 0; i <= read('depthMax'); i++)
    for (const guard of [true, false]) {
      const rates = distribution(guard, i, read)
      if (rates.blue < 0 || rates.green < 0)
        return (guard ? '守卫' : '普通') + '泡泡在深度 ' + i + ' 的概率超出范围'
    }
}
