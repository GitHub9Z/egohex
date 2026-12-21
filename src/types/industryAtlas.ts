import type { Person } from './person'

export type AtlasPeer = Pick<Person, 'id' | 'name' | 'image' | 'bio'> & { industryId: string }

export type AtlasData = {
  userId: string
  unlocked: string[]
  lifetime?: number
  total: number
  people: AtlasPeer[]
}
