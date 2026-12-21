// Mounts share the same hitbox and magnet. Cosmetics never change the replay.
export const RIDES = [
  {
    id: 'pulse',
    model: 'bike',
    name: '霹雳重机',
    price: 0,
    goal: 0,
    paint: ['#2566cb', '#38e2ff', '#effffd', '#ff713f'],
  },
  {
    id: 'surf',
    model: 'ray',
    name: '云海鳐',
    price: 0,
    goal: 0,
    paint: ['#2656ba', '#57baff', '#cdfdff', '#34ffde'],
  },
  {
    id: 'ash',
    model: 'drake',
    name: '熔岩龙',
    price: 0,
    goal: 0,
    paint: ['#8f2951', '#f05029', '#ffad2e', '#fff584'],
  },
  {
    id: 'race',
    model: 'bike',
    name: '赤焰拉力',
    price: 12,
    goal: 150,
    paint: ['#9b193c', '#ff3830', '#fff2b0', '#ffb500'],
  },
  {
    id: 'petal',
    model: 'ray',
    name: '樱花云鳐',
    price: 12,
    goal: 450,
    paint: ['#ad3783', '#ff83ae', '#ffefd9', '#fff083'],
  },
  {
    id: 'jade',
    model: 'drake',
    name: '青玉游龙',
    price: 12,
    goal: 900,
    paint: ['#056466', '#0addab', '#a7fff7', '#ffd763'],
  },
  {
    id: 'sun',
    model: 'bike',
    name: '黑金疾影',
    price: 24,
    goal: 5000,
    paint: ['#211e43', '#575482', '#ffdb65', '#ff9d00'],
  },
  {
    id: 'nebula',
    model: 'ray',
    name: '星云幻鳐',
    price: 24,
    goal: 6800,
    paint: ['#4b259c', '#9556ed', '#ffa3f3', '#55f7ff'],
  },
  {
    id: 'frost',
    model: 'drake',
    name: '霜蓝极光',
    price: 24,
    goal: 9000,
    paint: ['#3e56bf', '#4ab2fe', '#eeffff', '#b8fcff'],
  },
  {
    id: 'atlas',
    model: 'mech',
    name: '钢铁壁垒',
    price: 0,
    goal: 0,
    paint: ['#37538e', '#81b2de', '#e8ffff', '#34ffe0'],
  },
  {
    id: 'oni',
    model: 'mech',
    name: '赤鬼将军',
    price: 12,
    goal: 3500,
    paint: ['#711f45', '#fc3942', '#ffdb78', '#ff852a'],
  },
  {
    id: 'seraph',
    model: 'mech',
    name: '白金炽天使',
    price: 24,
    goal: 15500,
    paint: ['#4b5096', '#aab8ff', '#fff8d5', '#ffd140'],
  },
  {
    id: 'gale',
    model: 'gravity',
    name: '逆轨猎隼',
    price: 0,
    goal: 0,
    paint: ['#532ca2', '#935cff', '#ebefff', '#64fff9'],
  },
  {
    id: 'shark',
    model: 'gravity',
    name: '深蓝魔鲨',
    price: 12,
    goal: 1600,
    paint: ['#203389', '#257ef8', '#bbeeff', '#ff4b68'],
  },
  {
    id: 'nova',
    model: 'gravity',
    name: '日蚀之刃',
    price: 24,
    goal: 12000,
    paint: ['#48214f', '#f7522e', '#ffed95', '#ffbc27'],
  },
  {
    id: 'wisp',
    model: 'blink',
    name: '量子灵狐',
    price: 0,
    goal: 0,
    paint: ['#294597', '#4bc5ff', '#f0f9ff', '#3fffd7'],
  },
  {
    id: 'sakura',
    model: 'blink',
    name: '春日花嫁',
    price: 12,
    goal: 2400,
    paint: ['#912171', '#ff82a6', '#fff6f4', '#ffda76'],
  },
  {
    id: 'oracle',
    model: 'blink',
    name: '九尾天狐',
    price: 24,
    goal: 20000,
    paint: ['#482578', '#9550e8', '#ffeab7', '#ffae25'],
  },
] as const
export type Ride = (typeof RIDES)[number]
export type RideId = Ride['id']
// Collection milestones are cumulative, never debited. Price is in sparks.
export const MILESTONES = RIDES.filter((r) => r.goal > 0).sort((a, b) => a.goal - b.goal)
export function earnedSkins(total: number, owned: readonly RideId[]) {
  return [...new Set([...owned, ...MILESTONES.filter((r) => r.goal <= total).map((r) => r.id)])]
}
export const RIDE_CHANCE = 8
export const rideById = (id: unknown) => RIDES.find((r) => r.id === id)
export function rollRides(count: number, owned: RideId[], random: (max: number) => number) {
  const pool = RIDES.filter((r) => r.price && !owned.includes(r.id))
  const bonus: RideId[] = []
  for (let i = 0; i < count && pool.length; i++)
    if (random(100) < RIDE_CHANCE) bonus.push(pool.splice(random(pool.length), 1)[0].id)
  return bonus
}

export type Chassis = Ride['model']
export const FAMILIES: Record<Chassis, string> = {
  mech: '机甲',
  bike: '重机',
  ray: '云鳐',
  drake: '飞龙',
  gravity: '反重力',
  blink: '灵狐',
}
export const handling = {
  mech: { action: '点按重跳', hold: '长按悬停', hint: '点按重跳，长按悬停。落地震碎近处电网。' },
  gravity: { action: '反转重力', hold: '再点翻转', hint: '点按反转重力，在地面和天顶之间穿梭。' },
  blink: { action: '点按瞬移', hold: '瞄准光环', hint: '点按瞬移到光环高度，穿越时短暂无敌。' },
  bike: { action: '点按跳跃', hold: '空中再点二段跳', hint: '长按跳得更高，空中再点可二段跳。' },
  ray: { action: '点按拍翼', hold: '按住滑翔', hint: '点按拍翼升高，按住滑翔，松开快落。' },
  drake: { action: '按住俯冲', hold: '松开爬升', hint: '松开爬升，按住俯冲喷火，可击落导弹。' },
} as const
