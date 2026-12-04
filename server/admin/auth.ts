export function adminTokenConfigured(): boolean {
  return Boolean(process.env.ADMIN_OPS_TOKEN?.trim())
}

export function verifyAdminRequest(req: Request): boolean {
  const expected = process.env.ADMIN_OPS_TOKEN?.trim()
  if (!expected) return false
  const header = req.headers.get('authorization')?.trim()
  if (!header?.toLowerCase().startsWith('bearer ')) return false
  const token = header.slice(7).trim()
  return token.length > 0 && token === expected
}

export function adminUnauthorized() {
  return new Response(JSON.stringify({ error: '未授权' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  })
}