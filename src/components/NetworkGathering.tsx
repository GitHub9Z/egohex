'use client'
import { useRef, useState } from 'react'
import { Copy, RefreshCw, Sparkles, X } from 'lucide-react'
import { api } from '@/api/http'
import type { GatheringResult } from '@/types/gathering'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { copyText } from '@/lib/clipboard'
import './NetworkGathering.css'

export function NetworkGathering({
  userId,
  select,
  invite,
}: {
  userId: string
  select: (id: string) => void
  invite: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [data, setData] = useState<GatheringResult>()
  const [index, setIndex] = useState(0)
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState('')
  useBodyScrollLock(open)
  const group = data?.groups[index]
  const text =
    group &&
    '想约大家一起聊聊「' +
      group.title +
      '」。' +
      group.topic +
      ' 这周有空一起' +
      (group.kind === '饭局' ? '吃个饭' : '聊半小时') +
      '吗？'
  async function generate() {
    if (!dialog.current?.open) dialog.current?.showModal()
    setOpen(true)
    if (pending) return
    setPending(true)
    setMessage('')
    setCopied('')
    try {
      const result = await api<GatheringResult>('/api/network/gatherings', { body: { userId } })
      setData(result)
      setIndex(0)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '分析失败，请重试')
    } finally {
      setPending(false)
    }
  }
  return (
    <>
      <button className="gather-start" type="button" onClick={generate}>
        <Sparkles size={16} />
        AI 一键组局
      </button>
      <dialog ref={dialog} className="gather-dialog" aria-label="AI 一键组局" onClose={() => setOpen(false)}>
        <header>
          <strong>
            <Sparkles size={19} />
            AI 一键组局
          </strong>
          <button onClick={() => dialog.current?.close()} aria-label="关闭">
            <X size={20} />
          </button>
        </header>
        <section>
          {pending ? (
            <p role="status">正在分析直接好友的行业和同城关系…</p>
          ) : message ? (
            <p role="alert">{message}</p>
          ) : group && data && text ? (
            <>
              <small>
                {data.source === 'ai' ? 'AI 推荐' : '按职业搭配'} · {data.total} 位直接好友 · 仅生成建议
              </small>
              <nav aria-label="组局类型">
                {data.groups.map((g, i) => (
                  <button
                    key={g.kind}
                    aria-pressed={i === index}
                    onClick={() => {
                      setIndex(i)
                      setCopied('')
                    }}
                  >
                    {g.kind}
                  </button>
                ))}
              </nav>
              <h2>{group.title}</h2>
              <p>{group.why}</p>
              {group.members.map((m) => (
                <button
                  key={m.id}
                  className="gather-member"
                  onClick={() => {
                    dialog.current?.close()
                    select(m.id)
                  }}
                >
                  <span>
                    {m.name}
                    <small>{m.industry}</small>
                  </span>
                  <span>{m.role}</span>
                </button>
              ))}
              <div className="gather-invite">
                <b>邀约草稿</b>
                <p>{text}</p>
              </div>
            </>
          ) : (
            <>
              <h2>先认识两位好友</h2>
              <p>当前有 {data?.total ?? 0} 位可组局的直接好友。再邀请朋友加入，就能一起组局。</p>
            </>
          )}
        </section>
        {!pending && (
          <footer>
            <button onClick={generate}>
              <RefreshCw size={15} />
              {message ? '重试' : '换一组'}
            </button>
            {group && text && !message ? (
              <button
                onClick={async () => {
                  try {
                    await copyText(text)
                    setCopied('已复制')
                  } catch {
                    setCopied('请长按文案复制')
                  }
                }}
              >
                <Copy size={15} />
                {copied || '复制邀约'}
              </button>
            ) : (
              !message && (
                <button
                  onClick={() => {
                    dialog.current?.close()
                    invite()
                  }}
                >
                  邀请好友
                </button>
              )
            )}
          </footer>
        )}
      </dialog>
    </>
  )
}
