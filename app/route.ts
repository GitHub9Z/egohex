import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Use the same standalone document as Nginx, without the app layout or its providers.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  if (params.get('hub') === 'messages') {
    const peer = params.get('peer')
    const location = peer ? '/messages?peer=' + encodeURIComponent(peer) : '/messages'
    return new Response(null, { status: 302, headers: { Location: location } })
  }
  const html = await readFile(join(process.cwd(), 'public', 'landing.html'), 'utf8')
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}
