'use client'

import { useCallback, useEffect, useState } from 'react'
import { api } from '@/api/http'
import { useToast } from '@/components/Toast'
import { EhcAmount, EhcUnit } from '@/components/EhcAmount'
import { PageShell } from './PageShell'
import './RevenueWalletPage.css'

type Item = { id: string; kind: string; amount: number; createdAt: string }
type Data = { balance: number; items: Item[]; sponsor: { name: string; logo: string } | null }

export function RevenueWalletPage() {
  const { toast } = useToast()
  const [data, setData] = useState<Data | null>(null)

  const load = useCallback(() => {
    void api<Data>('/api/revenue').then(setData).catch((e) => toast(e instanceof Error ? e.message : '加载失败'))
  }, [toast])

  useEffect(() => { load() }, [load])

  const label = (k: string) => k === 'read' ? '博客阅读奖励' : k === 'like' ? '博客点赞奖励' : k

  return (
    <PageShell title="EHC 钱包">
      <div className="revenue">
        <section className="revenue__head">
          <span><EhcUnit /> 余额</span>
          <strong><EhcAmount value={data?.balance ?? 0} /></strong>
          {data?.sponsor ? (
            <p><img src={data.sponsor.logo} alt="" /> 赞助商 · {data.sponsor.name}</p>
          ) : null}
          <p className="revenue__hint">赞助收益实时计入 <EhcUnit />，可用于小游戏门票等站内消费。</p>
        </section>

        <section className="revenue__list">
          <h2>收益明细</h2>
          {data?.items.length ? data.items.map((it) => (
            <div key={it.id} className="revenue__row">
              <span>{label(it.kind)}<small>{new Date(it.createdAt).toLocaleString()}</small></span>
              <b className={it.amount < 0 ? 'is-out' : ''}>
                {it.amount > 0 ? '+' : ''}<EhcAmount value={it.amount} />
              </b>
            </div>
          )) : <p className="revenue__empty">还没有收益记录</p>}
        </section>
      </div>
    </PageShell>
  )
}
