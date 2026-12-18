/** 从模型原文里抠出可 JSON.parse 的对象文本（去 fence、前后废话） */
export function extractJsonObjectText(raw: string): string {
  let s = raw.trim()
  if (!s) return s
  const fence = /^```(?:json)?\s*([\s\S]*?)```$/i.exec(s)
  if (fence) s = fence[1]!.trim()
  if (s.startsWith('{') && s.endsWith('}')) return s
  const start = s.indexOf('{')
  const end = s.lastIndexOf('}')
  if (start >= 0 && end > start) return s.slice(start, end + 1).trim()
  return s
}

export function parseLlmJsonObject<T>(raw: string): T {
  return JSON.parse(extractJsonObjectText(raw)) as T
}
