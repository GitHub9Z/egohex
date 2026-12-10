'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { EgohexLogo } from '@/components/EgohexLogo'
import { WorkBuddyLogo } from '@/components/WorkBuddyLogo'
import { useState } from 'react'
import { AgentPromptDialog } from '@/components/AgentPromptDialog'
import { AGENT_BRANDS, type AgentSource } from '@/lib/agentBrand'
import { PageShell } from './PageShell'
import '@/components/MeAppHome.css'
import './AutomationHub.css'

export function AutomationHub() {
  const [promptSource, setPromptSource] = useState<AgentSource | null>(null)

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
          {(['WORKBUDDY', 'DOUBAO', 'CLAUDE_CODE', 'CHATGPT'] as AgentSource[]).map((source) => (
            <button
              key={source}
              type="button"
              className="me-app-home__row me-app-home__row--btn"
              onClick={() => setPromptSource(source)}
            >
              <span className="me-app-home__row-icon" aria-hidden>
                {source === 'WORKBUDDY' ? (
                  <WorkBuddyLogo size={22} />
                ) : (
                  <img src={AGENT_BRANDS[source].icon} alt="" className="automation-hub__doubao" />
                )}
              </span>
              <span className="me-app-home__row-label">{AGENT_BRANDS[source].label}</span>
              <span className="automation-hub__hint">复制提示词</span>
            </button>
          ))}
        </section>

        <p className="automation-hub__note">
          选择 AI 执行入口；WorkBuddy、豆包工作、Claude Code、ChatGPT 都会先选择方向，再复制包含 AccessKey 的提示词。
        </p>
      </div>
      <AgentPromptDialog open={promptSource !== null} source={promptSource ?? 'WORKBUDDY'} onClose={() => setPromptSource(null)} />
    </PageShell>
  )
}
