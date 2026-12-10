'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { EgohexLogo } from '@/components/EgohexLogo'
import { WorkBuddyLogo } from '@/components/WorkBuddyLogo'
import { PageShell } from './PageShell'
import { useToast } from '@/components/Toast'
import { api } from '@/api/http'
import '@/components/MeAppHome.css'
import './AutomationHub.css'

export function AutomationHub() {
  const { toast } = useToast()

  const copyPrompt = async (source: 'WORKBUDDY' | 'DOUBAO', label: string) => {
    try {
      const res = await api<{ prompt: string }>(`/api/keys/agent-prompt?source=${source}`)
      await navigator.clipboard.writeText(res.prompt)
      toast(`已复制${label}提示词`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '复制失败')
    }
  }

  return (
    <PageShell title="自动化任务">
      <div className="me-app-home automation-hub">
        <section className="me-app-home__group">
          <Link href="/automations/egohex" className="me-app-home__row">
            <span className="me-app-home__row-icon" aria-hidden>
              <EgohexLogo size={22} />
            </span>
            <span className="me-app-home__row-label">EgoHex 自动化任务</span>
            <ChevronRight className="me-app-home__chevron" size={18} strokeWidth={1.75} aria-hidden />
          </Link>
        </section>

        <section className="me-app-home__group me-app-home__group--last">
          <button
            type="button"
            className="me-app-home__row me-app-home__row--btn"
            onClick={() => void copyPrompt('WORKBUDDY', 'WorkBuddy')}
          >
            <span className="me-app-home__row-icon" aria-hidden>
              <WorkBuddyLogo size={22} />
            </span>
            <span className="me-app-home__row-label">WorkBuddy</span>
            <span className="automation-hub__hint">复制提示词</span>
          </button>
          <button
            type="button"
            className="me-app-home__row me-app-home__row--btn"
            onClick={() => void copyPrompt('DOUBAO', '豆包')}
          >
            <span className="me-app-home__row-icon" aria-hidden>
              <img src="/icons/doubao.svg" alt="" className="automation-hub__doubao" />
            </span>
            <span className="me-app-home__row-label">豆包</span>
            <span className="automation-hub__hint">复制提示词</span>
          </button>
        </section>

        <p className="automation-hub__note">
          选择 AI 执行入口；WorkBuddy 和豆包会直接复制包含 AccessKey 的提示词。
        </p>
      </div>
    </PageShell>
  )
}
