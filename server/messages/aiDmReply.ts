import { randomUUID } from 'node:crypto'
import type { DmMessage } from './repository'

/** 博客 Agent / 系统代发私信用的草稿 */
export function draftAiMessage(
  senderId: string,
  pair: { userLow: string; userHigh: string },
  body: string,
): DmMessage {
  return {
    id: randomUUID(),
    userLow: pair.userLow,
    userHigh: pair.userHigh,
    kind: 'direct',
    senderId,
    body,
    createdAt: new Date().toISOString(),
    ai: true,
  }
}
