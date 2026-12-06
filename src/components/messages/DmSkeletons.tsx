import { Skeleton } from '@/components/ui/Skeleton'
import './DmSkeletons.css'

export function DmInboxSkeleton() {
  return (
    <ul className="dm-skel-inbox" aria-hidden>
      {Array.from({ length: 5 }, (_, i) => (
        <li key={i} className="dm-skel-inbox__row">
          <Skeleton round className="dm-skel-inbox__avatar" />
          <div className="dm-skel-inbox__body">
            <Skeleton className="dm-skel-inbox__name" />
            <Skeleton className="dm-skel-inbox__preview" />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function DmThreadSkeleton() {
  return (
    <div className="dm-skel-thread" aria-hidden>
      <div className="dm-skel-thread__row dm-skel-thread__row--theirs">
        <Skeleton round className="dm-skel-thread__avatar" />
        <Skeleton className="dm-skel-thread__bubble dm-skel-thread__bubble--wide" />
      </div>
      <div className="dm-skel-thread__row dm-skel-thread__row--mine">
        <Skeleton className="dm-skel-thread__bubble" />
      </div>
      <div className="dm-skel-thread__row dm-skel-thread__row--theirs">
        <Skeleton round className="dm-skel-thread__avatar" />
        <Skeleton className="dm-skel-thread__bubble dm-skel-thread__bubble--mid" />
      </div>
    </div>
  )
}

export function DmChatHeadSkeleton({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className="dm-skel-head dm-skel-head--nav" aria-hidden>
        <Skeleton className="dm-skel-head__name dm-skel-head__name--nav" />
      </div>
    )
  }
  return (
    <div className="dm-skel-head" aria-hidden>
      <Skeleton round className="dm-skel-head__avatar" />
      <div className="dm-skel-head__text">
        <Skeleton className="dm-skel-head__name" />
        <Skeleton className="dm-skel-head__role" />
      </div>
    </div>
  )
}