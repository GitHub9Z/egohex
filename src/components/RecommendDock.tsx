import { useLocale } from '@/context/LocaleContext'
import type { Person } from '@/types/person'
import { RecommendStripSkeleton } from '@/components/home/HomeSkeletons'
import { RecommendPanel } from './RecommendPanel'
import './RecommendDock.css'

type RecommendDockProps = {
  active: boolean
  loading?: boolean
  people: Person[]
  onSelectPerson: (personId: string) => void
  recommendSeed: string
  onShuffle: () => void
}

export function RecommendDock({
  active,
  loading = false,
  people,
  onSelectPerson,
  recommendSeed,
  onShuffle,
}: RecommendDockProps) {
  const { m } = useLocale()

  if (!active) return null

  if (loading) {
    return (
      <section className="recommend-strip" aria-busy="true" aria-label={m.recommend.aria}>
        <RecommendStripSkeleton />
      </section>
    )
  }

  if (people.length === 0) return null

  return (
    <section className="recommend-strip" aria-label={m.recommend.aria}>
      <RecommendPanel
        layout="strip"
        people={people}
        recommendSeed={recommendSeed}
        onShuffle={onShuffle}
        onSelectPerson={onSelectPerson}
      />
    </section>
  )
}
