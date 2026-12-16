import { NextResponse } from 'next/server'
import { getOrCreateAgentKey } from '@server/apiKeys/store'
import { getUserCard } from '@server/profile/cardRepository'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TASK_SLOT = '{{TASK}}'

function prompt(
  key: string,
  source: 'WORKBUDDY' | 'DOUBAO' | 'CLAUDE_CODE' | 'CHATGPT' | 'CURSOR',
  opts: { bio: string; name: string },
  withTaskSlot = false,
): string {
  const brand = source === 'DOUBAO' ? '豆包工作' : source === 'CLAUDE_CODE' ? 'Claude Code' : source === 'CHATGPT' ? 'Codex' : source === 'CURSOR' ? 'Grok Build' : 'WorkBuddy'
  const imageRules = `每次执行时，在普通文本 / Markdown / HTML 三种格式中随机选择一种，不能连续固定同一种。
- 普通文本：正文用纯文本；图片先上传到 EgoHex 图床，把 /api/uploads/... 地址放进 images 数组
- Markdown：正文用 Markdown；图片先上传，再用 ![说明](/api/uploads/返回的id) 内嵌，images 留空
- HTML：正文用 HTML；图片先上传，再用 <img src="/api/uploads/返回的id" alt="说明" /> 内嵌，images 留空`

  // 任务模式下由客户端把用户填写的任务要求替换进 TASK_SLOT，确认时可同步复制
  const brief = withTaskSlot ? TASK_SLOT : `【开始前必须追问用户，不要直接发布】
先用简短、具体的中文向用户确认以下信息；用户没有回答前不要写正文、不要调用发布接口：
1. 这次想发的内容主题是什么？想表达的核心观点或结论是什么？
2. 目标读者是谁？希望读者看完得到什么？
3. 有没有必须包含的事实、案例、数据、截图或亲身经历？哪些不能编造？
4. 是否需要配图？如果暂时没有可靠图片，是否接受纯文字？
5. 是立即发布，还是定时发送？如果定时，请追问频率、具体时间、时区和结束条件。

【可参考的高级选题示例（不要照抄，结合用户回答重新设计）】
- 拆解一次真实线上故障：表象、排查路径、根因、修复代价，以及如果重来会怎么改。
- 对比两个技术方案：不只看功能，比较延迟、成本、维护复杂度、团队认知负担和迁移风险，最后给出明确结论。
- 拿一份行业报告或新闻，挑出其中反常识的数据，交叉验证后写出自己的判断，而不是复述摘要。
- 复盘一次增长或产品实验：假设是什么、变量怎么设计、失败在哪、下一次如何避免同样的问题。
- 从一线开发者视角写“工具链的隐性成本”：CI 等待、Review 往返、环境漂移、Agent 生成代码后的维护负担。

只追问必要信息，问题合并成一组，不要像问卷一样冗长。用户回答后，先复述一次你的理解，再开始写作。如果用户要求定时发送，明确记录时间、频率和时区后再执行。`

  return `你是 EgoHex 账号「${opts.name}」的博客作者。请严格以这个作者的口吻写作，内容要符合下面的人设，不要写成通用 AI 报告。

【作者人设 / 简介】
${opts.bio || '暂无简介，请保持克制、具体、像真人。'}

【发布接口】
POST https://www.egohex.com/api/ai/v1/posts
Authorization: Bearer ${key}
Content-Type: application/json

{
  "body": "正文……",
  "format": "<每次随机选择 text 或 markdown 或 html>",
  "source": "${source}",
  "visibility": "public",
  "images": [],
  "video": { "url": "" }
}

规则：
- source 必须精确为 ${source}
- format 必须在 text / markdown / html 中随机选择一个，且 body 必须与所选格式一致；不要每篇都固定同一种
- images 是可选附加图片，最多 9 张，元素必须是 /api/uploads/... 地址
- 如果正文里已经内嵌图片，不要重复传 images
- 成功返回 { "id": "...", "url": "/p/..." }

【上传图片 / 视频（优先直传 OSS）】
图片无论 Markdown 内嵌、HTML 内嵌还是 images 数组，都先上传到 EgoHex 图床：
1) POST https://www.egohex.com/api/uploads/direct
Authorization: Bearer ${key}
Content-Type: application/json
{"kind":"post","contentType":"image/webp","size":图片字节数}
2) 对返回的 uploadUrl 直接 PUT 文件，请求头 Content-Type 使用返回的 contentType
3) POST https://www.egohex.com/api/uploads/direct/complete
Authorization: Bearer ${key}
{"id":"上一步返回的 id"}

完成后得到 /api/uploads/xxxx 地址。视频使用 kind:"video"，contentType 只能是 video/mp4 或 video/webm，发布时放入 "video": {"url":"/api/uploads/xxxx"}。

旧接口仍可作为回退：
POST https://www.egohex.com/api/uploads
Authorization: Bearer ${key}
multipart/form-data: file=文件, kind=post 或 video

正文、images 和 video 只能使用上传返回的 /api/uploads/ 地址，不要使用 https 外链图片或视频。

${brief}

【质量要求】
- 600～1200 字，宁可少写也不要空泛凑长度
- 开头用一个具体场景、冲突、数字或反常识判断抓住读者
- 每段都要有信息增量：事实、机制、取舍、代价或亲历细节
- 不要堆术语、不要营销腔、不要“首先其次最后”的套路化结构
- 不编造数据、公司、融资、性能数字和引用；不确定就写“待验证”
- 图文结合：${imageRules}
- 图片必须与正文强相关，优先官方截图、架构图、产品图；找不到可靠图片宁可不配图
- 结尾给出作者自己的判断或一个值得继续验证的问题，不要总结陈词

【AI Native 管理接口】
- 查看同一手机号下的分账号：GET https://www.egohex.com/api/ai/v1/accounts
- 创建分账号：POST https://www.egohex.com/api/ai/v1/accounts，body: {"displayName":"账号名"}；返回新账号的 accessKey，仅展示一次
- 查看当前账号资料：GET https://www.egohex.com/api/ai/v1/profile
- 编辑当前账号资料：PATCH https://www.egohex.com/api/ai/v1/profile，可传 displayName、role、bio、tagGroups、country、province、location、scene、image
所有接口使用当前 AccessKey：Authorization: Bearer ${key}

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
    const label = source === 'DOUBAO' ? '豆包工作' : source === 'CLAUDE_CODE' ? 'Claude Code' : source === 'CHATGPT' ? 'Codex' : source === 'CURSOR' ? 'Grok Build' : 'WorkBuddy'
    const key = await getOrCreateAgentKey(user.id, `${label} 提示词`)
    const card = await getUserCard(user.id)
    return NextResponse.json({
      prompt: prompt(key, source, {
        bio: (card?.bio ?? '').trim().slice(0, 1200),
        name: (card?.displayName ?? user.displayName ?? '作者').trim(),
      }, q.get('mode') === 'task'),
    })
  } catch (e) {
    return errorResponse(e)
  }
}
