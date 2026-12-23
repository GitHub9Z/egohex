import { rule } from '@/lib/miniBalance'
import type { Tier } from './jetSets'

export type PackId = 'standard' | 'stardust' | 'starlight' | 'legend' | 'myth'

export type PackMeta = {
  id: PackId
  name: string
  short: string
  free: boolean
  bg: string
  band: string
  ink: string
  accent: string
  glow: string
}

// The free distance pack keeps the original wrapper and odds. Paid packs trade
// sparks for a higher rare chance and each has its own wrapper palette.
export const PACKS: readonly PackMeta[] = [
  {
    id: 'standard',
    name: '飞行纪念包',
    short: '纪念',
    free: true,
    bg: '#ffdc08',
    band: '#efa923',
    ink: '#171522',
    accent: '#fffef2',
    glow: '#ffea54',
  },
  {
    id: 'stardust',
    name: '星尘包',
    short: '星尘',
    free: false,
    bg: '#35d6ff',
    band: '#1476c8',
    ink: '#061d3c',
    accent: '#effdff',
    glow: '#9af5ff',
  },
  {
    id: 'starlight',
    name: '星辉包',
    short: '星辉',
    free: false,
    bg: '#b45cff',
    band: '#6927b8',
    ink: '#1b0b36',
    accent: '#fff0ff',
    glow: '#e7b6ff',
  },
  {
    id: 'legend',
    name: '传说包',
    short: '传说',
    free: false,
    bg: '#ff8a2a',
    band: '#b52d1b',
    ink: '#290806',
    accent: '#fff3c8',
    glow: '#ffd16b',
  },
  {
    id: 'myth',
    name: '至尊包',
    short: '至尊',
    free: false,
    bg: '#202a63',
    band: '#090c24',
    ink: '#ffe08a',
    accent: '#fff9d6',
    glow: '#6678ff',
  },
]

export const PACK_IDS = PACKS.map((pack) => pack.id)
export const PAID_PACK_IDS = PACK_IDS.filter((id) => id !== 'standard') as Exclude<PackId, 'standard'>[]
export const DEFAULT_PACK: PackId = 'standard'
export const packById = (id: PackId) => PACKS.find((pack) => pack.id === id) ?? PACKS[0]
export const isPackId = (value: unknown): value is PackId =>
  typeof value === 'string' && PACKS.some((pack) => pack.id === value)

export const packPrice = (id: PackId) => (id === 'standard' ? 0 : rule('pack_' + id))

export function packOdds(id: PackId): Record<Tier, number> {
  const key = (tier: Tier) => (id === 'standard' ? 'odds' + tier : 'odds_' + id + '_' + tier)
  return { R: rule(key('R')), SR: rule(key('SR')), SSR: rule(key('SSR')) }
}

export const packPity = () => ({
  sr: Math.max(1, Math.round(rule('pitySR'))),
  ssr: Math.max(1, Math.round(rule('pitySSR'))),
})
