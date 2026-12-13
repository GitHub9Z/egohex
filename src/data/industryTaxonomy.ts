/** 行业树：一级为国民经济大类，AI 相关行业继续细分到可直接用于内容的粒度。 */
import { INDUSTRY_EXPOSURE } from './industryExposureSnapshot.js'

export type IndustryNode = {
  id: string
  name: string
  parentId: string | null
  /** AI 对该行业典型任务的可替代比例（0-100），不是岗位裁员比例 */
  replacementPct: number
  keywords: string[]
}

const n = (
  id: string,
  name: string,
  parentId: string | null,
  replacementPct: number,
  keywords: string[],
): IndustryNode => ({ id, name, parentId, replacementPct, keywords })

export const INDUSTRY_MODEL_VERSION = 2

export const INDUSTRIES: IndustryNode[] = [
  n('tech', '科技与互联网', null, 48, ['科技', '互联网', 'IT', '软件', '程序员', '产品经理', '技术']),
  n('software', '软件与 SaaS', 'tech', 52, ['SaaS', '软件', '企业服务', 'ERP', 'CRM', '低代码', '研发', '工程师', 'engineer', '开发']),
  n('web-frontend', '前端开发', 'software', 58, ['前端', 'frontend', 'front-end', 'web', 'react', 'vue', 'javascript', 'typescript', '小程序', '浏览器']),
  n('web-backend', '后端开发', 'software', 46, ['后端', 'backend', 'back-end', '服务端', 'java', 'go', 'python', 'node.js', '数据库']),
  n('mobile-dev', '移动端开发', 'software', 51, ['移动端', '客户端', 'ios', 'android', 'flutter', 'react native']),
  n('fullstack', '全栈开发', 'software', 49, ['全栈', 'fullstack', 'full-stack']),
  n('internet-platform', '互联网平台', 'tech', 46, ['平台', '社区', '社交', '本地生活', 'O2O']),
  n('ai', '人工智能', 'tech', 56, ['AI', '人工智能', '机器学习', '深度学习', '大模型', 'AIGC']),
  n('ai-infra', '算力与 AI 基础设施', 'ai', 42, ['算力', '芯片', 'GPU', '云', '向量数据库', '数据标注', '推理']),
  n('ai-model', '基础大模型', 'ai', 38, ['基础模型', '大模型训练', 'LLM', '多模态模型', '开源模型']),
  n('ai-app', '大模型应用', 'ai', 58, ['大模型应用', 'AI 应用', 'AIGC 应用', 'LLM 产品']),
  n('ai-agent', 'AI Agent', 'ai-app', 52, ['Agent', '智能体', '工作流', 'MCP', 'RAG', '自动化']),
  n('ai-rag', '企业知识库与 RAG', 'ai-app', 64, ['知识库', 'RAG', '检索增强', '企业搜索', '知识管理']),
  n('ai-coding', 'AI 编程', 'ai-app', 68, ['AI 编程', '代码生成', 'Copilot', 'Cursor', '研发效能']),
  n('ai-content', 'AIGC 内容', 'ai-app', 74, ['AIGC', 'AI 写作', 'AI 绘画', 'AI 视频', '内容生成', '数字人']),
  n('ai-marketing', 'AI 营销', 'ai-app', 71, ['AI 营销', '广告投放', '增长', '获客', 'SEO', '内容营销']),
  n('ai-customer', 'AI 客服', 'ai-app', 77, ['客服', '呼叫中心', '工单', '售后', '智能客服']),
  n('ai-search', 'AI 搜索', 'ai-app', 56, ['AI 搜索', '搜索', '问答', '知识问答']),
  n('ai-legal', '法律 AI', 'ai-app', 59, ['法律科技', '法务', '合同审查', '律师', '合规']),
  n('ai-medical', '医疗 AI', 'ai-app', 46, ['医疗 AI', '医疗影像', '辅助诊断', '数字医疗', '医药']),
  n('ai-education', '教育 AI', 'ai-app', 62, ['教育 AI', '学习机', '题库', '个性化学习', '培训']),
  n('ai-finance', '金融 AI', 'ai-app', 51, ['金融 AI', '风控', '投研', '智能投顾', '保险科技']),
  n('ai-manufacturing', '工业 AI', 'ai-app', 43, ['工业 AI', '智能制造', '质检', '预测性维护', '工业互联网']),
  n('ai-global', 'AI 出海', 'ai-app', 49, ['AI 出海', '出海', '全球化', '跨境产品']),
  n('embodied', '具身智能与机器人', 'ai', 31, ['具身智能', '机器人', '人形机器人', '机械臂', 'ROS']),
  n('autonomous', '自动驾驶', 'ai', 36, ['自动驾驶', '智能驾驶', '车路协同', '激光雷达']),
  n('ai-hardware', 'AI 硬件', 'ai', 39, ['AI 硬件', '智能硬件', '眼镜', '耳机', '端侧 AI']),
  n('ecommerce', '电商与零售', 'tech', 57, ['电商', '零售', '直播带货', '跨境电商', '店铺运营']),
  n('cybersecurity', '网络安全', 'tech', 43, ['安全', '网络安全', '信息安全', '渗透测试', '风控']),
  n('gaming', '游戏与互动娱乐', 'tech', 44, ['游戏', '手游', '游戏策划', '互动娱乐', '电竞']),
  n('media', '内容与媒体', 'tech', 67, ['媒体', '内容', '编辑', '记者', '短视频', '自媒体']),

  n('finance', '金融', null, 47, ['金融', '银行', '证券', '基金', '保险', '支付']),
  n('banking', '银行', 'finance', 48, ['银行', '信贷', '零售银行', '对公业务']),
  n('securities', '证券与资管', 'finance', 45, ['证券', '投行', '资产管理', '研究所', '基金经理']),
  n('insurance', '保险', 'finance', 50, ['保险', '精算', '核保', '理赔']),
  n('fintech', '金融科技与支付', 'finance', 53, ['金融科技', '支付', '跨境支付', '风控', '钱包']),

  n('healthcare', '医疗健康', null, 35, ['医疗', '健康', '医院', '医生', '医药', '生物']),
  n('pharma', '医药与生物科技', 'healthcare', 33, ['医药', '制药', '生物科技', '临床试验', 'CRO']),
  n('medical-device', '医疗器械', 'healthcare', 31, ['医疗器械', '设备', '影像', '耗材']),
  n('hospital', '医院与临床', 'healthcare', 27, ['医院', '临床', '护理', '医生', '诊疗']),
  n('digital-health', '数字健康', 'healthcare', 48, ['数字健康', '互联网医疗', '健康管理', '可穿戴']),

  n('education', '教育与培训', null, 55, ['教育', '培训', '老师', '课程', '学习']),
  n('k12', 'K12 教育', 'education', 58, ['K12', '中小学', '课外辅导', '素质教育']),
  n('higher-ed', '高等教育', 'education', 43, ['高校', '大学', '科研', '教授']),
  n('vocational', '职业教育', 'education', 55, ['职业教育', '技能培训', '考证', '就业培训']),
  n('edtech', '教育科技', 'education', 61, ['教育科技', '学习平台', '题库', 'AI 教育']),

  n('manufacturing', '制造业', null, 41, ['制造', '工厂', '生产', '工业', '供应链', '质量']),
  n('electronics', '电子制造', 'manufacturing', 45, ['电子', '半导体', '芯片', 'PCB', '消费电子']),
  n('machinery', '机械装备', 'manufacturing', 37, ['机械', '装备', '自动化', '工业设备']),
  n('chemical', '化工与材料', 'manufacturing', 34, ['化工', '材料', '新材料', '涂料']),
  n('textile', '纺织服装', 'manufacturing', 40, ['纺织', '服装', '面料', '鞋帽']),

  n('automotive', '汽车', null, 44, ['汽车', '整车', '零部件', '新能源车', '车企']),
  n('ev', '新能源汽车', 'automotive', 40, ['新能源车', '电动车', '电池', '充电']),
  n('auto-parts', '汽车零部件', 'automotive', 42, ['零部件', '供应链', 'Tier1', '底盘']),
  n('auto-aftermarket', '汽车后市场', 'automotive', 47, ['后市场', '维修', '二手车', '汽车服务']),

  n('energy', '能源与公用事业', null, 30, ['能源', '电力', '光伏', '储能', '石油', '碳中和']),
  n('renewables', '新能源', 'energy', 29, ['光伏', '风电', '储能', '氢能', '新能源']),
  n('oil-gas', '石油天然气', 'energy', 28, ['石油', '天然气', '油气', '炼化']),
  n('power', '电力与电网', 'energy', 27, ['电力', '电网', '发电', '输配电']),

  n('consumer', '消费与零售', null, 46, ['消费', '零售', '品牌', '门店', '电商运营']),
  n('cpg', '快消与品牌', 'consumer', 49, ['快消', '品牌', '日化', '食品饮料', '市场部']),
  n('beauty', '美妆个护', 'consumer', 44, ['美妆', '护肤', '个护', '香水']),
  n('apparel', '服饰时尚', 'consumer', 42, ['服饰', '时尚', '服装', '鞋包']),
  n('food', '餐饮食品', 'consumer', 40, ['餐饮', '食品', '连锁', '门店']),

  n('professional', '专业服务', null, 52, ['咨询', '律师', '会计', '人力', '广告', '设计']),
  n('consulting', '咨询与研究', 'professional', 55, ['咨询', '战略', '行研', '研究', '分析师']),
  n('legal', '法律与合规', 'professional', 47, ['法律', '律师', '法务', '合规', '知识产权']),
  n('accounting', '会计与审计', 'professional', 56, ['会计', '审计', '财务', '税务']),
  n('hr', '人力资源', 'professional', 51, ['HR', '人力资源', '招聘', '组织发展', '猎头']),
  n('advertising', '广告与创意', 'professional', 66, ['广告', '创意', '文案', '设计', '品牌策划']),

  n('logistics', '物流与供应链', null, 43, ['物流', '供应链', '仓储', '运输', '采购']),
  n('realestate', '房地产与建筑', null, 29, ['房产', '房地产', '建筑', '物业', '工程']),
  n('agriculture', '农业与食品', null, 32, ['农业', '种植', '养殖', '农产品', '食品加工']),
  n('government', '政府与公共事业', null, 25, ['政府', '公共事业', '政务', 'NGO', '公共管理']),
  n('travel', '文旅与酒店', null, 38, ['旅游', '文旅', '酒店', '景区', '民宿']),
  n('crossborder', '跨境贸易', null, 45, ['跨境', '外贸', '出海', '国际贸易', '亚马逊']),
  n('other', '其他/综合', null, 42, ['其他', '综合', '自由职业', '创业者']),
]

