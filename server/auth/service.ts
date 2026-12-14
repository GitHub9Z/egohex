import {
  createSession,
  createUserForPhone,
  deactivateUser,
  findUserByPhone,
  findUserById,
  findUsersByPhone,
  getUserByToken,
  isAiPersonaUser,
  revokeToken,
} from './store'
import { consumeLoginTicket, issueLoginTicket } from './tickets'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { unreadDmCount } from '@server/messages/repository'
import { ensureUserCard } from '@server/profile/ensureCard'
import { ensureApiKey } from '@server/apiKeys/store'
import { deletePersonEmbedding } from '@server/search/personEmbeddings'
import { issueOtp, verifyOtp } from './otp'
import { deliverSmsCode } from './smsDeliver'
import { normalizePhone } from './phone'
import { tencentSmsConfigured } from './tencentSms'
import { aliyunSmsConfigured } from './aliyunSms'
import type { AccountUser } from './types'

const SHOW_SMS_CODE =
  process.env.AUTH_SHOW_SMS_CODE === 'true' && process.env.NODE_ENV !== 'production'

export type AuthServiceError = { status: number; error: string }

function publicUser(user: AccountUser) {
  return {
    id: user.id,
    phoneMasked: user.phoneMasked,
    displayName: user.displayName,
    createdAt: user.createdAt,
  }
}

function statusOf(err: unknown, fallback = 500) {
  return (err as Error & { status?: number }).status ?? fallback
}

export async function sendSmsCode(
  phoneRaw: string,
  ip = 'unknown',
): Promise<{ ok: true; ttl: number; mockCode?: string } | AuthServiceError> {
  const phone = normalizePhone(phoneRaw)
  if (!phone) return { status: 400, error: '请输入有效的中国大陆手机号' }

  const existing = await findUserByPhone(phone)
  if (existing && (await isAiPersonaUser(existing.id))) {
    return { status: 403, error: '该号码不可用' }
  }

  try {
    const { code, ttlSec } = await issueOtp(phone, ip)
    await deliverSmsCode(phone, code)
    const provider = (process.env.SMS_PROVIDER || 'log').toLowerCase()
    const remoteConfigured =
      (provider === 'tencent' && tencentSmsConfigured()) ||
      (provider === 'aliyun' && aliyunSmsConfigured()) ||
      (provider !== 'log' && (tencentSmsConfigured() || aliyunSmsConfigured()))
    return {
      ok: true,
      ttl: ttlSec,
      ...(SHOW_SMS_CODE && !remoteConfigured ? { mockCode: code } : {}),
    }
  } catch (err) {
    const status = statusOf(err)
    if (status >= 500) console.error('[auth][sms] send failed', err)
    return { status, error: status >= 500 ? '验证码发送失败，请稍后重试' : (err as Error).message }
  }
}

type AccountSummary = { id: string; displayName: string; image?: string; unread?: number }

export type VerifySmsSuccess =
  | { user: ReturnType<typeof publicUser>; token: string; expiresAt: string; isNewUser: boolean }
  | { requiresAccountSelection: true; ticket: string; accounts: AccountSummary[] }

async function accountSummaries(phone: string): Promise<AccountSummary[]> {
  const rows = await findUsersByPhone(phone)
  if (!rows.length) return []
  let images = new Map<string, string>()
  if (mongoEnabled()) {
    const db = await getDb()
    const cards = await db
      .collection<{ userId: string; image?: string; displayName?: string }>('user_cards')
      .find({ userId: { $in: rows.map((r) => r.id) } })
      .toArray()
    images = new Map(cards.map((c) => [c.userId, c.image ?? '']))
  }
  return rows.map((r) => ({
    id: r.id,
    displayName: r.displayName,
    ...(images.get(r.id) ? { image: images.get(r.id) } : {}),
  }))
}

