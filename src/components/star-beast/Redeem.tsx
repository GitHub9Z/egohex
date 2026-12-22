import { showSparkReward } from './rewardEvent'
import { useState } from 'react'
import { api } from '@/api/http'
export function Redeem({ userId }: { userId: string }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="sb-redeem"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        const form = e.currentTarget
        const code = new FormData(form).get('code')
        setBusy(true)
        setMessage('')
        try {
          const item = await api<{ sparks: number; influence: number }>('/api/pet/redeem', {
            body: { userId, code },
          })
          setMessage(
            '兑换成功 · ' +
              [item.sparks && '+' + item.sparks + ' 火花', item.influence && '+' + item.influence + ' 影响力']
                .filter(Boolean)
                .join(' · '),
          )
          showSparkReward(item.sparks, 'CDK 兑换')
          form.reset()
          window.dispatchEvent(new Event('egohex:tasks-updated'))
        } catch (e) {
          setMessage(e instanceof Error ? e.message : '兑换失败')
        } finally {
          setBusy(false)
        }
      }}
    >
      <label htmlFor="sb-cdk">CDK 兑换码</label>
      <div>
        <input
          name="code"
          id="sb-cdk"
          required
          maxLength={64}
          autoComplete="off"
          spellCheck={false}
          placeholder="粘贴兑换码"
        />
        <button type="submit" disabled={busy}>
          {busy ? '核验中' : '兑换'}
        </button>
      </div>
      {message && <small role="status">{message}</small>}
    </form>
  )
}
