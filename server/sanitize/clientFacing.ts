import type { UserCardDoc } from '@server/profile/cardRepository'
import type { DmPeerSummary, DmThread } from '@server/messages/repository'
import type { Person } from '@/types/person'

export function toClientPerson(person: Person): Person {
  return person
}

export function toClientPeople(people: Person[]): Person[] {
  return people.map(toClientPerson)
}

export type ClientUserCard = UserCardDoc

export function toClientUserCard(card: UserCardDoc): ClientUserCard {
  return card
}

export function toClientDmPeer(peer: DmPeerSummary): DmPeerSummary {
  return peer
}

export function toClientDmThread(thread: DmThread): DmThread {
  return thread
}
