import type { AutomationPreview, AutomationInput, AutomationDraft, ClientAutomationTask } from '@/types/automation'
import type { ClientPost } from '@/types/post'
import { api } from './http'

function notifyTasksChanged<T>(value: T) {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('egohex:tasks-changed'))
  return value
}

export const hasAutomation = () =>
  api<{ exists: boolean }>('/api/automations?exists=1').then(d => d.exists)

export const fetchAutomations = () =>
  api<{ tasks: ClientAutomationTask[] }>('/api/automations').then((d) => d.tasks)

export const createAutomation = (draft: AutomationInput) =>
  api<{ task: ClientAutomationTask }>('/api/automations', { body: draft }).then((d) => notifyTasksChanged(d.task))

export const updateAutomation = (id: string, patch: Partial<AutomationDraft> & { time?: string }) =>
  api<{ task: ClientAutomationTask }>(`/api/automations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: patch,
  }).then((d) => d.task)

export const deleteAutomation = (id: string) =>
  api(`/api/automations/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(notifyTasksChanged)

export const runAutomation = (id: string, mode: 'publish' | 'preview') =>
  api<{ postId?: string; preview?: AutomationPreview } | { post?: ClientPost }>(
    `/api/automations/${encodeURIComponent(id)}/run?mode=${mode}`,
    { method: 'POST' },
  )
