'use client'

import { useState } from 'react'
import { fetchPost } from '@/api/social'
import type { TaskAgent } from '@/lib/agentBrand'
import type { ClientPost } from '@/types/post'
import { AutomationTaskDialog } from './AutomationTaskDialog'
import { FindPeoplePicker } from './FindPeoplePicker'

export type PostDialog = { agent: TaskAgent } | { signup: ClientPost }

// 登录会重新加载列表并卸载旧卡片，列表中的对话框由列表持有。
export function usePostDialogs(onChange?: (post: ClientPost) => void) {
  const [action, open] = useState<PostDialog | null>(null)
  const close = () => open(null)
  const dialog = !action ? null : 'agent' in action ? (
    <AutomationTaskDialog initialAgent={action.agent} onClose={close} />
  ) : (
    <FindPeoplePicker
      postId={action.signup.id}
      open
      existingIds={(action.signup.findMatches ?? []).slice(0, action.signup.findSignupCount ?? 0).map(p => p.id)}
      onClose={close}
      onAdded={() => { void fetchPost(action.signup.id).then(next => onChange?.(next)).catch(() => {}) }}
    />
  )
  return { open, dialog }
}
