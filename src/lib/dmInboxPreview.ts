/** 会话列表预览：压平换行，便于单行省略 */
export function dmInboxPreview(body: string, maxLen = 96): string {
  const flat = body.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!flat) return ''
  if (flat.length <= maxLen) return flat
  return `${flat.slice(0, maxLen)}…`
}