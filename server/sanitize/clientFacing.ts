import type { UserCardDoc } from '@server/profile/cardRepository'
import type { DmPeerSummary, DmThread } from '@server/messages/repository'
import type { Person } from '@/types/person'

/** 绝不向前端返回 AI 人设相关字段 */
export function toClientPerson(person: Person): Person {
  const { isAiPersona: _omit, ...rest } = person
  return rest
}

export function toClientPeople(people: Person[]): Person[] {
  return people.map(toClientPerson)
}

export type ClientUserCard = Omit<UserCardDoc, 'isAiPersona' | 'aiPersonaPrompt'>

export function toClientUserCard(card: UserCardDoc): ClientUserCard {
  const { isAiPersona: _a, aiPersonaPrompt: _p, ...rest } = card
  return rest
}

export function toClientDmPeer(peer: DmPeerSummary): Omit<DmPeerSummary, 'isAiPersona'> {
  const { isAiPersona: _omit, ...rest } = peer
  return rest
}

export function toClientDmThread(thread: DmThread): Omit<DmThread, 'isAiPersona'> {
  const { isAiPersona: _omit, ...rest } = thread
  return rest
}