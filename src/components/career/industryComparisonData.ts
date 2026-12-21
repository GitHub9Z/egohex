import { industryWage } from '@/data/industryWages'

export type IndustryRecord = {
  industryId: string
  parentId: string | null
  name: string
  path: string[]
  order: number
  months: number
  isMine: boolean
}

export type ComparisonRow = IndustryRecord & { annual: number; sector: string }
export type IndustryPoint = { months: number; annual: number; rows: ComparisonRow[] }

export function comparisonRows(industries: IndustryRecord[]): ComparisonRow[] {
  return industries.map((industry) => {
    const wage = industryWage(industry.industryId)
    if (!wage) throw new Error('缺少行业薪资口径')
    return { ...industry, ...wage }
  })
}

export function groupIndustryPoints(rows: ComparisonRow[]): IndustryPoint[] {
  const points = new Map<string, IndustryPoint>()
  for (const row of rows) {
    const key = row.months + '/' + row.annual
    const current = points.get(key)
    if (current) current.rows.push(row)
    else points.set(key, { months: row.months, annual: row.annual, rows: [row] })
  }
  return Array.from(points.values())
}

export function duration(months: number) {
  const years = Math.floor(months / 12)
  const rest = months % 12
  return (years ? years + '年' : '') + (rest ? rest + '个月' : '')
}

export const annualWan = (annual: number) => (annual / 10000).toFixed(2)