export async function verifySmsCode(
  phoneRaw: string,
  code: string,
  displayName?: string,
  ip = 'unknown',
): Promise<VerifySmsSuccess | AuthServiceError> {
  const phone = normalizePhone(phoneRaw)
  const trimmed = code.trim()
  if (!phone || !trimmed) return { status: 400, error: '请输入手机号与验证码' }

  const existing = await findUserByPhone(phone)
  if (existing && (await isAiPersonaUser(existing.id))) {
    return { status: 403, error: '该账号不可登录' }
  }

  try {
    if (!(await verifyOtp(phone, trimmed, ip))) return { status: 401, error: '验证码错误或已过期' }
    const accounts = await accountSummaries(phone)
    if (accounts.length) {
      return {
        requiresAccountSelection: true,
        ticket: await issueLoginTicket(phone),
        accounts,
      }
    }
    const user = await createUserForPhone(phone, displayName)
    await ensureUserCard({ id: user.id, displayName: user.displayName }).catch(() => {})
    await ensureApiKey(user.id).catch(() => {})
    const session = await createSession(user.id)
    return { user: publicUser(user), token: session.token, expiresAt: session.expiresAt, isNewUser: true }
  } catch (err) {
    const status = statusOf(err)
    if (status >= 500) console.error('[auth][sms] verify failed', err)
    return { status, error: status >= 500 ? '验证失败，请稍后重试' : (err as Error).message }
  }
}

export async function getMe(token: string | null) {
  if (!token) return { status: 401, error: '未登录' } as AuthServiceError
  const user = await getUserByToken(token)
  if (!user) return { status: 401, error: '登录已过期' } as AuthServiceError
  return { user: publicUser(user) }
}

export async function logout(token: string | null) {
  if (token) await revokeToken(token)
  return { ok: true as const }
}


export async function selectAccount(ticket: string, accountId: string) {
  const phone = await consumeLoginTicket(ticket)
  if (!phone) return { status: 401, error: '登录已过期，请重新验证' } as AuthServiceError
  const user = await findUserById(accountId)
  if (!user || user.phone !== phone) return { status: 400, error: '账号不存在' } as AuthServiceError
  const session = await createSession(user.id)
  return { user: publicUser(user), token: session.token, expiresAt: session.expiresAt, isNewUser: false }
}

export async function createAccountFromTicket(ticket: string | null, currentUserId: string | null, displayName?: string) {
  let phone = ''
  if (ticket) phone = (await consumeLoginTicket(ticket)) ?? ''
  else if (currentUserId) {
    const current = await findUserById(currentUserId)
    phone = current?.phone ?? ''
  }
  if (!phone) return { status: 401, error: '请先验证手机号' } as AuthServiceError
  const user = await createUserForPhone(phone, displayName)
  await ensureUserCard({ id: user.id, displayName: user.displayName }).catch(() => {})
  await ensureApiKey(user.id).catch(() => {})
  const session = await createSession(user.id)
  return { user: publicUser(user), token: session.token, expiresAt: session.expiresAt, isNewUser: true }
}

async function accountUnreadCount(accountId: string): Promise<number> {
  const [dm, friendPending, noticeUnread] = await Promise.all([
    unreadDmCount(accountId).catch(() => 0),
    mongoEnabled()
      ? getDb()
          .then((db) =>
            db.collection('friend_requests').countDocuments({
              toId: accountId,
              status: 'pending',
              expiresAt: { $gt: new Date().toISOString() },
            }),
          )
          .catch(() => 0)
      : Promise.resolve(0),
    mongoEnabled()
      ? getDb()
          .then((db) =>
            db.collection('notifications').countDocuments({
              userId: accountId,
              readAt: { $exists: false },
              type: { $in: ['post_like', 'post_comment'] },
            }),
          )
          .catch(() => 0)
      : Promise.resolve(0),
  ])
  return dm + friendPending + noticeUnread
}

export async function listMyAccounts(userId: string): Promise<AccountSummary[]> {
  const current = await findUserById(userId)
  if (!current) return []
  const accounts = await accountSummaries(current.phone)
  // 账号列表的小红点和底部消息 tab 使用同一套口径：私信 + 好友申请 + 互动通知
  const unread = await Promise.all(accounts.map((a) => accountUnreadCount(a.id)))
  return accounts.map((a, i) => ({ ...a, unread: unread[i] ?? 0 }))
}

export async function switchAccount(userId: string, accountId: string) {
  const current = await findUserById(userId)
  if (!current) return { status: 401, error: '登录已过期' } as AuthServiceError
  const target = await findUserById(accountId)
  if (!target || target.phone !== current.phone) return { status: 400, error: '账号不存在' } as AuthServiceError
  const session = await createSession(target.id)
  return { user: publicUser(target), token: session.token, expiresAt: session.expiresAt, isNewUser: false }
}

export async function deactivateAccount(userId: string) {
  await deactivateUser(userId)
  void deletePersonEmbedding(userId).catch(() => {})
  return { ok: true as const }
}
