'use client'

import { useSearchParams } from 'next/navigation'
import { StarlingLab } from '@/components/star-beast/StarlingLab'
import { PageShell } from '@/components/social/PageShell'

export default function PetPreview() {
  const params = useSearchParams()
  const play = params.get('play')
  return (
    <PageShell title="小喷友体验" backFallback="/me/pet">
      <StarlingLab
        openTasks={!play && params.get('tab') === 'tasks'}
        openAtlas={!play && params.get('tab') === 'atlas'}
        openRun={play === 'run' || play === 'garage'}
        openGarage={play === 'garage'}
      />
    </PageShell>
  )
}
