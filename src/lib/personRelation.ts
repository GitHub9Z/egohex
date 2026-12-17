import type { Person } from '@/types/person'

export function hasRevealedNetworkPath(person: Person): boolean {
  return Boolean(
    person.degree != null &&
      person.degree >= 2 &&
      person.pathNames &&
      person.pathNames.length - 1 >= person.degree,
  )
}

/** 服务端标记或人脉接口返回的真实一度（可私信） */
export function canDmPerson(person: Person): boolean {
  if (person.canDm === true) return true
  if (person.canDm === false) return false
  return person.degree === 1
}
