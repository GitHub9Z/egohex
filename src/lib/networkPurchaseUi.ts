import type { Person } from '@/types/person'

/** 详情里展示的关系链：人脉列表/图谱的路径优先于较短的解锁报价路径 */
export function resolveRelationPathNames(
  person: Person,
  purchaseNames?: string[] | null,
): string[] | undefined {
  const fromNetwork = person.pathNames
  const fromPurchase = purchaseNames?.length ? purchaseNames : undefined
  if (
    fromNetwork &&
    fromNetwork.length > 1 &&
    person.degree != null &&
    fromNetwork.length - 1 >= person.degree &&
    (!fromPurchase || fromPurchase.length < fromNetwork.length)
  ) {
    return fromNetwork
  }
  return fromPurchase ?? fromNetwork
}

export function hasRevealedNetworkPath(person: Person): boolean {
  return Boolean(
    person.degree != null &&
      person.degree >= 2 &&
      person.pathNames &&
      person.pathNames.length - 1 >= person.degree,
  )
}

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