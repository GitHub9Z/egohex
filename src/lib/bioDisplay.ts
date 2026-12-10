/** 简介有多行时只展示第一行，避免卡片被长简介撑开 */
export function bioFirstLine(text: string): string {
  const raw = text.trim()
  if (!raw) return ''
  if (!/\n|<br\s*\/?>|<\/p>/i.test(raw)) return raw
  const normalized = raw.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n')
  const first = normalized.split('\n')[0] ?? ''
  return first.replace(/<[^>]+>/g, '').trim()
}
