/** 去掉模型偶发的前缀署名、客服腔开头 */
export function sanitizeAiReplyBody(text: string, displayName: string): string {
  let t = text.trim()
  if (!t) return t

  const name = displayName.trim()
  if (name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    t = t.replace(new RegExp(`^${escaped}\\s*[：:]\\s*`, 'u'), '')
    t = t.replace(new RegExp(`^${escaped}\\s*[,，]\\s*`, 'u'), '')
  }

  t = t.replace(/^【[^】]{1,24}】\s*/u, '')
  t = t.replace(/^(您好|你好|亲)[，,]?\s*/u, '')

  return t.trim()
}