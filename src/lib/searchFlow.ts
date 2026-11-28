import type { SearchFlowPhase } from '../types/person'

export const FLOW_STATUS: Record<Exclude<SearchFlowPhase, 'idle' | 'done'>, string> = {
  parse: '解析找人意图与人脉范围…',
  search: '在关系图谱中检索（演示）…',
  rank: '按匹配度与距离排序…',
}

export function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export async function runMockFlowSteps(
  onPhase: (phase: SearchFlowPhase, label: string) => void,
) {
  onPhase('parse', FLOW_STATUS.parse)
  await delay(520)
  onPhase('search', FLOW_STATUS.search)
  await delay(680)
  onPhase('rank', FLOW_STATUS.rank)
  await delay(480)
  onPhase('done', '')
}