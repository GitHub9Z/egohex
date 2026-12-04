import type { Person } from '@/types/person'

/** 是否应在详情弹窗展示「解锁人脉 / 登录后解锁」 */
/** 服务端标记或人脉接口返回的真实一度（可私信） */
export function canDmPerson(person: Person): boolean {
  if (person.canDm === true) return true
  if (person.canDm === false) return false
  return person.degree === 1
}

export function canOfferNetworkPurchase(person: Person, buyerId?: string): boolean {
  if (buyerId && person.id === buyerId) return false
  const source = person.source ?? 'local'
  if (source !== 'local') return false
  if (person.visibility === 'public') return true
  const degree = person.degree
  if (degree == null) return false
  return degree >= 2
}