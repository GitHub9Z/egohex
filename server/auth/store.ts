import { getDb, mongoEnabled } from '@server/db/mongo'
import * as file from './store-file'
import * as mongo from './store-mongo'

const impl = () => (mongoEnabled() ? mongo : file)

export const findUserByPhone = (phone: string) => impl().findUserByPhone(phone)
export const findUserByEmail = (email: string) => impl().findUserByEmail(email)
export const findUserById = (id: string) => impl().findUserById(id)
export const findUsersByPhone = (phone: string) => impl().findUsersByPhone(phone)
export const createUserForPhone = (phone: string, displayName?: string) =>
  impl().createUserForPhone(phone, displayName)
export const createUserForEmail = (email: string, displayName?: string) =>
  impl().createUserForEmail(email, displayName)
export const deactivateUser = (userId: string) => impl().deactivateUser(userId)
export const upsertUserByPhone = (phone: string, displayName?: string) =>
  impl().upsertUserByPhone(phone, displayName)
export const createSession = (userId: string) => impl().createSession(userId)
export const getUserByToken = (token: string) => impl().getUserByToken(token)
export const revokeToken = (token: string) => impl().revokeToken(token)
export const createUserWithPassword = (phone: string, passwordHash: string, displayName?: string) =>
  impl().createUserWithPassword(phone, passwordHash, displayName)
export const setUserPassword = (userId: string, passwordHash: string) =>
  impl().setUserPassword(userId, passwordHash)

/** 平台 AI 人设不是真实用户，任何方式都不允许登录 */
export async function isAiPersonaUser(userId: string): Promise<boolean> {
  if (!mongoEnabled()) return false
  const db = await getDb()
  const card = await db.collection('user_cards').findOne({ userId }, { projection: { isAiPersona: 1 } })
  return Boolean(card?.isAiPersona)
}

/** 名片改名后同步账号显示名，保证菜单、私信、邀请里的名字一致 */
export async function syncUserDisplayName(userId: string, displayName: string): Promise<void> {
  const name = displayName.trim().slice(0, 24)
  if (!name || !mongoEnabled()) return
  const db = await getDb()
  await db.collection('users').updateOne({ id: userId }, { $set: { displayName: name } })
}
