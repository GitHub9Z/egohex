import type { DmMessage } from '../types/messages'

/** Avoid resetting the scroll position on unchanged background refreshes. */
export function mergeThreadMessages(server: DmMessage[], previous: DmMessage[]): DmMessage[] {
  const pending = previous.filter((m) => m.id.startsWith('opt-'))
  if (pending.length) return [...server, ...pending].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  if (server.length === previous.length && server.every((m, i) => {
    const old = previous[i]
    return old && old.id === m.id && old.senderId === m.senderId &&
      old.body === m.body && old.ai === m.ai && old.createdAt === m.createdAt
  })) return previous
  return server
}
