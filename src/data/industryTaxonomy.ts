/** 行业树：一级对齐国标 GB/T 4754-2017 门类，二级覆盖全部 97 个大类；AI 与软件继续细分到岗位粒度。 */
import { INDUSTRY_EXPOSURE } from './industryExposureSnapshot.js'

export type IndustryNode = {
  id: string
  name: string
  parentId: string | null
  /** AI 对该行业典型任务的可替代比例（0-100），不是岗位裁员比例 */
  replacementPct: number
  keywords: string[]
  /** GB/T 4754-2017 门类字母或大类代码；AI、岗位等国标之外的细分为空 */
  gb?: string[]
}

const n = (
  id: string,
  name: string,
  parentId: string | null,
  replacementPct: number,
  keywords: string[],
  gb?: string[],
): IndustryNode => ({ id, name, parentId, replacementPct, keywords, ...(gb ? { gb } : {}) })

export const INDUSTRY_MODEL_VERSION = 3

/** id 会写进名片、帖子和行业事件，只能新增或改名，不能删除或改 id */
export const INDUSTRIES: IndustryNode[] = [
  n('tech', '科技与互联网', null, 48, ['科技', '互联网', 'IT', '软件', '程序员', '产品经理', '技术'], ['I']),
  n('telecom', '通信与运营商', 'tech', 40, ['通信', '电信', '运营商', '中国移动', '联通', '5G', '光通信', '基站'], ['63']),
  n('internet-platform', '互联网平台', 'tech', 46, ['平台', '社区', '社交', '本地生活', 'O2O'], ['64']),
  n('software', '软件与 SaaS', 'tech', 52, ['SaaS', '软件', '企业服务', 'ERP', 'CRM', '低代码', '研发', '工程师', 'engineer', '开发'], ['65']),
  n('web-frontend', '前端开发', 'software', 58, ['前端', 'frontend', 'front-end', 'web', 'react', 'vue', 'javascript', 'typescript', '小程序', '浏览器']),
  n('web-backend', '后端开发', 'software', 46, ['后端', 'backend', 'back-end', '服务端', 'java', 'go', 'python', 'node.js', '数据库']),
  n('mobile-dev', '移动端开发', 'software', 51, ['移动端', '客户端', 'ios', 'android', 'flutter', 'react native']),
  n('fullstack', '全栈开发', 'software', 49, ['全栈', 'fullstack', 'full-stack']),
  n('qa-testing', '软件测试', 'software', 55, ['测试', '测试开发', '软件测试', '自动化测试', 'QA']),
  n('devops', '运维与 SRE', 'software', 47, ['运维', 'DevOps', 'SRE', 'Kubernetes', 'k8s', '云原生', '容器']),
  n('data-eng', '数据开发', 'software', 50, ['大数据', '数仓', '数据开发', '数据工程', 'ETL', 'Spark', 'Hadoop', 'Flink']),
  n('algorithm', '算法工程', 'software', 44, ['算法工程师', '推荐算法', '搜索算法', 'NLP', '计算机视觉']),
  n('it-services', 'IT 服务与外包', 'software', 56, ['IT 外包', '驻场', '系统集成', '信息化', 'IT 服务', '实施顾问']),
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
  n('cybersecurity', '网络安全', 'tech', 43, ['安全', '网络安全', '信息安全', '渗透测试', '风控']),
  n('gaming', '游戏与互动娱乐', 'tech', 44, ['游戏', '手游', '游戏策划', '互动娱乐', '电竞']),
  n('media', '内容与自媒体', 'tech', 67, ['自媒体', '内容创作', '短视频', '博主', 'UP主', '新媒体', '内容运营']),

  n('finance', '金融', null, 47, ['金融', '银行', '证券', '基金', '保险', '支付'], ['J']),
  n('banking', '银行', 'finance', 48, ['银行', '信贷', '零售银行', '对公业务'], ['66']),
  n('securities', '证券与资管', 'finance', 45, ['证券', '投行', '资产管理', '研究所', '基金经理'], ['67']),
  n('vc-pe', '创投与私募', 'finance', 45, ['创投', '风投', '风险投资', '私募', '私募股权', '投资经理', '投资人']),
  n('insurance', '保险', 'finance', 50, ['保险', '精算', '核保', '理赔'], ['68']),
  n('fintech', '金融科技与支付', 'finance', 53, ['金融科技', '支付', '跨境支付', '风控', '钱包'], ['69']),

  n('manufacturing', '制造业', null, 41, ['制造', '工厂', '生产', '工业', '供应链', '质量'], ['C', '41']),
  n('automotive', '汽车', 'manufacturing', 44, ['汽车', '整车', '零部件', '新能源车', '车企'], ['36']),
  n('ev', '新能源汽车', 'automotive', 40, ['新能源车', '电动车', '电池', '充电']),
  n('auto-parts', '汽车零部件', 'automotive', 42, ['零部件', '供应链', 'Tier1', '底盘']),
  n('auto-aftermarket', '汽车后市场', 'automotive', 47, ['后市场', '维修', '二手车', '汽车服务']),
  n('electronics', '电子制造', 'manufacturing', 45, ['电子', 'PCB', '消费电子', '电子元器件', '手机制造'], ['39']),
  n('semiconductor', '半导体与集成电路', 'electronics', 42, ['半导体', '集成电路', '晶圆', '封测', 'IC 设计', '芯片设计', '光刻']),
  n('machinery', '机械装备', 'manufacturing', 37, ['机械', '装备', '自动化', '工业设备', '机床', '设备维修'], ['34', '35', '43']),
  n('electrical', '电气设备与家电', 'manufacturing', 38, ['电气', '家电', '电机', '储能设备', '光伏组件', '线缆', '照明'], ['38']),
  n('transport-equipment', '航空航天、船舶与轨交装备', 'manufacturing', 35, ['航空航天', '飞机制造', '航天', '卫星', '造船', '船舶', '轨道交通装备', '无人机'], ['37']),
  n('instruments', '仪器仪表', 'manufacturing', 40, ['仪器仪表', '传感器', '测量仪器', '检测设备'], ['40']),
  n('chemical', '化工与材料', 'manufacturing', 34, ['化工', '材料', '新材料', '涂料', '塑料', '橡胶'], ['26', '28', '29']),
  n('metals', '钢铁与有色金属', 'manufacturing', 30, ['钢铁', '有色金属', '冶金', '冶炼', '铝业', '铜业', '金属制品'], ['31', '32', '33']),
  n('building-materials', '建材', 'manufacturing', 30, ['建材', '水泥', '玻璃', '陶瓷', '石材'], ['30']),
  n('food-mfg', '食品饮料制造', 'manufacturing', 33, ['食品加工', '食品厂', '饮料', '白酒', '啤酒', '乳制品', '烟草', '调味品'], ['13', '14', '15', '16']),
  n('textile', '纺织服装', 'manufacturing', 40, ['纺织', '服装厂', '面料', '鞋帽', '皮革'], ['17', '18', '19']),
  n('wood-furniture', '家具与木材', 'manufacturing', 32, ['家具', '木材', '定制家居', '板材', '木业'], ['20', '21']),
  n('paper-printing', '造纸与印刷', 'manufacturing', 34, ['造纸', '印刷', '包装印刷', '纸品', '纸箱'], ['22', '23']),
  n('culture-goods', '文体用品与玩具', 'manufacturing', 38, ['文具', '玩具', '体育用品', '乐器', '工艺品', '潮玩'], ['24']),

  n('consumer', '消费与零售', null, 46, ['消费', '零售', '品牌', '门店', '电商运营'], ['F']),
  n('ecommerce', '电商', 'consumer', 57, ['电商', '直播带货', '跨境电商', '店铺运营', '淘宝', '拼多多', '抖音电商'], ['5292']),
  n('retail', '零售与门店', 'consumer', 45, ['零售', '门店', '超市', '便利店', '商场', '店长', '导购', '连锁店'], ['52']),
  n('wholesale', '批发与分销', 'consumer', 44, ['批发', '分销', '经销商', '渠道', '代理商', '贸易公司'], ['51']),
  n('crossborder', '跨境贸易', 'consumer', 45, ['跨境', '外贸', '出海', '国际贸易', '亚马逊']),
  n('cpg', '快消与品牌', 'consumer', 49, ['快消', '品牌', '日化', '食品饮料', '市场部']),
  n('beauty', '美妆个护', 'consumer', 44, ['美妆', '护肤', '个护', '香水']),
  n('apparel', '服饰时尚', 'consumer', 42, ['服饰', '时尚', '服装', '鞋包']),

  n('healthcare', '医疗健康', null, 35, ['医疗', '健康', '医院', '医生', '医药', '生物'], ['Q']),
  n('hospital', '医院与临床', 'healthcare', 27, ['医院', '临床', '护理', '医生', '诊疗'], ['84']),
  n('clinic', '诊所与专科', 'healthcare', 33, ['诊所', '口腔', '牙科', '医美', '眼科', '体检中心', '中医馆']),
  n('public-health', '疾控与公共卫生', 'healthcare', 30, ['疾控', '公共卫生', '防疫', '卫生监督']),
  n('mental-health', '心理咨询', 'healthcare', 36, ['心理咨询', '心理咨询师', '心理健康', '心理治疗']),
  n('social-work', '养老与社会工作', 'healthcare', 28, ['养老', '养老院', '护工', '社工', '康养', '残障服务', '社会工作'], ['85']),
  n('pharma', '医药与生物科技', 'healthcare', 33, ['医药', '制药', '生物科技', '临床试验', 'CRO'], ['27']),
  n('medical-device', '医疗器械', 'healthcare', 31, ['医疗器械', '设备', '影像', '耗材']),
  n('digital-health', '数字健康', 'healthcare', 48, ['数字健康', '互联网医疗', '健康管理', '可穿戴']),

  n('education', '教育与培训', null, 55, ['教育', '培训', '老师', '课程', '学习'], ['P', '83']),
  n('preschool', '学前教育', 'education', 40, ['幼儿园', '学前', '早教', '托育', '幼师', '儿童']),
  n('k12', 'K12 教育', 'education', 58, ['K12', '中小学', '课外辅导', '素质教育']),
  n('higher-ed', '高等教育', 'education', 43, ['高校', '大学', '科研', '教授']),
  n('vocational', '职业教育', 'education', 55, ['职业教育', '技能培训', '考证', '就业培训']),
  n('edtech', '教育科技', 'education', 61, ['教育科技', '学习平台', '题库', 'AI 教育']),

  n('professional', '商务与专业服务', null, 52, ['咨询', '律师', '会计', '人力', '广告', '商务服务'], ['L', '72']),
  n('consulting', '咨询与研究', 'professional', 55, ['咨询', '战略', '行研', '研究', '分析师']),
  n('legal', '法律与合规', 'professional', 47, ['法律', '律师', '法务', '合规', '知识产权']),
  n('accounting', '会计与审计', 'professional', 56, ['会计', '审计', '财务', '税务']),
  n('hr', '人力资源', 'professional', 51, ['HR', '人力资源', '招聘', '组织发展', '猎头']),
  n('advertising', '广告与创意', 'professional', 66, ['广告', '创意', '文案', '广告设计', '品牌策划']),
  n('exhibition', '会展与活动', 'professional', 42, ['会展', '展会', '活动策划', '会议服务', '活动执行']),
  n('leasing', '租赁', 'professional', 40, ['租赁', '租车', '设备租赁', '汽车租赁'], ['71']),
  n('security-guard', '安保服务', 'professional', 35, ['保安', '安保', '押运', '安防服务']),

  n('research', '科研与技术服务', null, 45, ['科研', '技术服务', '研究院', '实验室', '检测'], ['M']),
  n('rnd', '科学研究', 'research', 42, ['科研', '研究所', '研究院', '实验室', '研究员', '博士后'], ['73']),
  n('engineering-services', '工程设计与检测认证', 'research', 44, ['建筑设计', '工程设计', '勘察', '测绘', '检测认证', '质检', '造价', '监理', '环评'], ['74']),
  n('design', '设计服务', 'research', 60, ['平面设计', '工业设计', '室内设计', '视觉设计', 'UI 设计', '交互设计', '设计工作室']),
  n('tech-transfer', '科技推广与知识产权', 'research', 50, ['技术转移', '知识产权', '专利', '孵化器', '科技服务'], ['75']),

  n('culture', '文化、体育与娱乐', null, 45, ['文化', '体育', '娱乐', '演出', '艺术'], ['R']),
  n('press-publishing', '新闻与出版', 'culture', 62, ['记者', '编辑', '出版', '报社', '杂志', '图书', '新闻'], ['86']),
  n('film-tv', '影视与音乐', 'culture', 55, ['影视', '电影', '电视剧', '综艺', '电视台', '广播', '制片', '导演', '后期剪辑', '音乐', '唱片'], ['87']),
  n('arts', '文化艺术', 'culture', 40, ['艺术', '画家', '美术', '剧团', '演员', '博物馆', '图书馆', '非遗'], ['88']),
  n('sports', '体育与健身', 'culture', 28, ['体育', '健身', '健身教练', '运动员', '赛事', '俱乐部', '瑜伽'], ['89']),
  n('entertainment', '休闲娱乐', 'culture', 30, ['KTV', '剧本杀', '密室', '游乐园', '主题公园', '彩票'], ['90']),

  n('travel', '餐饮、酒店与旅游', null, 38, ['文旅', '旅游', '酒店', '餐饮', '景区'], ['H']),
  n('food', '餐饮', 'travel', 40, ['餐饮', '餐厅', '连锁餐饮', '厨师', '外卖', '茶饮', '咖啡'], ['62']),
  n('hotel', '酒店与民宿', 'travel', 35, ['酒店', '民宿', '住宿', '公寓', '酒店管理'], ['61']),
  n('tourism', '旅游与在线旅行', 'travel', 45, ['旅游', '旅行社', '在线旅游', '携程', '景区', '导游', '定制游']),

  n('logistics', '交通运输与物流', null, 43, ['物流', '运输', '交通'], ['G', '57']),
  n('express', '快递与即时配送', 'logistics', 35, ['快递', '邮政', '配送', '同城配送', '骑手', '末端配送'], ['60']),
  n('warehousing', '仓储与供应链', 'logistics', 38, ['仓储', '仓库', '供应链', '采购', 'WMS', '装卸'], ['59']),
  n('freight-forwarding', '货代与国际物流', 'logistics', 46, ['货代', '国际物流', '报关', '多式联运', '清关'], ['58']),
  n('road-transport', '道路运输与出行', 'logistics', 36, ['公路运输', '货运', '卡车', '司机', '网约车', '出租车', '公交', '地铁', '客运'], ['54']),
  n('rail', '铁路运输', 'logistics', 30, ['铁路', '高铁', '动车', '列车', '国铁'], ['53']),
  n('aviation', '航空与机场', 'logistics', 34, ['航空公司', '机场', '民航', '飞行员', '空乘', '空管'], ['56']),
  n('shipping', '航运与港口', 'logistics', 32, ['航运', '港口', '海运', '码头', '船员', '船公司'], ['55']),

  n('construction', '建筑业', null, 30, ['建筑', '建筑工程', '施工', '工地', '项目部'], ['E']),
  n('building-construction', '房屋建筑与施工', 'construction', 30, ['施工', '总包', '建筑工程', '施工员', '房建'], ['47']),
  n('civil-engineering', '基建与土木工程', 'construction', 28, ['基建', '土木', '路桥', '隧道', '市政工程', '水利工程'], ['48']),
  n('building-install', '建筑安装', 'construction', 30, ['机电安装', '暖通', '给排水', '消防工程', '弱电'], ['49']),
  n('decoration', '装修与装饰', 'construction', 32, ['装修', '家装', '工装', '软装', '装饰公司'], ['50']),

  n('realestate', '房地产', null, 29, ['房产', '房地产', '地产', '楼盘'], ['K', '70']),
  n('property-dev', '房地产开发', 'realestate', 32, ['开发商', '地产开发', '房企', '投拓', '营销策划']),
  n('property-mgmt', '物业管理', 'realestate', 30, ['物业', '物业管理', '物业服务']),
  n('property-agency', '房产经纪', 'realestate', 40, ['房产中介', '房产经纪', '经纪人', '链家', '贝壳', '租房']),

  n('energy', '能源与公用事业', null, 30, ['能源', '电力', '光伏', '储能', '石油', '碳中和'], ['D']),
  n('power', '电力与电网', 'energy', 27, ['电力', '电网', '发电', '输配电'], ['44']),
  n('renewables', '新能源', 'energy', 29, ['光伏', '风电', '储能', '氢能', '新能源']),
  n('oil-gas', '石油天然气', 'energy', 28, ['石油', '天然气', '油气', '炼化'], ['07', '25']),
  n('coal', '煤炭', 'energy', 25, ['煤炭', '煤矿', '洗煤', '焦煤'], ['06']),
  n('gas-heat', '燃气与供热', 'energy', 30, ['燃气', '供热', '供暖', '城市燃气'], ['45']),
  n('water-utility', '供水与水务', 'energy', 28, ['供水', '水务', '自来水', '水厂'], ['46']),

  n('mining', '矿产开采', null, 26, ['采矿', '矿山', '矿业', '选矿'], ['B', '11']),
  n('metal-mining', '金属矿', 'mining', 26, ['铁矿', '金属矿', '稀土', '金矿', '铜矿'], ['08', '09']),
  n('nonmetal-mining', '非金属矿与砂石', 'mining', 25, ['砂石', '石灰石', '非金属矿', '采石'], ['10', '12']),

  n('agriculture', '农林牧渔', null, 32, ['农业', '农村', '农场', '种植', '养殖', '农产品'], ['A']),
  n('farming', '种植业', 'agriculture', 30, ['种植', '农场', '果园', '蔬菜', '粮食', '茶园'], ['01']),
  n('forestry', '林业', 'agriculture', 28, ['林业', '林场', '苗木', '造林'], ['02']),
  n('livestock', '畜牧养殖', 'agriculture', 30, ['畜牧', '养猪', '养鸡', '养牛', '牧场'], ['03']),
  n('fishery', '渔业', 'agriculture', 28, ['渔业', '水产', '捕捞', '水产养殖'], ['04']),
  n('agri-service', '农业服务与农技', 'agriculture', 32, ['农技', '农机', '植保', '农业服务', '智慧农业'], ['05']),

  n('environment', '环保与公共设施', null, 32, ['环保', '环境', '市政', '公共设施'], ['N', '79']),
  n('eco-environment', '环保与生态治理', 'environment', 32, ['环保', '环境治理', '污水处理', '固废', '垃圾处理', '环境工程', '再生资源', '回收'], ['77', '42']),
  n('water-conservancy', '水利管理', 'environment', 28, ['水利', '水库', '防汛', '河道'], ['76']),
  n('public-facilities', '市政与园林', 'environment', 30, ['市政', '园林', '绿化', '环卫', '公园', '城市管理'], ['78']),

  n('life-services', '生活服务', null, 34, ['生活服务', '家政', '维修', '美容美发', '宠物'], ['O']),
  n('home-services', '家政服务', 'life-services', 30, ['家政', '保洁', '月嫂', '育婴', '保姆', '搬家', '婚庆', '洗衣'], ['80']),
  n('salon', '美容美发', 'life-services', 34, ['美发', '理发', '美甲', '美容院', '发型师', '美容师']),
  n('repair', '维修服务', 'life-services', 32, ['家电维修', '手机维修', '上门维修', '维修师傅'], ['81']),
  n('pet', '宠物服务', 'life-services', 34, ['宠物', '宠物店', '宠物医院', '宠物美容', '兽医'], ['82']),

  n('government', '政府与公共组织', null, 25, ['政府', '公共事业', '政务', '公共管理', '体制内'], ['S', 'T']),
  n('civil-service', '党政机关', 'government', 25, ['公务员', '机关', '事业单位', '街道办', '政府部门'], ['91', '92', '93']),
  n('public-security-justice', '公检法', 'government', 24, ['警察', '公安', '法院', '检察院', '法官', '检察官', '辅警']),
  n('social-security', '社会保障', 'government', 28, ['社保', '医保', '社会保障', '人社'], ['94']),
  n('community', '社区与基层', 'government', 26, ['社区', '居委会', '村委会', '基层', '网格员'], ['96']),
  n('ngo', '公益与社会组织', 'government', 30, ['公益', '基金会', '协会', '商会', '社会组织', '慈善', '非政府组织', '国际组织'], ['95', '97']),

  n('other', '其他/综合', null, 42, ['其他', '综合', '自由职业', '创业者']),
]

