import { parseFindIntentLocal, type FindIntent } from '@/lib/findIntent'
import { chatJsonCompletion } from '@server/llm/chatJson'
import { mergeFindIntent, type LlmFindIntentPayload } from './mergeIntent'
import type { SearchTurn } from '@/types/person'

const SYSTEM_ZH = `你是 EgoHex 人脉检索助手。用户用自然语言描述想找什么样的人。
只输出一个 JSON 对象，键必须是：
- maxDegree: 1|2|3（1=只看直接好友，2=含朋友的朋友，3=更大范围含公开可发现账户）
- keywords: string[] 检索关键词（2-8 个）
- tags: string[] 技能/爱好/标签
- cities: string[] 城市或地区
- occupations: string[] 职业方向
- summary: string 给用户看的一句话，说明你怎么理解需求（中文，20-50 字）

不要编造具体人名；不要提及 AI、机器人、虚拟人设。`

export async function resolveFindIntent(
  query: string,
  attachmentNames: string[] = [],
  history: SearchTurn[] = [],
): Promise<{ intent: FindIntent; llmUsed: boolean }> {
  const local = parseFindIntentLocal(query)
  const attach =
    attachmentNames.length > 0
      ? `\n用户上传了附件文件名（可作参考）：${attachmentNames.join('、')}`
      : ''

  const parsed = await chatJsonCompletion<LlmFindIntentPayload>(
    SYSTEM_ZH,
    JSON.stringify({
      query: query.trim(),
      localSummary: local.summary,
      conversation: history.slice(-8).map((t) => ({ role: t.role, text: t.text.slice(0, 300) })),
    }) + attach,
    { temperature: 0.3, maxTokens: 600, purpose: 'find_people_intent' },
  )

  if (!parsed) return { intent: local, llmUsed: false }
  return { intent: mergeFindIntent(local, parsed), llmUsed: true }
}