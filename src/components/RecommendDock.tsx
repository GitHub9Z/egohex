import { useLocale } from '@/context/LocaleContext'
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
  const { m } = useLocale()

  if (!active) return null

  return (
    <section className="recommend-strip" aria-label={m.recommend.aria}>
      <RecommendPanel
        layout="strip"
        recommendSeed={recommendSeed}
        onShuffle={onShuffle}
        onSelectPerson={onSelectPerson}
      />
    </section>
  )
}