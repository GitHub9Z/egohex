import { memo, useMemo } from 'react'
import { useLocale } from '@/context/LocaleContext'
import type { DmMessage } from '@/types/messages'

function formatClock(iso: string, locale: string) {
  try {
    return new Date(iso).toLocaleTimeString(locale === 'zh' ? 'zh-CN' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function dayKey(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

const DM_STAMP_GAP_MS = 5 * 60 * 1000

function shouldShowMessageStamp(prev: DmMessage | null, curr: DmMessage, locale: string): boolean {
  if (!prev) return true
  const gap = Date.parse(curr.createdAt) - Date.parse(prev.createdAt)
  if (gap >= DM_STAMP_GAP_MS) return true
  return formatClock(prev.createdAt, locale) !== formatClock(curr.createdAt, locale)
}

function formatDaySeparator(iso: string, locale: string, labels: { today: string; yesterday: string }) {
  const d = new Date(iso)
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startThat = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const diff = (startToday.getTime() - startThat.getTime()) / 86400000
  if (diff === 0) return labels.today
  if (diff === 1) return labels.yesterday
  return d.toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    weekday: 'short',
  })
}

type TimelineProps = {
  messages: DmMessage[]
  peerName: string
  userId: string | undefined
}

// 输入草稿时无需重新渲染整段消息。
export const DmTimeline = memo(function DmTimeline({ messages, peerName, userId }: TimelineProps) {
  const { locale, m } = useLocale()
  const dm = m.messages
  const timeline = useMemo(() => {
    const items: (
      | { kind: 'day'; key: string; label: string }
      | { kind: 'msg'; msg: DmMessage; showStamp: boolean }
    )[] = []
    let lastDay = ''
    let prevMsg: DmMessage | null = null
    for (const msg of messages) {
      const dk = dayKey(msg.createdAt)
      if (dk !== lastDay) {
        lastDay = dk
        items.push({
          kind: 'day',
          key: dk,
          label: formatDaySeparator(msg.createdAt, locale, { today: dm.today, yesterday: dm.yesterday }),
        })
        prevMsg = null
      }
      items.push({
        kind: 'msg',
        msg,
        showStamp: shouldShowMessageStamp(prevMsg, msg, locale),
      })
      prevMsg = msg
    }
    return items
  }, [messages, locale, dm.today, dm.yesterday])

  return timeline.map((item) =>
    item.kind === 'day' ? (
      <DaySeparator key={item.key} label={item.label} />
    ) : (
      <Bubble
        key={item.msg.id}
        msg={item.msg}
        mine={item.msg.senderId === userId}
        peerName={peerName}
        clock={formatClock(item.msg.createdAt, locale)}
        iso={item.msg.createdAt}
        showStamp={item.showStamp}
      />
    ),
  )
})

function DaySeparator({ label }: { label: string }) {
  return (
    <div className="dm-chat__day" role="separator">
      <span>{label}</span>
    </div>
  )
}

function Bubble({
  msg,
  mine,
  peerName,
  clock,
  iso,
  showStamp,
}: {
  msg: DmMessage
  mine: boolean
  peerName: string
  clock: string
  iso: string
  showStamp: boolean
}) {
  const { m } = useLocale()
  return (
    <div className="dm-bubble-block">
      {showStamp ? (
        <p className="dm-chat__stamp">
          <time dateTime={iso}>{clock}</time>
        </p>
      ) : null}
      <div className={`dm-bubble-row${mine ? ' dm-bubble-row--mine' : ' dm-bubble-row--theirs'}`}>
        <div className={`dm-bubble${mine ? ' dm-bubble--mine' : ' dm-bubble--theirs'}`}>
          <p className="dm-bubble__text">{msg.body}</p>
          {!mine ? <span className="dm-bubble__sr-only">{peerName}</span> : null}
        </div>
      </div>
      {msg.ai ? (
        <span className={`dm-bubble__ai dm-bubble__ai--${mine ? 'mine' : 'theirs'}`}>
          {m.messages.aiGenerated}
        </span>
      ) : null}
    </div>
  )
}
