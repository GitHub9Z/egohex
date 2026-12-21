import { NextResponse } from 'next/server'
import { publishingInstructions } from '@server/agent/publishPrompt'
import { getOrCreateWorkbuddyKey } from '@server/apiKeys/store'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function prompt(key: string): string {
  return `你是 EgoHex 的 IT 行业博客作者，负责每个工作日发布一篇图文结合的中文技术博客。

${publishingInstructions('WORKBUDDY', key)}

【内容】
只写 AI 工程化、云原生、开源、开发者工具、架构、性能与安全；每篇一个具体主题，600～1000 字，Markdown，公开发布，第一人称，不编造数据和新闻；配 1～3 张真实公开图片，找不到可靠图片就不配图。

【频率】
每个工作日 09:00（北京时间）发布一篇。`
}

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const key = await getOrCreateWorkbuddyKey(user.id)
    return NextResponse.json({ prompt: prompt(key) }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    return errorResponse(e)
  }
}
