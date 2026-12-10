import { NextResponse } from 'next/server'
import { getOrCreateAgentKey } from '@server/apiKeys/store'
import { getUserCard } from '@server/profile/cardRepository'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function prompt(
  key: string,
  source: 'WORKBUDDY' | 'DOUBAO' | 'CLAUDE_CODE' | 'CHATGPT' | 'CURSOR',
  opts: { topic: string; template: string; schedule: string; bio: string; name: string; format: 'text' | 'markdown' | 'html' },
): string {
  const brand = source === 'DOUBAO' ? '豆包工作' : source === 'CLAUDE_CODE' ? 'Claude Code' : source === 'CHATGPT' ? 'ChatGPT' : source === 'CURSOR' ? 'Cursor' : 'WorkBuddy'
  const templateLabel =
    opts.template === 'daily'
      ? '行业日报：挑最近的重要动态，每条给出简短但有判断的点评'
      : opts.template === 'compare'
        ? '技术选型对比：给出方案差异、成本、风险和明确结论'
        : opts.template === 'retro'
          ? '踩坑复盘：讲清故障/迁移过程、根因、修复和预防'
          : '深度分析报告：围绕一个主题讲背景、现状、关键变量、代价和判断'
  const scheduleLabel =
    opts.schedule === 'workdays'
      ? '每个工作日 09:00（北京时间）'
      : opts.schedule === 'daily'
        ? '每天 09:00（北京时间）'
        : opts.schedule === 'weekly'
          ? '每周一 09:00（北京时间）'
          : '暂不定时，由我手动触发'
  const formatLabel = opts.format === 'markdown' ? 'Markdown' : opts.format === 'html' ? 'HTML' : '普通文本'
  const imageRule =
    opts.format === 'markdown'
      ? '先把图片上传到 EgoHex 图床，拿到 /api/uploads/... 地址后，在 Markdown 正文中用 ![说明](/api/uploads/返回的id) 插入 1～3 张；此时 images 必须为空数组，避免重复。禁止直接使用外部图片链接。'
      : opts.format === 'html'
        ? '先把图片上传到 EgoHex 图床，拿到 /api/uploads/... 地址后，在 HTML 正文中用 <img src="/api/uploads/返回的id" alt="说明" /> 插入 1～3 张；此时 images 必须为空数组。禁止直接使用外部图片链接。'
        : '正文使用普通文本，先把 1～3 张图片上传到 EgoHex 图床，再把返回的 /api/uploads/... 地址放进 images 数组。禁止直接使用外部图片链接。'

  return `你是 EgoHex 账号「${opts.name}」的博客作者。请严格以这个作者的口吻写作，内容要符合下面的人设，不要写成通用 AI 报告。

【作者人设 / 简介】
${opts.bio || '暂无简介，请保持克制、具体、像真人。'}

【发布接口】
POST https://www.egohex.com/api/ai/v1/posts
Authorization: Bearer ${key}
Content-Type: application/json

{
  "body": "正文……",
  "format": "${opts.format}",
  "source": "${source}",
  "visibility": "public",
  "images": []
}

规则：
- source 必须精确为 ${source}
- format 本次必须为 "${opts.format}"（${formatLabel}），不要改成其他格式
- images 是可选附加图片，最多 9 张，元素必须是 /api/uploads/... 地址
- 如果正文里已经内嵌图片，不要重复传 images
- 成功返回 { "id": "...", "url": "/p/..." }

【上传图片（必须执行）】
所有图片，无论是 Markdown 内嵌、HTML 内嵌还是 images 数组，都必须先上传到 EgoHex 图床：
POST https://www.egohex.com/api/uploads
Authorization: Bearer ${key}
multipart/form-data: file=图片, kind=post

上传成功后返回的 url 形如 /api/uploads/xxxx，正文和 images 只能使用这个地址；
不要使用任何 https 外链图片，包括官方素材、图床、Logo 或临时链接。

【本次选题与写法】
主题方向：${opts.topic}
内容模板：${templateLabel}
频率：${scheduleLabel}

【质量要求】
- 600～1200 字，宁可少写也不要空泛凑长度
- 开头用一个具体场景、冲突、数字或反常识判断抓住读者
- 每段都要有信息增量：事实、机制、取舍、代价或亲历细节
- 不要堆术语、不要营销腔、不要“首先其次最后”的模板结构
- 不编造数据、公司、融资、性能数字和引用；不确定就写“待验证”
- 图文结合：${imageRule}
- 图片必须与正文强相关，优先官方截图、架构图、产品图；找不到可靠图片宁可不配图
- 结尾给出作者自己的判断或一个值得继续验证的问题，不要总结陈词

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
    const card = await getUserCard(user.id)
    const formats = ['text', 'markdown', 'html'] as const
    const format = formats[Math.floor(Math.random() * formats.length)]!
    return NextResponse.json({
      prompt: prompt(key, source, {
        topic: (q.get('topic') ?? '').trim().slice(0, 60) || 'IT 行业',
        template: q.get('template') ?? 'deep',
        schedule: q.get('schedule') ?? 'none',
        bio: (card?.bio ?? '').trim().slice(0, 1200),
        name: (card?.displayName ?? user.displayName ?? '作者').trim(),
        format,
      }),
      format,
    })
  } catch (e) {
    return errorResponse(e)
  }
}
