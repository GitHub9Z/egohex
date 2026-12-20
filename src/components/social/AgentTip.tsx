'use client'

import { ArrowUpRight, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { hasAutomation } from '@/api/automations'
import { useLocale } from '@/context/LocaleContext'
import { AgentIcon, AutomationTaskDialog } from './AutomationTaskDialog'

export function AgentTip({ userId }: { userId: string }) {
  const { m } = useLocale()
  const [available, setAvailable] = useState(false)
  const [open, setOpen] = useState(false)
  const storageKey = 'egohex:agent-tip:' + userId
  useEffect(() => {
    let rev = 0
    const check = () => {
      const id = ++rev
      try { if (sessionStorage.getItem(storageKey)) return } catch { /* private browsing */ }
      void hasAutomation().then(exists => {
        if (id === rev) setAvailable(exists === false)
      }).catch(() => { if (id === rev) setAvailable(false) })
    }
    check()
    window.addEventListener('egohex:tasks-changed', check)
    window.addEventListener('focus', check)
    return () => {
      rev++
      window.removeEventListener('egohex:tasks-changed', check)
      window.removeEventListener('focus', check)
    }
  }, [storageKey])

  const s = m.social.feed
  return <>
    {available && <aside className="agent-tip">
      <button className="agent-tip__cta" type="button" onClick={() => setOpen(true)}>
        <AgentIcon agent="EGOHEX" size={29} />
        <span><strong>{s.agentTitle} <ArrowUpRight size={15} /></strong>{s.agentDescription}</span>
      </button>
      <button type="button" className="agent-tip__hide" aria-label={s.dismissTip} onClick={() => {
        try { sessionStorage.setItem(storageKey, '1') } catch { /* keep in memory */ }
        setAvailable(false)
      }}><X size={16} /></button>
    </aside>}
    {open && <AutomationTaskDialog onClose={() => setOpen(false)} onSaved={() => setAvailable(false)} />}
  </>
}