const BY_ID = new Map(INDUSTRIES.map((i) => [i.id, i]))

const CHILDREN = new Map<string, string[]>()
for (const node of INDUSTRIES) {
  if (!node.parentId) continue
  const list = CHILDREN.get(node.parentId)
  if (list) list.push(node.id)
  else CHILDREN.set(node.parentId, [node.id])
}

export function industryNode(id: string | null | undefined): IndustryNode | null {
  return id ? BY_ID.get(id) ?? null : null
}

/** 自身 + 全部子孙行业 id（广度优先）；父行业时间轴/寿命上卷用 */
export function industrySubtreeIds(id: string | null | undefined): string[] {
  if (!id || !BY_ID.has(id)) return []
  const out = [id]
  for (let i = 0; i < out.length; i++) {
    const kids = CHILDREN.get(out[i]!)
    if (kids?.length) out.push(...kids)
  }
  return out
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

/** 从根到自身的行业 id 路径 */
export function industryIdPath(id: string | null | undefined): string[] {
  const out: string[] = []
  let cur = industryNode(id)
  while (cur) {
    out.unshift(cur.id)
    cur = cur.parentId ? industryNode(cur.parentId) : null
  }
  return out
}

/** 同一条祖先链上（含自身）视为相关，用于事件行业纠偏 */
export function industriesRelated(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  if (a === b) return true
  const pathA = industryIdPath(a)
  const pathB = industryIdPath(b)
  return pathA.includes(b) || pathB.includes(a)
}

/**
 * 子孙事件作用于祖先行业寿命时的权重。
 * 自身 1；每深一层 ×0.15（子 0.15、孙 0.0225…），再配合子孙贡献封顶，避免父行业被拖垮。
 */
export function industryRollupWeight(viewerIndustryId: string, eventIndustryId: string): number {
  if (!viewerIndustryId || !eventIndustryId) return 0
  if (viewerIndustryId === eventIndustryId) return 1
  const path = industryIdPath(eventIndustryId)
  const at = path.indexOf(viewerIndustryId)
  if (at < 0) return 0
  const depth = path.length - 1 - at
  if (depth <= 0) return 1
  return Math.pow(0.15, depth)
}

/** 与职业体检一致的行业暴露→分数权重（用于基准寿命） */
const INDUSTRY_BASELINE_SCORE_WEIGHT = 9.4
const INDUSTRY_BASELINE_SCORE = 280

/**
 * AI 暴露度和落地时间不是一回事：监管/信任成本高的行业额外加落地滞后。
 */
const ADOPTION_LAG_MONTHS: Record<string, number> = {
  banking: 48,
  finance: 42,
  securities: 42,
  insurance: 36,
  fintech: 30,
  healthcare: 36,
  hospital: 36,
  pharma: 30,
  'medical-device': 30,
  government: 54,
  'civil-service': 54,
  'public-security-justice': 54,
  'social-security': 54,
  community: 54,
  clinic: 36,
  'public-health': 36,
  'social-work': 30,
  'vc-pe': 42,
  legal: 36,
  education: 30,
  preschool: 30,
}

function clampBaseline(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

function industryBaseScore(replacementPct: number): number {
  return INDUSTRY_BASELINE_SCORE + (100 - replacementPct) * INDUSTRY_BASELINE_SCORE_WEIGHT
}

function monthsFromIndustryScore(score: number): number {
  return Math.round(clampBaseline(6 + Math.pow(clampBaseline(score, 100, 980) / 1000, 1.58) * 100, 3, 120))
}

export function industryAdoptionLagMonths(industryId?: string): number {
  return industryId ? ADOPTION_LAG_MONTHS[industryId] ?? 0 : 0
}

/** 行业基准寿命（月）：不含事件修正，用作百分比上卷的分母 */
export function industryBaselineMonths(industryId: string): number {
  const replacementPct = replacementForIndustry(industryId)
  return Math.min(
    120,
    monthsFromIndustryScore(industryBaseScore(replacementPct)) + industryAdoptionLagMonths(industryId),
  )
}

/**
 * 事件对「当前查看行业」的有效寿命冲击（月）。
 * - 自身行业：绝对 impactMonths
 * - 子孙行业：先算子行业相对基准的 %，再 × 深度衰减，最后乘父行业基准
 */
export function eventImpactForViewer(
  viewerIndustryId: string,
  eventIndustryId: string,
  impactMonths: number,
): number {
  if (!impactMonths || !viewerIndustryId || !eventIndustryId) return 0
  if (viewerIndustryId === eventIndustryId) return impactMonths
  const weight = industryRollupWeight(viewerIndustryId, eventIndustryId)
  if (!weight) return 0
  const childBase = industryBaselineMonths(eventIndustryId)
  const viewerBase = industryBaselineMonths(viewerIndustryId)
  if (childBase <= 0 || viewerBase <= 0) return 0
  return viewerBase * (impactMonths / childBase) * weight
}

export function industryLabel(id: string | null | undefined): string {
  return industryPath(id).join(' / ') || '未识别行业'
}

export function isIndustryId(value: unknown): value is string {
  return typeof value === 'string' && BY_ID.has(value)
}

export type RankedIndustry = { id: string; similarity: number }

/** 发帖向量多行业：绝对阈值、相对榜首差距、最多条数 */
export const POST_INDUSTRY_MIN_SIM = 0.46
export const POST_INDUSTRY_REL_GAP = 0.07
export const POST_INDUSTRY_MAX = 3

/**
 * 从相似度排序里挑多个行业：去掉 other、去掉已被更具体子孙覆盖的祖先，
 * 只保留接近榜首的若干条。
 */
export function pickIndustryHits(
  ranked: RankedIndustry[],
  options?: { minSim?: number; relGap?: number; max?: number },
): RankedIndustry[] {
  const minSim = options?.minSim ?? POST_INDUSTRY_MIN_SIM
  const relGap = options?.relGap ?? POST_INDUSTRY_REL_GAP
  const max = options?.max ?? POST_INDUSTRY_MAX
  const top = ranked.find((row) => row.id !== 'other' && row.similarity >= minSim)
  if (!top) return []
  const floor = Math.max(minSim, top.similarity - relGap)
  const pool = ranked.filter((row) => row.id !== 'other' && row.similarity >= floor)
  const picked: RankedIndustry[] = []
  for (const row of pool) {
    if (picked.some((p) => industriesRelated(p.id, row.id))) {
      const ancestorIdx = picked.findIndex(
        (p) => industryIdPath(row.id).includes(p.id) && p.id !== row.id,
      )
      if (ancestorIdx >= 0 && industryIdPath(row.id).length > industryIdPath(picked[ancestorIdx]!.id).length) {
        picked[ancestorIdx] = row
      }
      continue
    }
    picked.push(row)
    if (picked.length >= max) break
  }
  return picked.sort((a, b) => b.similarity - a.similarity)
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
