import { RecommendPanel } from './RecommendPanel'
import './RecommendDock.css'

type RecommendDockProps = {
  active: boolean
  onSelectPerson: (personId: string) => void
  recommendSeed: string
  onShuffle: () => void
}

export function RecommendDock({
  active,
  onSelectPerson,
  recommendSeed,
  onShuffle,
}: RecommendDockProps) {
  if (!active) return null

  return (
    <section className="recommend-strip" aria-label="可能认识">
      <RecommendPanel
        layout="strip"
        recommendSeed={recommendSeed}
        onShuffle={onShuffle}
        onSelectPerson={onSelectPerson}
      />
    </section>
  )
}