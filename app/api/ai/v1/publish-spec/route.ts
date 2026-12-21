import { readFile } from 'node:fs/promises'
import path from 'node:path'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const headers = {
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'X-Content-Type-Options': 'nosniff',
}

async function loadSpec() {
  // server/data is a persistent host mount. Only an absent override selects the bundled file.
  const server = path.join(process.cwd(), 'server')
  const raw = await readFile(path.join(server, 'data', 'publish-spec.json'), 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error
    return readFile(path.join(server, 'agent', 'publish-spec.json'), 'utf8')
  })
  const spec = JSON.parse(raw)
  if (
    typeof spec?.version !== 'string' ||
    !spec.version.trim() ||
    spec.origin !== 'https://www.egohex.com' ||
    !spec.auth ||
    !spec.publish?.required?.body ||
    !Array.isArray(spec.publish.required.format) ||
    !spec.publish.required.format.length ||
    !Array.isArray(spec.publish.required.source) ||
    !spec.publish.required.source.length ||
    !spec.uploads?.verify ||
    !spec.uploads?.prepare ||
    !spec.uploads?.multipart ||
    !spec.uploads?.direct?.transfer?.method ||
    /\behk_[A-Za-z0-9_-]{20,}/.test(JSON.stringify(spec))
  )
    throw new Error('Invalid public publishing spec')
  for (const endpoint of [
    spec.publish,
    spec.uploads.multipart,
    spec.uploads.direct.ticket,
    spec.uploads.direct.complete,
  ]) {
    if (!endpoint?.method || !/^\/api\/[a-z0-9/_-]+$/i.test(endpoint.path)) {
      throw new Error('Invalid publishing endpoint')
    }
  }
  return spec
}

export async function GET() {
  try {
    return Response.json(await loadSpec(), { headers })
  } catch {
    // Never return file paths, malformed instructions or credentials in a public response.
    return Response.json({ error: '发布规范暂不可用，请稍后重试' }, { status: 503, headers })
  }
}

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...headers,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Cache-Control',
    },
  })
}