const BY_ID = new Map(INDUSTRIES.map((i) => [i.id, i]))

export function industryNode(id: string | null | undefined): IndustryNode | null {
  return id ? BY_ID.get(id) ?? null : null
}

export function industryPath(id: string | null | undefined): string[] {
  const out: string[] = []
  let cur = industryNode(id)
  while (cur) {
    out.unshift(cur.name)
    cur = cur.parentId ? industryNode(cur.parentId) : null
  }
  return out
}

export function industryLabel(id: string | null | undefined): string {
  return industryPath(id).join(' / ') || '未识别行业'
}

export function industryOptions(): { id: string; label: string }[] {
  return INDUSTRIES.map((i) => ({
    id: i.id,
    label: industryPath(i.id).join(' / '),
  }))
}

export function isIndustryId(value: unknown): value is string {
  return typeof value === 'string' && BY_ID.has(value)
}

export type RoleRisk = { keywords: string[]; delta: number }

/** 行业风险之外，再按岗位词做温和修正；不做个人裁员预测 */
export const ROLE_RISKS: RoleRisk[] = [
  { keywords: ['客服', '内容审核', '翻译', '录入', '基础运营', '数据标注'], delta: 8 },
  { keywords: ['管理', '负责人', '总监', 'VP', '创始人', 'CEO', '合伙人'], delta: -8 },
  { keywords: ['销售', '商务', '客户成功', 'BD'], delta: -4 },
  { keywords: ['算法', '架构', '研发', '工程', '科学'], delta: -3 },
  { keywords: ['医生', '护理', '教师', '咨询师', '手工艺', '厨师'], delta: -7 },
  { keywords: ['产品', '设计', '市场', '运营', '编辑', '分析'], delta: 2 },
]

