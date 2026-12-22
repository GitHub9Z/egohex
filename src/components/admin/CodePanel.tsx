import { useEffect, useState } from 'react'
import { Ticket } from 'lucide-react'
import { copyText } from '@/lib/clipboard'
import { type RequestAdmin, describe, fmt } from './consoleData'
import './CodePanel.css'

type Batch = { codes: string[]; expiresAt: string; sparks: number; influence: number }
type Recent = Omit<Batch, 'codes'> & { suffix: string; redeemedAt?: string; createdAt: string }
export function CodePanel({ request }: { request: RequestAdmin }) {
  const [batch, setBatch] = useState<Batch>()
  const [asOf, setAsOf] = useState(0)
  const [recent, setRecent] = useState<Recent[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    if (!expanded) return
    let active = true
    request<{ recent: Recent[] }>('cdk')
      .then((data) => {
        if (active) {
          setRecent(data.recent)
          setAsOf(Date.now())
        }
      })
      .catch((e) => {
        if (active) setMessage(describe(e))
      })
    return () => {
      active = false
    }
  }, [batch, request, expanded])
  return (
    <section className="ops-panel ops-codes">
      <header>
        <div>
          <h2>
            <Ticket size={17} />
            CDK 兑换码
          </h2>
          <p>每码限用一次，奖励可同时发放。完整兑换码只在生成后显示。</p>
        </div>
        <button
          type="button"
          className="ops-link"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? '收起' : '生成与记录'}
        </button>
      </header>
      {expanded && (
        <>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (busy) return
              const form = e.currentTarget
              const input = new FormData(form)
              const n = (key: string) => Number(input.get(key))
              setBusy(true)
              setMessage('')
              try {
                const result = await request<Batch>('cdk', {
                  method: 'POST',
                  headers: { 'x-cdk-token': String(input.get('token')).trim() },
                  body: JSON.stringify({
                    count: n('count'),
                    days: n('days'),
                    sparks: n('sparks'),
                    influence: n('influence'),
                  }),
                })
                setBatch(result)
                form.reset()
              } catch (err) {
                setMessage(describe(err))
              } finally {
                setBusy(false)
              }
            }}
          >
            {(
              [
                ['sparks', '每码火花', 5, 0, 1000],
                ['influence', '每码影响力', 0, 0, 1000],
                ['count', '生成数量', 1, 1, 100],
                ['days', '有效天数', 30, 1, 365],
              ] as const
            ).map(([key, label, start, min, max]) => (
              <label key={key}>
                {label}
                <input
                  className="ops-field"
                  required
                  type="number"
                  name={key}
                  defaultValue={start}
                  min={min}
                  max={max}
                />
              </label>
            ))}
            <label>
              发码密钥
              <input
                className="ops-field"
                name="token"
                type="password"
                autoComplete="off"
                required
                minLength={16}
              />
            </label>
            <button type="submit" disabled={busy || !!batch} className="ops-btn ops-btn--primary">
              {busy ? '生成中…' : '生成兑换码'}
            </button>
          </form>
          {batch && (
            <div>
              <b>
                {batch.codes.length} 枚 · 每码 {batch.sparks} 火花 / {batch.influence} 影响力
              </b>
              <textarea
                aria-label="本次生成的兑换码"
                readOnly
                value={batch.codes.join('\n')}
                rows={Math.min(6, batch.codes.length + 1)}
              />
              <button
                className="ops-link"
                onClick={() =>
                  copyText(batch.codes.join('\n'))
                    .then(() => setMessage('已复制'))
                    .catch(() => setMessage('请手动复制'))
                }
              >
                复制全部
              </button>
              <button
                className="ops-link"
                onClick={() => {
                  setBatch(undefined)
                  setMessage('')
                }}
              >
                已保存，清除明文
              </button>
            </div>
          )}
          {message && <p role="status">{message}</p>}
          <details>
            <summary>最近 30 枚兑换记录</summary>
            {recent.map((c, i) => (
              <div key={i}>
                <code>…{c.suffix}</code> · {c.sparks} 火花 / {c.influence} 影响力 ·{' '}
                {c.redeemedAt
                  ? '已兑换 ' + fmt(c.redeemedAt)
                  : Date.parse(c.expiresAt) <= asOf
                    ? '已过期'
                    : '有效至 ' + fmt(c.expiresAt)}
              </div>
            ))}
          </details>
        </>
      )}
    </section>
  )
}
