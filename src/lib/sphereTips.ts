import type { SphereProjected } from '@/lib/sphereProjection'
import type { Person } from '@/types/person'

function truncateText(text: string, maxLen: number): string {
  const one = text.replace(/\s+/g, ' ').trim()
  if (one.length <= maxLen) return one
  return `${one.slice(0, maxLen - 1)}…`
}

export type SphereTipView = {
  role: string
  bio: string
}

export function buildSphereTipView(
  person: Person,
  labels?: {
    bioMaxLen?: number
    roleMaxLen?: number
  },
): SphereTipView {
  const bioMax = labels?.bioMaxLen ?? 88
  const roleMax = labels?.roleMaxLen ?? 36

  const role = person.role?.trim() ?? ''
  const bioRaw = person.bio?.trim() ?? ''
  let bio = bioRaw ? truncateText(bioRaw, bioMax) : ''
  if (bio && role && bio.startsWith(role)) {
    bio = truncateText(bioRaw.slice(role.length).replace(/^[\s，,、·-]+/, ''), bioMax)
  }
  if (bio && role && bio === role) bio = ''

  return {
    role: role ? truncateText(role, roleMax) : '',
    bio,
  }
}

/** 取球面朝观众最前的若干人（去重），不足时用池子补足 */
export function pickSphereTipPeople(
  projected: SphereProjected[],
  items: { slot: number; person: Person }[],
  resolve: (p: Person) => Person,
  pool: Person[],
  count = 4,
): Person[] {
  const bySlot = new Map(items.map((it) => [it.slot, it.person]))
  const seen = new Set<string>()
  const out: Person[] = []

  const front = [...projected]
    .filter((p) => p.opacity > 0.32 && p.interactive)
    .sort((a, b) => b.z - a.z)

  for (const pt of front) {
    const base = bySlot.get(pt.slot)
    if (!base) continue
    const person = resolve(base)
    if (seen.has(person.id)) continue
    seen.add(person.id)
    out.push(person)
    if (out.length >= count) return out
  }

  for (const p of pool) {
    const person = resolve(p)
    if (seen.has(person.id)) continue
    seen.add(person.id)
    out.push(person)
    if (out.length >= count) break
  }

  return out
}