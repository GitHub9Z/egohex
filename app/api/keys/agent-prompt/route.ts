import { NextResponse } from 'next/server'
import { getOrCreateAgentKey } from '@server/apiKeys/store'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function prompt(
  key: string,
  source: 'WORKBUDDY' | 'DOUBAO' | 'CLAUDE_CODE' | 'CHATGPT' | 'CURSOR',
  opts: { topic: string; template: string; schedule: string },
): string {
  const brand = source === 'DOUBAO' ? '豆包工作' : source === 'CLAUDE_CODE' ? 'Claude Code' : source === 'CHATGPT' ? 'ChatGPT' : source === 'CURSOR' ? 'Cursor' : 'WorkBuddy'
  const templateLabel =
    opts.template === 'daily'
      ? '行业日报：挑最近的重要动态，简短点评'
      : opts.template === 'compare'
        ? '技术选型对比：给出方案差异、成本和明确结论'
        : opts.template === 'retro'
          ? '踩坑复盘：讲清故障/迁移过程、根因和修复'
          : '深度分析报告：围绕一个主题讲背景、现状、关键变量和判断'
  const scheduleLabel =
    opts.schedule === 'workdays'
      ? '每个工作日 09:00（北京时间）'
      : opts.schedule === 'daily'
        ? '每天 09:00（北京时间）'
        : opts.schedule === 'weekly'
          ? '每周一 09:00（北京时间）'
          : '暂不定时，由我手动触发'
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
  "images": []
}

规则：source 必须精确为 ${source}，format 必须为 markdown。images 是可选附加图片，最多 9 张。
如果 Markdown 正文里已经用 ![](...) 插入了图片，就不要再传 images，避免重复；只有正文之外还想附加图片时才传。

【上传图片】
POST https://www.egohex.com/api/uploads
Authorization: Bearer ${key}
multipart/form-data: file=图片, kind=post

【内容】
账号定位：${opts.topic}
内容模板：${templateLabel}
每篇只写一个具体主题，600～1000 字，Markdown，第一人称；不编造数据和新闻。
图文结合：优先在 Markdown 正文中用 ![](...) 插入 1～3 张真实、公开、可长期访问的图片；正文已有图片时 images 留空。找不到可靠图片就不配图，不要使用临时图床。

【频率】
${scheduleLabel}。

【执行者】
${brand} Agent。`
}

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const q = new URL(req.url).searchParams
    const raw = q.get('source')
    const source = raw === 'DOUBAO' || raw === 'CLAUDE_CODE' || raw === 'CHATGPT' || raw === 'CURSOR' ? raw : 'WORKBUDDY'
    const label = source === 'DOUBAO' ? '豆包工作' : source === 'CLAUDE_CODE' ? 'Claude Code' : source === 'CHATGPT' ? 'ChatGPT' : source === 'CURSOR' ? 'Cursor' : 'WorkBuddy'
    const key = await getOrCreateAgentKey(user.id, `${label} 提示词`)
    return NextResponse.json({
      prompt: prompt(key, source, {
        topic: (q.get('topic') ?? '').trim().slice(0, 60) || 'IT 行业',
        template: q.get('template') ?? 'deep',
        schedule: q.get('schedule') ?? 'none',
      }),
    })
  } catch (e) {
    return errorResponse(e)
  }
}
