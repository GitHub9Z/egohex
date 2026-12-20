import { useState } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import { UserBadgePills } from '@/components/UserBadgePills'
import { badgeAppearance, USER_BADGE_LIMITS, USER_BADGE_PRESETS, type UserBadge } from '@/types/userBadge'
import type { AdminUserDetail } from '@/types/admin'
import { describe, type RequestAdmin } from './consoleData'

const fields = [['color', '文字'], ['background', '底色'], ['border', '边框']] as const
export type EditState = 'idle' | 'dirty' | 'saving'

export function BadgeEditor({ user, request, onSaved, state, change }: {
  user: AdminUserDetail
  request: RequestAdmin
  onSaved: (u: AdminUserDetail) => void
  state: EditState
  change: (s: EditState) => void
}) {
  const [draft, setDraft] = useState(() => user.badges.map(badgeAppearance))
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const full = draft.length >= USER_BADGE_LIMITS.max
  const valid = draft.every(b => b.text.trim())
  const busy = state === 'saving'
  const clear = user.badges.length > 0 && !draft.length

  function update(badges: UserBadge[]) {
    setDraft(badges)
    setError('')
    setSaved(false)
    change(JSON.stringify(badges) === JSON.stringify(user.badges.map(badgeAppearance)) ? 'idle' : 'dirty')
  }
  function add(preset: Omit<UserBadge, 'id'>) {
    update([...draft, { ...preset, id: crypto.randomUUID() }])
  }
  function edit(id: string, patch: Partial<UserBadge>) {
    update(draft.map(b => b.id === id ? { ...b, ...patch } : b))
  }
  async function save() {
    if (state !== 'dirty' || !valid || (clear && !window.confirm('确认清空此用户的全部身份标签？'))) return
    change('saving')
    setError('')
    try {
      const result = await request<{ user: AdminUserDetail }>('users/' + encodeURIComponent(user.id) + '/badges', {
        method: 'PUT', body: JSON.stringify({ badges: draft }),
      })
      setDraft(result.user.badges.map(badgeAppearance))
      onSaved(result.user)
      change('idle')
      setSaved(true)
    } catch (e) {
      setError(describe(e))
      change('dirty')
    }
  }

  return (
    <section className="ops-badges">
      <header><h3>标签管理</h3><span>{draft.length} / {USER_BADGE_LIMITS.max}</span></header>
      {!user.card ? <p>用户还没有创建名片，暂时无法添加标签。</p> : (
        <fieldset disabled={busy}>
          <div className="ops-preview">
            <strong>{user.displayName || '未命名用户'}</strong>
            {draft.length ? <UserBadgePills badges={draft.map(b => ({ ...b, text: b.text.trim() || '预览' }))} /> : <small>暂无标签</small>}
            <small>主页预览</small>
          </div>
          <div className="ops-presets">
            {USER_BADGE_PRESETS.map(preset => {
              const active = draft.some(b => b.text.trim() === preset.text)
              return <button type="button" key={preset.text} disabled={active || full}
                data-active={active} title={active ? '已添加' : '添加' + preset.text} onClick={() => add(preset)}>
                <UserBadgePills badges={[{ ...preset, id: preset.text }]} />
              </button>
            })}
            <button type="button" className="ops-link" disabled={full}
              onClick={() => add({ text: '', color: '#1f5c45', background: '#eaf4ef', border: '#b4d3c4' })}>
              <Plus size={14} />自定义
            </button>
          </div>
          {draft.map((b, i) => (
            <div className="ops-edit" key={b.id}>
              <input className="ops-field" type="text" value={b.text} placeholder="标签名称" maxLength={USER_BADGE_LIMITS.text}
                aria-label={'标签名称 ' + (i + 1)} onChange={e => edit(b.id, { text: e.target.value })} />
              {fields.map(([key, label]) => (
                <label key={key}>{label}
                  <input type="color" value={(b[key] || b.color).slice(0, 7)}
                    onChange={e => edit(b.id, { [key]: e.target.value })} />
                </label>
              ))}
              <button type="button" aria-label={'删除标签 ' + b.text} onClick={() => update(draft.filter(row => row.id !== b.id))}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {error && <p role="alert" className="ops-error">{error}</p>}
          <footer>
            <span role="status">{saved ? <><Check size={15} />已保存</> : !valid ? '请填写标签名称' : ''}</span>
            {state !== 'idle' && <button type="button" className="ops-btn" onClick={() => update(user.badges.map(badgeAppearance))}>取消</button>}
            <button type="button" disabled={state !== 'dirty' || !valid} className="ops-btn ops-btn--primary" onClick={() => void save()}>
              {busy ? '保存中…' : clear ? '清空标签' : '保存标签'}
            </button>
          </footer>
        </fieldset>
      )}
    </section>
  )
}
