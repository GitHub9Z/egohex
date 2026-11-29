import { parseGithubRepository } from './config'

const API_VERSION = '2022-11-28'

function githubHeaders(): HeadersInit {
  const token = process.env.VIBE_DISPATCH_TOKEN?.trim()
  if (!token) throw new Error('VIBE_DISPATCH_TOKEN missing')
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
  // Leave headroom for the Chinese commit convention appendix below
  if (trimmed.length > 11_500) {
    return { ok: false, status: 400, error: 'Prompt is too long' }
  }

  const promptWithCommitPolicy = `${trimmed}

---
提交约定（始终遵守）：lint/build 通过后，git commit 必须使用中文撰写，写清「改动范围」与「影响面」，再 push 到 main。`
  if (promptWithCommitPolicy.length > 12_000) {
    return { ok: false, status: 400, error: 'Prompt is too long' }
  }

  // workflow_dispatch 与 fine-grained PAT（Actions: Read and write）兼容更好
  const res = await fetch(
    `https://api.github.com/repos/${repo.owner}/${repo.repo}/actions/workflows/vibe-code.yml/dispatches`,
    {
      method: 'POST',
      headers: githubHeaders(),
      body: JSON.stringify({
        ref: 'main',
        inputs: { prompt: promptWithCommitPolicy },
      }),
    },
  )

  if (res.status === 204) return { ok: true }

  let detail = res.statusText
  try {
    const body = (await res.json()) as { message?: string; documentation_url?: string }
    if (body.message) detail = body.message
    if (detail.includes('Resource not accessible by personal access token')) {
      detail +=
        ' — 请将 PAT 设为：仅 egohex 仓库；Actions 与 Contents 均为 Read and write（或 classic PAT 勾选 repo）。'
    }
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