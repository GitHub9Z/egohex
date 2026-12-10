'use client'

import { useCallback, useEffect, useState } from 'react'
import { api } from '@/api/http'
import { useToast } from '@/components/Toast'
import { PageShell } from './PageShell'
import './RevenueWalletPage.css'

type Item = { id: string; kind: string; amount: number; createdAt: string }
type Withdrawal = { id: string; amount: number; account: string; status: string; createdAt: string }
type Data = { balance: number; items: Item[]; withdrawals?: Withdrawal[]; sponsor: { name: string; logo: string } | null }

export function RevenueWalletPage() {
  const { toast } = useToast()
  const [data, setData] = useState<Data | null>(null)
  const [amount, setAmount] = useState('')
  const [account, setAccount] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    void api<Data>('/api/revenue').then(setData).catch((e) => toast(e instanceof Error ? e.message : '加载失败'))
  }, [toast])

  useEffect(() => { load() }, [load])

  const withdraw = async () => {
    if (busy) return
    setBusy(true)
    try {
      await api('/api/revenue/withdraw', { body: { amount: Number(amount), account } })
      toast('提现申请已提交')
      setAmount(''); setAccount(''); load()
    } catch (e) {
      toast(e instanceof Error ? e.message : '提现失败')
    } finally { setBusy(false) }
  }

  const label = (k: string) => k === 'read' ? '文章阅读' : k === 'like' ? '文章点赞' : k === 'withdraw' ? '提现' : k

  return (
    <PageShell title="收益钱包">
      <div className="revenue">
        <section className="revenue__head">
          <span>可提现余额</span>
          <strong>¥ {(data?.balance ?? 0).toFixed(2)}</strong>
          {data?.sponsor ? (
            <p><img src={data.sponsor.logo} alt="" /> 赞助商 · {data.sponsor.name}</p>
          ) : null}
        </section>

        <section className="revenue__form">
          <h2>提现</h2>
          <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="提现金额" inputMode="numeric" />
          <input value={account} onChange={(e) => setAccount(e.target.value)} placeholder="收款账号 / 微信 / 支付宝" />
          <button type="button" onClick={() => void withdraw()} disabled={busy || Number(amount) < 100 || !account}>提交提现</button>
          <p className="revenue__hint">满 100 元可提现，提交后由后台人工审核并支付宝转账。</p>
        </section>

        <section className="revenue__list">
          <h2>提现记录</h2>
          {data?.withdrawals?.length ? data.withdrawals.map((w) => (
            <div key={w.id} className="revenue__row">
              <span>{w.account}<small>{new Date(w.createdAt).toLocaleString()}</small></span>
              <b>{w.status === 'pending' ? '待审核' : w.status === 'approved' ? '待打款' : w.status === 'paid' ? '已打款' : '已驳回'}</b>
            </div>
          )) : <p className="revenue__empty">还没有提现记录</p>}
        </section>

        <section className="revenue__list">
          <h2>收益明细</h2>
          {data?.items.length ? data.items.map((it) => (
            <div key={it.id} className="revenue__row">
              <span>{label(it.kind)}<small>{new Date(it.createdAt).toLocaleString()}</small></span>
              <b className={it.amount < 0 ? 'is-out' : ''}>{it.amount > 0 ? '+' : ''}{it.amount.toFixed(2)}</b>
            </div>
          )) : <p className="revenue__empty">还没有收益记录</p>}
        </section>
      </div>
    </PageShell>
  )
}
