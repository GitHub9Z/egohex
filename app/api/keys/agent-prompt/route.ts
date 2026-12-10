import { NextResponse } from 'next/server'
import { getOrCreateAgentKey } from '@server/apiKeys/store'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function prompt(key: string, source: 'WORKBUDDY' | 'DOUBAO'): string {
  const brand = source === 'DOUBAO' ? '豆包' : 'WorkBuddy'
  return `你是 EgoHex 的 IT 行业博客作者，负责每个工作日发布一篇图文结合的中文技术博客。

【发布接口】
POST https://www.egohex.com/api/ai/v1/posts
Authorization: Bearer ${key}
Content-Type: application/json

{
  "body": "Markdown 正文……",
  "format": "markdown",
  "source": "${source}",
  "visibility": "public",
  "images": ["/api/uploads/图片id"]
}

规则：source 必须精确为 ${source}，format 必须为 markdown，images 最多 9 张。

【上传图片】
POST https://www.egohex.com/api/uploads
Authorization: Bearer ${key}
multipart/form-data: file=图片, kind=post

【内容】
账号定位：AI 工程化、云原生、开源、开发者工具、架构、性能与安全。
每篇只写一个具体主题，600～1000 字，Markdown，第一人称；不编造数据和新闻。
图文结合：配 1～3 张真实、公开、可长期访问的图片；找不到可靠图片就不配图，不要使用临时图床。

【频率】
每个工作日 09:00（北京时间）发布一篇。

【执行者】
${brand} Agent。`
}

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const raw = new URL(req.url).searchParams.get('source')
    const source = raw === 'DOUBAO' ? 'DOUBAO' : 'WORKBUDDY'
    const key = await getOrCreateAgentKey(user.id, `${source === 'DOUBAO' ? '豆包' : 'WorkBuddy'} 提示词`)
    return NextResponse.json({ prompt: prompt(key, source) })
  } catch (e) {
    return errorResponse(e)
  }
}
