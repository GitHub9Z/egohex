/** 服务端开关；勿依赖 NEXT_PUBLIC_*（Next 构建期内联，改 .env 不生效） */
export function vibePublicEnabled(): boolean {
  const runtime = process.env.VIBE_ENABLED?.trim()
  if (runtime === 'true' || runtime === '1') return true
  if (runtime === 'false' || runtime === '0') return false
  return process.env.NEXT_PUBLIC_VIBE_ENABLED === 'true'
}

export function vibeServerReady(): boolean {
  return Boolean(
    process.env.VIBE_DISPATCH_TOKEN?.trim() &&
      process.env.GITHUB_REPOSITORY?.trim() &&
      process.env.VIBE_GATE_SECRET?.trim(),
  )
}

export function parseGithubRepository(): { owner: string; repo: string } | null {
  const raw = process.env.GITHUB_REPOSITORY?.trim()
  if (!raw || !raw.includes('/')) return null
  const [owner, repo] = raw.split('/', 2)
  if (!owner || !repo) return null
  return { owner, repo }
}