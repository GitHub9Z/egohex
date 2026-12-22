export type Gathering = {
  kind: '饭局' | '创业' | '交流'
  title: string
  why: string
  topic: string
  members: { id: string; name: string; industry: string; role: string }[]
}
export type GatheringResult = {
  total: number
  source: 'ai' | 'rules'
  groups: Gathering[]
}