function profileText(parts: (string | undefined)[]): string {
  return parts.filter(Boolean).join(' ').toLowerCase()
}

export type IndustryInference = {
  id: string
  confidence: number
  matched: string[]
}

/** 先用关键词做可解释的本地推断，LLM/向量只作为后续增强 */
export function inferIndustry(input: {
  role?: string
  bio?: string
  scene?: string
  tags?: string[]
}): IndustryInference {
  const text = profileText([input.role, input.bio, input.scene, ...(input.tags ?? [])])
  if (!text.trim()) return { id: 'other', confidence: 0.2, matched: [] }

  let best: { id: string; score: number; matched: string[] } = { id: 'other', score: 0, matched: [] }
  for (const industry of INDUSTRIES) {
    const matched = industry.keywords.filter((k) => text.includes(k.toLowerCase()))
    if (!matched.length) continue
    // 越细的行业命中权重越高，避免「AI」大类抢走「AI 客服」细分
    const depth = industryPath(industry.id).length
    const score = matched.length * 10 + depth * 2
    if (score > best.score) best = { id: industry.id, score, matched }
  }
  if (!best.score) return { id: 'other', confidence: 0.25, matched: [] }
  const confidence = Math.min(0.95, 0.55 + best.score * 0.025)
  return { id: best.id, confidence, matched: best.matched }
}

export function replacementForIndustry(id: string, role = ''): number {
  const node = industryNode(id) ?? industryNode('other')!
  // 初始基础率来自离线 AIOE AIIE 快照；没有映射时回退到节点默认值
  let pct = INDUSTRY_EXPOSURE[id]?.basePct ?? node.replacementPct
  const text = role.toLowerCase()
  for (const risk of ROLE_RISKS) {
    if (risk.keywords.some((k) => text.includes(k.toLowerCase()))) pct += risk.delta
  }
  return Math.max(12, Math.min(92, Math.round(pct)))
}
