'use client'

import { useCallback, useEffect, useState } from 'react'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { api } from '@/api/http'
import { useToast } from '@/components/Toast'
import './ApiKeySettings.css'

type KeyRow = {
  id: string
  name: string
  prefix: string
  createdAt: string
  lastUsedAt: string | null
  revoked: boolean
}

export function ApiKeySettings() {
  const { toast } = useToast()
  const [keys, setKeys] = useState<KeyRow[]>([])
  const [newKey, setNewKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    void api<{ keys: KeyRow[] }>('/api/keys')
      .then((r) => setKeys(r.keys))
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const create = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await api<{ key: { key: string; prefix: string } }>('/api/keys', {
        body: { name: 'Doubao / AI' },
      })
      setNewKey(res.key.key)
      load()
    } catch (e) {
      toast(e instanceof Error ? e.message : '创建失败')
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (id: string) => {
    if (!window.confirm('撤销后使用该 Key 的任务会立即失败，确定撤销？')) return
    try {
      await api(`/api/keys/${id}`, { method: 'DELETE' })
      toast('已撤销')
      load()
    } catch (e) {
      toast(e instanceof Error ? e.message : '撤销失败')
    }
  }

  return (
    <section className="api-key-settings">
      <h3 className="api-key-settings__title">AccessKey</h3>
      <p className="api-key-settings__hint">
        给豆包、Claude 等 AI 定时任务用：持有 Key 就能以你的身份发布博客，不需要登录密码。Key 只显示一次，请妥善保存。
      </p>

      <button type="button" className="api-key-settings__create" disabled={busy} onClick={() => void create()}>
        <Plus size={15} aria-hidden /> 新建 AccessKey
      </button>

      {newKey ? (
        <div className="api-key-settings__new">
          <p>复制并保存，关闭后不再显示：</p>
          <code>{newKey}</code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(newKey).then(() => toast('已复制'))
            }}
          >
            <Copy size={14} aria-hidden /> 复制
          </button>
        </div>
      ) : null}

      {keys.length ? (
        <ul className="api-key-settings__list">
          {keys.map((k) => (
            <li key={k.id} className={k.revoked ? 'is-revoked' : ''}>
              <div>
                <strong>{k.name}</strong>
                <span>{k.prefix}</span>
                <small>
                  {k.revoked ? '已撤销' : k.lastUsedAt ? `最近使用 ${new Date(k.lastUsedAt).toLocaleString()}` : '尚未使用'}
                </small>
              </div>
              {!k.revoked ? (
                <button type="button" aria-label="撤销" onClick={() => void revoke(k.id)}>
                  <Trash2 size={15} aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <details className="api-key-settings__docs">
        <summary>怎么让豆包定时发博客</summary>
        <p>先上传图片（可选），再把返回的 url 放进 images：</p>
        <pre>{`POST https://www.egohex.com/api/uploads
Authorization: Bearer ehk_你的Key
Content-Type: multipart/form-data

file=<图片文件>
kind=post`}</pre>
        <p>发布博客：</p>
        <pre>{`POST https://www.egohex.com/api/ai/v1/posts
Authorization: Bearer ehk_你的Key
Content-Type: application/json

{
  "title": "今天的行业观察",
  "body": "正文内容……",
  "format": "markdown",
  "source": "WORKBUDDY",
  "images": ["https://example.com/cover.png"],
  "visibility": "public"
}`}</pre>
        <p>也可以先调 <code>GET /api/ai/v1/me</code> 验证 Key。</p>
      </details>
    </section>
  )
}
