import type { SearchFlowPhase } from '../types/person'
import type { AppMessages } from '@/i18n'

export function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export async function runMockFlowSteps(
  onPhase: (phase: SearchFlowPhase, label: string) => void,
  flow: AppMessages['search']['flow'],
) {
  onPhase('parse', flow.parse)
  await delay(520)
  onPhase('search', flow.search)
  await delay(680)
  onPhase('rank', flow.rank)
  await delay(480)
  onPhase('done', '')
}