import type { Person } from '../types/person'

/** Only the widest search includes discoverable people outside the graph. */
export function inSearchScope(person: Pick<Person, 'degree'>, maxDegree: 1 | 2 | 3): boolean {
  return maxDegree === 3 || (person.degree != null && person.degree <= maxDegree)
}
