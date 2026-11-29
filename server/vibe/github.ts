import { parseGithubRepository } from './config'

const API_VERSION = '2022-11-28'

function githubHeaders(): HeadersInit {
  const token = process.env.GITHUB_VIBE_DISPATCH_TOKEN?.trim()
  if (!token) throw new Error('GITHUB_VIBE_DISPATCH_TOKEN missing')
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': API_VERSION,
    'User-Agent': 'egohex-vibe',
  }
}

export async function dispatchVibePrompt(prompt: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const repo = parseGithubRepository()
  if (!repo) {
    return { ok: false, status: 503, error: 'GITHUB_REPOSITORY is not set' }
  }

  const trimmed = prompt.trim()
  if (trimmed.length < 4) {
    return { ok: false, status: 400, error: 'Prompt is too short' }
  }
  if (trimmed.length > 12_000) {
    return { ok: false, status: 400, error: 'Prompt is too long' }
  }

  const prompt_b64 = Buffer.from(trimmed, 'utf8').toString('base64')
  const res = await fetch(`https://api.github.com/repos/${repo.owner}/${repo.repo}/dispatches`, {
    method: 'POST',
    headers: githubHeaders(),
    body: JSON.stringify({
      event_type: 'vibe-code',
      client_payload: { prompt_b64 },
    }),
  })

  if (res.status === 204) return { ok: true }

  let detail = res.statusText
  try {
    const body = (await res.json()) as { message?: string }
    if (body.message) detail = body.message
  } catch {
    /* ignore */
  }

  return { ok: false, status: res.status === 404 ? 502 : res.status, error: detail }
}

export type VibeRunSummary = {
  id: number
  status: string
  conclusion: string | null
  htmlUrl: string
  createdAt: string
  updatedAt: string
}

export async function listRecentVibeRuns(limit = 8): Promise<VibeRunSummary[]> {
  const repo = parseGithubRepository()
  if (!repo) return []

  const res = await fetch(
    `https://api.github.com/repos/${repo.owner}/${repo.repo}/actions/workflows/vibe-code.yml/runs?per_page=${limit}`,
    { headers: githubHeaders(), next: { revalidate: 0 } },
  )
  if (!res.ok) return []

  const data = (await res.json()) as {
    workflow_runs?: Array<{
      id: number
      status: string
      conclusion: string | null
      html_url: string
      created_at: string
      updated_at: string
    }>
  }

  return (data.workflow_runs ?? []).map((run) => ({
    id: run.id,
    status: run.status,
    conclusion: run.conclusion,
    htmlUrl: run.html_url,
    createdAt: run.created_at,
    updatedAt: run.updated_at,
  }))
}