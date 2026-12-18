'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Loader2, X } from 'lucide-react'
import { addFindMatches } from '@/api/social'
import { fetchNetworkPeople } from '@/api/network'
import { AvatarImage } from '@/components/AvatarImage'
import { useAuth } from '@/context/AuthContext'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useToast } from '@/components/Toast'
import { defaultAvatar } from '@/lib/defaultAvatar'
import { bioFirstLine } from '@/lib/bioDisplay'
import type { Person } from '@/types/person'
import './FindPeoplePicker.css'

type Props = {
  postId: string
  open: boolean
  existingIds: string[]
  onClose: () => void
  onAdded: () => void
}

export function FindPeoplePicker({ postId, open, existingIds, onClose, onAdded }: Props) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [people, setPeople] = useState<Person[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const existing = useMemo(() => new Set(existingIds), [existingIds])

  useBodyScrollLock(open)
  useEscapeKey(open && !busy, onClose)

  useEffect(() => {
    if (!open || !user) return
    setSelected(new Set())
    setLoading(true)
    void fetchNetworkPeople()
      .then((list) => {
        const self: Person = {
          id: user.id,
          name: user.displayName,
          bio: '以自己身份报名',
          image: defaultAvatar(`${user.id}-${user.displayName}`),
          source: 'local',
        }
        setPeople([self, ...list.filter((person) => person.id !== user.id)])
      })
      .catch((e) => toast(e instanceof Error ? e.message : '人脉加载失败'))
      .finally(() => setLoading(false))
  }, [open, user, toast])

  if (!open || typeof document === 'undefined') return null

  const toggle = (id: string) => {
    if (existing.has(id)) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const submit = async () => {
    if (!selected.size || busy) return
    setBusy(true)
    try {
      const { added } = await addFindMatches(postId, [...selected])
      if (!added.length) toast('已经在报名名单里了')
      else toast(added.includes(user?.id ?? '') ? '已报名，发帖人会收到通知' : '已推荐给发帖人')
      onAdded()
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : '提交失败')
    } finally {
      setBusy(false)
    }
  }

  const onlySelf = selected.size === 1 && Boolean(user && selected.has(user.id))

  return createPortal(
    <div className="find-picker__backdrop" onMouseDown={onClose}>
      <section
        className="find-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="find-picker-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="find-picker__head">
          <div>
            <h2 id="find-picker-title">报名或引荐</h2>
            <p>选择自己报名，或从人脉中引荐合适的人</p>
          </div>
          <button type="button" className="find-picker__close" aria-label="关闭" onClick={onClose} disabled={busy}>
            <X size={18} aria-hidden />
          </button>
        </header>

        <div className="find-picker__list">
          {loading ? (
            <p className="find-picker__state"><Loader2 size={16} className="feed-pull__spin" aria-hidden /> 加载人脉…</p>
          ) : people.length ? (
            people.map((person) => {
              const isSelf = person.id === user?.id
              const already = existing.has(person.id)
              const active = selected.has(person.id)
              return (
                <button
                  key={person.id}
                  type="button"
                  className={`find-picker__person${active ? ' is-selected' : ''}${already ? ' is-existing' : ''}`}
                  onClick={() => toggle(person.id)}
                  disabled={already || busy}
                >
                  <AvatarImage src={person.image} alt="" className="find-picker__avatar" />
                  <span className="find-picker__copy">
                    <span className="find-picker__name">
                      {person.name}
                      {isSelf ? <em>我</em> : null}
                    </span>
                    <span className="find-picker__role">{person.bio ? bioFirstLine(person.bio) : '人脉'}</span>
                  </span>
                  {already ? <span className="find-picker__existing">已加入</span> : (
                    <span className="find-picker__check" aria-hidden>{active ? <Check size={15} /> : null}</span>
                  )}
                </button>
              )
            })
          ) : (
            <p className="find-picker__state">还没有可引荐的人脉</p>
          )}
        </div>

        <footer className="find-picker__foot">
          <span>{selected.size ? `已选 ${selected.size} 人` : '可多选'}</span>
          <div>
            <button type="button" className="find-picker__cancel" onClick={onClose} disabled={busy}>取消</button>
            <button type="button" className="find-picker__submit" onClick={() => void submit()} disabled={!selected.size || busy}>
              {busy ? '提交中…' : onlySelf ? '报名' : '确认引荐'}
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body,
  )
}
