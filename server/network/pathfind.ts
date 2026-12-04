import { buildAdjacency, edgeCreatedAt, type AdjEdge } from './connectionGraph'
import type { ConnectionRecord } from './repository'

export type PurchasePath = {
  userIds: string[]
  /** 路径上每条边的 createdAt（与 userIds 相邻对对应） */
  edgeCreatedAts: string[]
}

function pathAgeScore(edgeCreatedAts: string[], now = Date.now()): number {
  if (!edgeCreatedAts.length) return 0
  return edgeCreatedAts.reduce((sum, iso) => sum + Math.max(0, now - Date.parse(iso)), 0)
}

function collectShortestPaths(
  buyerId: string,
  targetId: string,
  adj: Map<string, AdjEdge[]>,
  records: ConnectionRecord[],
): PurchasePath[] {
  if (buyerId === targetId) return []

  const dist = new Map<string, number>()
  dist.set(buyerId, 0)
  const queue: string[] = [buyerId]
  let targetDist = -1

  while (queue.length) {
    const u = queue.shift()!
    const d = dist.get(u)!
    if (targetDist >= 0 && d > targetDist) break
    for (const { peer } of adj.get(u) ?? []) {
      if (dist.has(peer)) continue
      dist.set(peer, d + 1)
      queue.push(peer)
      if (peer === targetId) targetDist = d + 1
    }
  }

  if (targetDist < 0) return []

  const results: PurchasePath[] = []

  const dfs = (current: string, path: string[]) => {
    if (current === targetId) {
      if (path.length - 1 !== targetDist) return
      const edgeCreatedAts: string[] = []
      for (let i = 0; i < path.length - 1; i++) {
        const t = edgeCreatedAt(path[i]!, path[i + 1]!, records)
        edgeCreatedAts.push(t ?? new Date(0).toISOString())
      }
      results.push({ userIds: [...path], edgeCreatedAts })
      return
    }
    if (path.length - 1 >= targetDist) return
    for (const { peer } of adj.get(current) ?? []) {
      if (path.includes(peer)) continue
      path.push(peer)
      dfs(peer, path)
      path.pop()
    }
  }

  dfs(buyerId, [buyerId])
  return results
}

/** 人数最少；人数相同则选链路关系建立更早（边龄之和更大）的 */
export function findBestPurchasePath(
  buyerId: string,
  targetId: string,
  records: ConnectionRecord[],
): PurchasePath | null {
  const adj = buildAdjacency(records)
  const paths = collectShortestPaths(buyerId, targetId, adj, records)
  if (!paths.length) return null

  paths.sort((a, b) => {
    const hopA = a.userIds.length
    const hopB = b.userIds.length
    if (hopA !== hopB) return hopA - hopB
    const ageA = pathAgeScore(a.edgeCreatedAts)
    const ageB = pathAgeScore(b.edgeCreatedAts)
    if (ageA !== ageB) return ageB - ageA
    return a.userIds.join(',').localeCompare(b.userIds.join(','))
  })

  return paths[0] ?? null
}