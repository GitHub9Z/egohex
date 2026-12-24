import { rule } from '@/lib/miniBalance'
import type { Run } from '@/lib/jetRun'
import type { Icon } from './icons'

// Shown once per device, the first time each kind of pickup or event happens.
export type TipKind =
  | 'magnet'
  | 'double'
  | 'rush'
  | 'shield'
  | 'slow'
  | 'stream'
  | 'slot'
  | 'card'
  | 'mount'
  | 'reroll'
  | 'relic'
  | 'hurt'
  | 'unhorse'
export const TIPS: Record<TipKind, { icon: Icon; title: string; readonly text: string }> = {
  magnet: {
    icon: 'magnet',
    title: '强力磁场',
    get text() {
      return '附近的金币和宝物会自动飞向你，持续 ' + rule('drop_magnet') + ' 秒'
    },
  },
  double: {
    icon: 'double',
    title: '双倍金币',
    get text() {
      return '每枚金币算作 ' + rule('double') + ' 枚，持续 ' + rule('drop_double') + ' 秒'
    },
  },
  rush: {
    icon: 'rush',
    title: '破障冲刺',
    get text() {
      return '加速前冲并撞碎障碍，期间不会受伤，持续 ' + rule('drop_rush') + ' 秒'
    },
  },
  shield: { icon: 'shield', title: '护盾', text: '抵挡一次伤害。受击时先消耗护盾，再扣生命' },
  slow: {
    icon: 'slow',
    title: '时空缓流',
    get text() {
      return '世界变慢，更容易躲开障碍，持续 ' + rule('drop_slow') + ' 秒'
    },
  },
  stream: {
    icon: 'stream',
    title: '星屑航道',
    get text() {
      return '沿着出现的星轨飞行，持续获得金币，持续 ' + rule('drop_stream') + ' 秒'
    },
  },
  slot: { icon: 'vault', title: '火花宝箱', text: '本局结束时额外获得火花，飞得越远越多' },
  card: { icon: 'card', title: '肉鸽卡牌', text: '三选一，选中的效果持续到本局结束' },
  mount: {
    icon: 'dragon',
    title: '坐骑',
    get text() {
      return '骑乘时受击只会失去坐骑。能量满后点屏幕左侧释放无敌冲刺 ' + rule('dash') + ' 米'
    },
  },
  reroll: { icon: 'dragon', title: '更换坐骑', text: '骑乘时捡到坐骑道具，会随机换成另一只坐骑' },
  relic: {
    icon: 'bubble',
    title: '宝物',
    text: '宝物放进背包，从撤离点离开才能带回。背包越大，能带回的越多',
  },
  hurt: { icon: 'heart', title: '受到伤害', text: '生命归零才会坠毁。受击后会短暂无敌' },
  unhorse: { icon: 'dragon', title: '失去坐骑', text: '坐骑替你挡下了这次伤害，你的生命没有减少' },
}
// The kinds this tick introduced, most specific first.
export function tipsAt(s: Run): TipKind[] {
  const kinds: TipKind[] = []
  if (!s.rogue) return kinds
  if (s.bailed === s.tick) kinds.push('unhorse')
  else if (s.hurt === s.tick && s.damage > 0 && s.hp < s.maxHp) kinds.push('hurt')
  if (s.gotAt === s.tick && s.got && s.got in TIPS) kinds.push(s.got as TipKind)
  if (s.hunt?.found === s.tick) kinds.push('relic')
  return kinds
}
