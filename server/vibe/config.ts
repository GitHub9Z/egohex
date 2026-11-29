export function vibePublicEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VIBE_ENABLED === 'true'
}

export function vibeServerReady(): boolean {
  return Boolean(
    process.env.GITHUB_VIBE_DISPATCH_TOKEN?.trim() &&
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