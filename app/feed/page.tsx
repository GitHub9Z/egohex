import { Suspense } from 'react'
import { FeedPage } from '@/components/social/FeedPage'

export const metadata = { title: '动态 · EgoHex' }

export default function Page() {
  return (
    <Suspense>
      <FeedPage />
    </Suspense>
  )
}


export const dynamic = 'force-dynamic'
