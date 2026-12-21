import { industryIdPath, industryNode } from './industryTaxonomy'

/** 国家统计局表 2，2025 年全国城镇非私营单位就业人员税前年平均工资，单位为元。 */
export const WAGE_SOURCE = 'https://www.stats.gov.cn/sj/zxfb/202605/t20260515_1963707.html'

// GB/T 4754-2017 门类、该门类最后一个两位大类代码、统计名称、年平均工资。
const sectors = [
  ['A', 5, '农、林、牧、渔业', 74424],
  ['B', 12, '采矿业', 143361],
  ['C', 43, '制造业', 113594],
  ['D', 46, '电力、热力、燃气及水生产和供应业', 160897],
  ['E', 50, '建筑业', 92036],
  ['F', 52, '批发和零售业', 135749],
  ['G', 60, '交通运输、仓储和邮政业', 133981],
  ['H', 62, '住宿和餐饮业', 62461],
  ['I', 65, '信息传输、软件和信息技术服务业', 248752],
  ['J', 69, '金融业', 211164],
  ['K', 70, '房地产业', 89679],
  ['L', 72, '租赁和商务服务业', 110162],
  ['M', 75, '科学研究和技术服务业', 182064],
  ['N', 79, '水利、环境和公共设施管理业', 70172],
  ['O', 82, '居民服务、修理和其他服务业', 70226],
  ['P', 83, '教育', 133539],
  ['Q', 85, '卫生和社会工作', 146266],
  ['R', 90, '文化、体育和娱乐业', 129447],
  ['S', 96, '公共管理、社会保障和社会组织', 119465],
] as const

/** 优先使用自身的首个国标代码（如医药制造 27），无代码时沿树向上查找。 */
export function industryWage(industryId: string) {
  if (industryId === 'other') return { sector: '全国各行业合计', annual: 129441 }
  for (const id of industryIdPath(industryId).reverse()) {
    const code = industryNode(id)?.gb?.[0]
    if (!code) continue
    const major = Number(code.slice(0, 2))
    const row = sectors.find(([letter, end]) => code === letter || (major > 0 && major <= end))
    if (row) return { sector: row[2], annual: row[3] }
  }
  return null
}
