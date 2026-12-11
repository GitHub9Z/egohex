export function cosine(a: number[], b: number[]): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i]! * b[i]!
    na += a[i]! * a[i]!
    nb += b[i]! * b[i]!
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

function charOverlap(a: string, b: string): number {
  const sa = new Set([...a])
  const sb = new Set([...b])
  if (!sa.size || !sb.size) return 0
  let hit = 0
  for (const c of sa) if (sb.has(c)) hit++
  return hit / Math.max(sa.size, sb.size)
}

/** 0-100；有向量时按余弦相似度，没有时退回字面重合度 */
export function scoreGuess(target: string, guess: string, vectors?: [number[], number[]]): number {
  const a = target.replace(/\s/g, '')
  const b = guess.replace(/\s/g, '')
  if (!a || !b) return 0
  if (a === b) return 100
  if ((b.length >= 2 && a.includes(b)) || (a.length >= 2 && b.includes(a))) return 96
  if (vectors) {
    const raw = cosine(vectors[0], vectors[1])
    return Math.max(1, Math.min(99, Math.round(((raw - 0.2) / 0.8) * 100)))
  }
  return Math.max(1, Math.min(95, Math.round(charOverlap(a, b) * 100)))
}

export function guessHint(score: number): string {
  if (score >= 95) return '就是它了'
  if (score >= 85) return '非常接近，再收窄一点'
  if (score >= 65) return '方向对了'
  if (score >= 45) return '沾边了，但还差一层'
  if (score >= 25) return '有点偏'
  return '差得比较远'
}
