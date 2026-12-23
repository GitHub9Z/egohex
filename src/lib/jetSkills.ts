import { rule, baseline } from '@/lib/miniBalance'
import type { Run } from './jetRun'
import type { Chassis } from './jetMounts'

export const CHARGE = baseline.charge
export const ACTION_INTERVAL = 5
export const SKILLS = {
  bike: {
    name: '雷霆突进',
    hint: '极速破障',
    color: '#ffe470',
    get duration() {
      return rule('skill_bike')
    },
  },
  ray: {
    name: '风卷万物',
    hint: '远距吸取宝物和道具',
    color: '#75ffcd',
    get duration() {
      return rule('skill_ray')
    },
  },
  drake: {
    name: '焚天龙息',
    hint: '烧毁前方障碍和守卫',
    color: '#ff8646',
    get duration() {
      return rule('skill_drake')
    },
  },
  mech: {
    name: '山岳壁垒',
    hint: '铁壁无敌，附赠护盾',
    color: '#ffbd80',
    get duration() {
      return rule('skill_mech')
    },
  },
  gravity: {
    name: '引力奇点',
    hint: '减速并牵引收集物',
    color: '#c59aff',
    get duration() {
      return rule('skill_gravity')
    },
  },
  blink: {
    name: '幻月穿梭',
    get hint() {
      return '穿透障碍，金币 ×' + rule('blinkBonus')
    },
    color: '#64eaff',
    get duration() {
      return rule('skill_blink')
    },
  },
} as const satisfies Record<Chassis, { name: string; hint: string; color: string; duration: number }>

export function activeSkill(s: Run): Chassis | null {
  return s.mounted && s.tick < s.skillUntil ? s.model : null
}
export type Command =
  | ['skill']
  | ['tool', string]
  | ['card' | 'item', number, number | string]
  | ['power', string]
  | ['shield']
  | ['slot']
export type Action = [number, ...Command]

// Inputs refer to an exact slot AND its previous contents, never to a client-supplied reward.
export function applyAction(s: Run, action: Action) {
  if (!Array.isArray(action) || s.ended || action[0] !== s.tick || s.tick - s.acted < ACTION_INTERVAL)
    return false
  const [, type, index, expected] = action
  switch (type) {
    case 'tool': {
      if (action.length !== 3 || typeof index !== 'string' || !s.tools?.includes(index)) return false
      if (index === 'shield') {
        if (s.shield) return false
        s.shield = true
      } else {
        if (
          index !== 'rush' &&
          index !== 'magnet' &&
          index !== 'double' &&
          index !== 'slow' &&
          index !== 'stream'
        )
          return false
        if (s.power && s.tick < s.powerUntil) return false
        s.power = index
        s.powerUntil = s.tick + 1 + Math.round(60 * rule('manual_' + index)) + (s.perks?.duration ?? 0)
        s.paidPowerUntil = s.powerUntil
        s.powered = s.tick
        if (index === 'stream') s.streamY = Math.min(170, Math.max(66, Math.round(s.y)))
      }
      s.tools.splice(s.tools.indexOf(index), 1)
      break
    }
    case 'skill':
      if (action.length !== 2 || !s.mounted || activeSkill(s) || s.energy !== rule('charge')) return false
      s.energy = 0
      s.cast = s.tick
      s.skillUntil = s.tick + rule('skill_' + s.model) + 1 + (s.perks?.skill ?? 0)
      if (s.model === 'mech') s.shield = true
      break
    case 'card':
    case 'item': {
      const list = type === 'card' ? s.hand : s.hunt?.bag
      if (
        action.length !== 4 ||
        typeof index !== 'number' ||
        !Number.isInteger(index) ||
        index < 0 ||
        !list ||
        index >= list.length ||
        list[index] !== expected
      )
        return false
      list.splice(index, 1)
      if (type === 'item' && s.hunt) s.hunt.latest = null
      break
    }
    case 'power':
      if (action.length !== 3 || !s.power || index !== s.power) return false
      s.power = null
      s.powerUntil = 0
      s.paidPowerUntil = 0
      break
    case 'shield':
      if (action.length !== 2 || !s.shield) return false
      s.shield = false
      break
    case 'slot':
      if (action.length !== 2 || s.slotAt <= 0) return false
      s.slotAt = -1
      break
    default:
      return false
  }
  s.acted = s.tick
  if (type !== 'skill' && type !== 'tool') s.discarded = s.tick
  return true
}
