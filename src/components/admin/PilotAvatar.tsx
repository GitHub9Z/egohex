import { useState } from 'react'
import { UserRound } from 'lucide-react'

export function PilotAvatar({ url }: { url?: string }) {
  const [failed, setFailed] = useState('')
  if (!url || failed === url)
    return (
      <span className="ops-initial" aria-hidden>
        <UserRound size={17} />
      </span>
    )
  return (
    // Platform CDN URLs can have signed query parameters. Load them without proxying or caching them in Next.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="ops-initial"
      src={url}
      alt=""
      referrerPolicy="no-referrer"
      loading="lazy"
      width={34}
      height={34}
      onError={() => setFailed(url)}
    />
  )
}
