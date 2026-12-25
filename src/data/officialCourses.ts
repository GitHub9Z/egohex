import type { CourseDoc } from '@/types/course'

export const OFFICIAL_COURSE_AUTHOR = 'egohex-official'

export type OfficialCourseSeed = Pick<
  CourseDoc,
  'id' | 'title' | 'summary' | 'description' | 'category' | 'official' | 'provider' | 'externalUrl' | 'industryId' | 'price'
>

type Link = {
  key: string
  title: string
  summary: string
  url: string
  provider: string
  category: string
}

function course(industryId: string, item: Link): OfficialCourseSeed {
  return {
    id: `official-${industryId}-${item.key}`,
    title: item.title,
    summary: item.summary,
    description: item.summary,
    category: item.category,
    official: true,
    provider: item.provider,
    externalUrl: item.url,
    industryId,
    price: 0,
  }
}

function industry(industryId: string, category: string, items: Omit<Link, 'category'>[]) {
  return items.map((item) => course(industryId, { ...item, category }))
}

export const OFFICIAL_COURSES: OfficialCourseSeed[] = [
  ...industry('tech', '科技与互联网', [
    {
      key: 'ai-foundation',
      title: '人工智能通识基础（理工农医）',
      summary: '浙江大学人工智能通识课，覆盖 AI 发展、机器学习、深度学习、大模型与伦理安全。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/6a29d3bf86debac74e1c7a45',
    },
    {
      key: 'qwen',
      title: '国产大模型通义千问介绍及应用',
      summary: '阿里云官方讲解通义千问的能力、应用场景与使用方法。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/lmc/67d3d09392941a01a154a9e2',
    },
    {
      key: 'aliyun-ai',
      title: '阿里云云工开物 AI 课程',
      summary: '从 AI 通识到智能体、AI 编程、AI 数据分析的免费课程专区。',
      provider: '阿里云云工开物',
      url: 'https://university.aliyun.com/lesson/',
    },
  ]),
  ...industry('finance', '金融', [
    {
      key: 'smart-finance',
      title: '机器学习与智能金融',
      summary: '中央财经大学课程，讲解机器学习在金融风控、量化交易、智能投顾中的应用。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/69826e0695df98bb27cad7ac',
    },
    {
      key: 'business-intelligence',
      title: '商务智能',
      summary: '武汉大学课程，覆盖数据采集、数据挖掘、分类聚类与商业决策应用。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/69b1e81d95df98bb27c125e7',
    },
  ]),
  ...industry('manufacturing', '制造业', [
    {
      key: 'smart-vehicle',
      title: '智能网联车的原理及应用',
      summary: '长安大学课程，讲解智能网联汽车与自动驾驶相关原理及应用。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/6a5e9bfeb44e493c768f8df3',
    },
    {
      key: 'robotics',
      title: '智能机器人系统',
      summary: '国防科技大学课程，系统介绍智能机器人系统与关键技术。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/698d04d695df98bb27fc32a7',
    },
    {
      key: 'aliyun-ai',
      title: '阿里云云工开物 AI 课程',
      summary: '包含智能制造、嵌入式开发、工业 AI 等方向的免费课程与实验。',
      provider: '阿里云云工开物',
      url: 'https://university.aliyun.com/lesson/',
    },
  ]),
  ...industry('consumer', '消费与零售', [
    {
      key: 'intelligent-marketing',
      title: 'Big Data and Intelligent Marketing',
      summary: '安徽大学英文课程，介绍大数据与智能营销的基础与应用。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://www.icourses.cn/higher_smartedu/course/vCourse?courseId=87aec520be754e95af3a51b34f97b151',
    },
    {
      key: 'business-intelligence',
      title: '商务智能',
      summary: '用数据挖掘与人工智能辅助商业决策，适合零售、电商和品牌运营。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/69b1e81d95df98bb27c125e7',
    },
    {
      key: 'aliyun-ai',
      title: '阿里云云工开物 AI 课程',
      summary: 'AI 通识、智能体搭建与内容生产相关免费课程。',
      provider: '阿里云云工开物',
      url: 'https://university.aliyun.com/lesson/',
    },
  ]),
  ...industry('healthcare', '医疗健康', [
    {
      key: 'smart-medicine',
      title: '智能医学发展前沿',
      summary: '天津大学课程，介绍医学人工智能、智能影像、脑机接口与智能健康管理。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://www.chinaooc.com.cn/course/66a031e6711dc30c34ab78a5',
    },
    {
      key: 'clinical-ai',
      title: '临床人工智能数据挖掘',
      summary: '广州医科大学课程，讲解临床研究数据、数据库操作与数据分析方法。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/688156ea16c43a09c0f2cf15',
    },
    {
      key: 'lab-data',
      title: '智慧检验与大数据分析',
      summary: '温州医科大学课程，介绍智慧检验、医疗大数据与 AI 在检验医学中的应用。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/6719860a16d8a05eedc3f8e2',
    },
  ]),
  ...industry('education', '教育与培训', [
    {
      key: 'ai-education',
      title: '人工智能教育应用',
      summary: '北京师范大学课程，讲解 AI 核心技术在教育场景中的创新应用。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/6a5e9b79b44e493c768f8ced',
    },
    {
      key: 'ai-innovation',
      title: '人工智能与创新',
      summary: '南开大学课程，面向非 AI 专业学习者，用 AI 辅助研究、设计与创新实践。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://www.chinaooc.com.cn/course/6aa1c8e7b44e493c76a70b71',
    },
  ]),
  ...industry('professional', '商务与专业服务', [
    {
      key: 'ai-law',
      title: '人工智能与法律',
      summary: '西南政法大学课程，讲解 AI 时代的法律秩序、伦理与司法应用。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/65bc1f7abb5c5a8025af73a6',
    },
    {
      key: 'ai-entrepreneurship',
      title: '人工智能与创业智慧',
      summary: '北京林业大学课程，适合咨询、创业和业务创新场景的 AI 应用入门。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/6a5e9ba8b44e493c768f8d49',
    },
  ]),
  ...industry('research', '科研与技术服务', [
    {
      key: 'paddle-ai-science',
      title: '飞桨 AI for Science 课程',
      summary: '飞桨官方 AI for Science 入门与实操课程，适合科研与工程技术人员。',
      provider: '飞桨 AI Studio',
      url: 'https://shanghai.paddlepaddle.org.cn/dev-center/courses?groupCategory=11&groupState=1',
    },
    {
      key: 'ai-x',
      title: '“人工智能+X”特色交叉课程',
      summary: '国家智慧教育平台 AI 交叉课程合集，覆盖多个学科与行业应用方向。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://www.chinaooc.com.cn/ai/ai-x-courses',
    },
  ]),
  ...industry('culture', '文化、体育与娱乐', [
    {
      key: 'ai-public',
      title: '人工智能知识全民网络公开课',
      summary: '上海市人社局推出的零门槛 AI 公开课，覆盖 AI 历史、原理、行业应用与未来。',
      provider: '上海市人力资源和社会保障局',
      url: 'https://rsj.sh.gov.cn/tsj_17090/20250910/t0035_1435458.html',
    },
    {
      key: 'ai-x',
      title: '“人工智能+X”特色交叉课程',
      summary: '包含 AI 音乐、数字人文、艺术设计等文化创意方向的免费课程。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://www.chinaooc.com.cn/ai/ai-x-courses',
    },
  ]),
  ...industry('travel', '餐饮、酒店与旅游', [
    {
      key: 'hospitality-ai',
      title: '智慧住宿与餐饮 AI 课程',
      summary: '面向住宿、餐饮经营者的免费 AI 应用课程，覆盖动态定价、营运分析与 AI 治理。',
      provider: '中小企业网络大学校',
      url: 'https://smelearning.sme.gov.tw/classes_zone.php?zid=74',
    },
    {
      key: 'ibm-ai',
      title: 'IBM SkillsBuild AI 素养与行业应用',
      summary: '免费学习 AI 基础、营销、客服与日常办公中的 AI 应用。',
      provider: 'IBM SkillsBuild',
      url: 'https://skillsbuild.org/zh/university/students',
    },
  ]),
  ...industry('logistics', '交通运输与物流', [
    {
      key: 'ai-for-good',
      title: 'AI for Good 免费课程库',
      summary: '联合国 AI for Good 免费课程合集，包含 AI 基础、行业应用与可持续发展。',
      provider: 'AI for Good',
      url: 'https://aiforgood.itu.int/ai-skills-coalition/ai-courses-portfolio/',
    },
    {
      key: 'ibm-ai',
      title: 'IBM SkillsBuild AI 素养与行业应用',
      summary: '免费学习 AI 基础、数据分析与工作场景中的 AI 应用。',
      provider: 'IBM SkillsBuild',
      url: 'https://skillsbuild.org/zh/university/students',
    },
    {
      key: 'logistics-guide',
      title: 'AI in Logistics 行业指南',
      summary: '英文免费行业指南，介绍 AI 在物流预测、路径规划、仓储和运输中的应用。',
      provider: 'AI Understanding',
      url: 'https://aiunderstanding.org/learn?category=Industries',
    },
  ]),
  ...industry('construction', '建筑业', [
    {
      key: 'ai-x',
      title: '“人工智能+X”特色交叉课程',
      summary: '国家智慧教育平台 AI 交叉课程合集，可结合智能控制、工程与工业应用学习。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://www.chinaooc.com.cn/ai/ai-x-courses',
    },
    {
      key: 'aliyun-ai',
      title: '阿里云云工开物 AI 课程',
      summary: 'AI 通识、智能体与行业应用免费课程，适合建筑与工程数字化学习。',
      provider: '阿里云云工开物',
      url: 'https://university.aliyun.com/lesson/',
    },
  ]),
  ...industry('realestate', '房地产', [
    {
      key: 'realestate-guide',
      title: 'AI in Real Estate 行业指南',
      summary: '英文免费行业指南，介绍 AI 在房产估值、营销、物业和经纪业务中的应用。',
      provider: 'AI Understanding',
      url: 'https://aiunderstanding.org/learn?category=Industries',
    },
    {
      key: 'ai-for-good',
      title: 'AI for Good 免费课程库',
      summary: '包含 AI 基础、数字化转型与行业应用案例的免费课程合集。',
      provider: 'AI for Good',
      url: 'https://aiforgood.itu.int/ai-skills-coalition/ai-courses-portfolio/',
    },
  ]),
  ...industry('energy', '能源与公用事业', [
    {
      key: 'smart-grid',
      title: 'Smart Grid and AI',
      summary: '天津大学英文课程，介绍智能电网与人工智能的结合应用。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://www.icourses.cn/higher_smartedu/course/vCourse?courseId=a52770015b034ad29c7cfa355b987728',
    },
    {
      key: 'ai-for-good',
      title: 'AI for Good：AI and climate',
      summary: '免费课程，讲解 AI 在气候、能源优化与可持续发展中的应用。',
      provider: 'AI for Good',
      url: 'https://aiforgood.itu.int/ai-skills-coalition/ai-courses-portfolio/',
    },
  ]),
  ...industry('mining', '矿产开采', [
    {
      key: 'paddle-ai-science',
      title: '飞桨 AI for Science 课程',
      summary: '面向科研与工业场景的 AI 建模、数据分析与科学计算入门。',
      provider: '飞桨 AI Studio',
      url: 'https://shanghai.paddlepaddle.org.cn/dev-center/courses?groupCategory=11&groupState=1',
    },
    {
      key: 'aliyun-ai',
      title: '阿里云云工开物 AI 课程',
      summary: '包含智能制造、工业视觉与嵌入式 AI 方向的免费课程。',
      provider: '阿里云云工开物',
      url: 'https://university.aliyun.com/lesson/',
    },
  ]),
  ...industry('agriculture', '农林牧渔', [
    {
      key: 'ai-agriculture',
      title: '人工智能与现代农林业',
      summary: '浙江农林大学课程，覆盖智慧农场、无人机巡检、遥感、病虫害预警与智能农机。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/69bc665c95df98bb27f977bc',
    },
    {
      key: 'paddle-ai-science',
      title: '飞桨 AI for Science 课程',
      summary: 'AI for Science 入门与实操，适合农业、林业与生命科学学习者。',
      provider: '飞桨 AI Studio',
      url: 'https://shanghai.paddlepaddle.org.cn/dev-center/courses?groupCategory=11&groupState=1',
    },
  ]),
  ...industry('environment', '环保与公共设施', [
    {
      key: 'ai-for-good',
      title: 'AI for Good：AI and climate',
      summary: '免费课程，介绍 AI 在气候、环境与公共可持续发展中的应用。',
      provider: 'AI for Good',
      url: 'https://aiforgood.itu.int/ai-skills-coalition/ai-courses-portfolio/',
    },
    {
      key: 'ai-agriculture',
      title: '人工智能与现代农林业',
      summary: '包含森林资源管理、生态保护、碳汇计量与生物多样性监测等模块。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/69bc665c95df98bb27f977bc',
    },
  ]),
  ...industry('life-services', '生活服务', [
    {
      key: 'ibm-ai',
      title: 'IBM SkillsBuild AI 素养与行业应用',
      summary: '免费学习 AI 基础、日常办公与服务业场景中的 AI 应用。',
      provider: 'IBM SkillsBuild',
      url: 'https://skillsbuild.org/zh/university/students',
    },
    {
      key: 'ai-public',
      title: '人工智能知识全民网络公开课',
      summary: '零门槛 AI 公开课，适合生活服务从业者快速了解 AI 与行业应用。',
      provider: '上海市人力资源和社会保障局',
      url: 'https://rsj.sh.gov.cn/tsj_17090/20250910/t0035_1435458.html',
    },
  ]),
  ...industry('government', '政府与公共组织', [
    {
      key: 'ai-for-good',
      title: 'AI for Good：AI and digital transformation in government',
      summary: '免费课程，讲解 AI 如何改变政府服务、公共数据分析与数字治理。',
      provider: 'AI for Good',
      url: 'https://aiforgood.itu.int/ai-skills-coalition/ai-courses-portfolio/',
    },
    {
      key: 'ai-public',
      title: '人工智能知识全民网络公开课',
      summary: '面向公众的免费 AI 通识课，覆盖 AI 原理、行业应用与未来工作。',
      provider: '上海市人力资源和社会保障局',
      url: 'https://rsj.sh.gov.cn/tsj_17090/20250910/t0035_1435458.html',
    },
  ]),
  ...industry('other', '其他/综合', [
    {
      key: 'ibm-ai',
      title: 'IBM SkillsBuild AI 素养与行业应用',
      summary: '100% 免费的 AI 基础、提示工程、生成式 AI 与职业技能课程。',
      provider: 'IBM SkillsBuild',
      url: 'https://skillsbuild.org/zh/university/students',
    },
    {
      key: 'ai-entrepreneurship',
      title: '人工智能与创业智慧',
      summary: '适合自由职业者、创业者和综合岗位的 AI 创新应用入门。',
      provider: '国家高等教育智慧教育平台',
      url: 'https://higher.smartedu.cn/course/6a5e9ba8b44e493c768f8d49',
    },
  ]),
]
