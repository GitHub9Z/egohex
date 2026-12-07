import type { DmAccess, DmMessage, DmPeer, DmThread } from '@/types/messages'
import { api } from './http'

export async function fetchDmThreads(): Promise<{ threads: DmThread[]; requestCount: number }> {
  const data = await api<{ threads?: DmThread[]; requestCount?: number }>('/api/messages')
  return { threads: data.threads ?? [], requestCount: data.requestCount ?? 0 }
}

export async function fetchDmThread(
  peerId: string,
): Promise<{ peer: DmPeer; messages: DmMessage[]; access: DmAccess }> {
  return api(`/api/messages/${encodeURIComponent(peerId)}`)
}

export async function sendDmMessage(
  peerId: string,
  body: string,
): Promise<{ message: DmMessage; reply: DmMessage | null; access: DmAccess }> {
  const data = await api<{ message: DmMessage; reply?: DmMessage | null; access: DmAccess }>(
    `/api/messages/${encodeURIComponent(peerId)}`,
    { body: { body } },
  )
  return { message: data.message, reply: data.reply ?? null, access: data.access }
}
