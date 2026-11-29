export function bearerTokenFromRequest(req: Request): string | null {
  const h = req.headers.get('authorization')
  if (!h?.startsWith('Bearer ')) return null
  const token = h.slice(7).trim()
  return token || null
}