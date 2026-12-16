import { randomUUID } from 'node:crypto'
import type { Collection } from 'mongodb'
import { getDb } from '@server/db/mongo'
import type { AccountRecord, AccountUser } from './types'
import { maskPhone } from './phone'
import { maskEmail } from './email'

const SESSION_DAYS = 30

type UserDoc = AccountRecord & { _id?: string }
type SessionDoc = {
  token: string
  userId: string
  createdAt: string
  expiresAt: Date
}

async function users(): Promise<Collection<UserDoc>> {
  const db = await getDb()
  return db.collection<UserDoc>('users')
}

async function sessions(): Promise<Collection<SessionDoc>> {
  const db = await getDb()
  return db.collection<SessionDoc>('sessions')
}

function toPublicUser(user: UserDoc): AccountUser {
  return {
    id: user.id,
    phone: user.phone,
    phoneMasked: user.phoneMasked,
    ...(user.email ? { email: user.email, emailMasked: user.emailMasked ?? maskEmail(user.email) } : {}),
    displayName: user.displayName,
    createdAt: user.createdAt,
  }
}

export async function findUserByPhone(phone: string): Promise<AccountRecord | null> {
  return (await users()).findOne({ phone, deactivatedAt: { $exists: false } })
}

export async function findUsersByPhone(phone: string): Promise<AccountRecord[]> {
  return (await users()).find({ phone, deactivatedAt: { $exists: false } }).sort({ createdAt: 1 }).toArray()
}

export async function findUserByEmail(email: string): Promise<AccountRecord | null> {
  return (await users()).findOne({ email, deactivatedAt: { $exists: false } })
}

export async function createUserForEmail(email: string, displayName?: string): Promise<AccountUser> {
  const col = await users()
  const user: UserDoc = {
    id: randomUUID(),
    phone: '',
    phoneMasked: '',
    email,
    emailMasked: maskEmail(email),
    displayName: displayName?.trim().slice(0, 24) || 'EgoHex 用户',
    createdAt: new Date().toISOString(),
  }
  await col.insertOne(user)
  return toPublicUser(user)
}

export async function createUserForPhone(phone: string, displayName?: string): Promise<AccountUser> {
  const col = await users()
  const user: UserDoc = {
    id: randomUUID(),
    phone,
    phoneMasked: maskPhone(phone),
    displayName: displayName?.trim().slice(0, 24) || `账号 ${Math.floor(Math.random() * 90 + 10)}`,
    createdAt: new Date().toISOString(),
  }
  await col.insertOne(user)
  return toPublicUser(user)
}

export async function deactivateUser(userId: string): Promise<void> {
  await (await users()).updateOne({ id: userId }, { $set: { deactivatedAt: new Date().toISOString() } })
  await (await sessions()).deleteMany({ userId })
}

export async function findUserById(id: string): Promise<AccountRecord | null> {
  return (await users()).findOne({ id, deactivatedAt: { $exists: false } })
}

export async function upsertUserByPhone(
  phone: string,
  displayName?: string,
): Promise<{ user: AccountUser; isNew: boolean }> {
  const col = await users()
  const existing = await col.findOne({ phone })
  if (existing) {
    if (displayName?.trim()) {
      await col.updateOne({ phone }, { $set: { displayName: displayName.trim().slice(0, 24) } })
      existing.displayName = displayName.trim().slice(0, 24)
    }
    return { user: toPublicUser(existing), isNew: false }
  }

  const user: UserDoc = {
    id: randomUUID(),
    phone,
    phoneMasked: maskPhone(phone),
    displayName: displayName?.trim().slice(0, 24) || `用户 ${phone.slice(-4)}`,
    createdAt: new Date().toISOString(),
  }
  await col.insertOne(user)
  return { user: toPublicUser(user), isNew: true }
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: string }> {
  const token = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000)
  await (
    await sessions()
  ).insertOne({
    token,
    userId,
    createdAt: now.toISOString(),
    expiresAt,
  })
  return { token, expiresAt: expiresAt.toISOString() }
}

export async function getUserByToken(token: string): Promise<AccountUser | null> {
  if (!token) return null
  const col = await sessions()
  const session = await col.findOne({ token })
  if (!session) return null
  if (session.expiresAt.getTime() < Date.now()) {
    await col.deleteOne({ token })
    return null
  }
  const user = await findUserById(session.userId)
  return user ? toPublicUser(user) : null
}

export async function revokeToken(token: string): Promise<void> {
  await (await sessions()).deleteOne({ token })
}

export async function createUserWithPassword(
  phone: string,
  passwordHash: string,
  displayName?: string,
): Promise<AccountUser> {
  const col = await users()
  if (await col.findOne({ phone })) {
    throw new Error('手机号已注册')
  }
  const user: UserDoc = {
    id: randomUUID(),
    phone,
    phoneMasked: maskPhone(phone),
    displayName: displayName?.trim().slice(0, 24) || `用户 ${phone.slice(-4)}`,
    createdAt: new Date().toISOString(),
    passwordHash,
  }
  await col.insertOne(user)
  return toPublicUser(user)
}

export async function setUserPassword(userId: string, passwordHash: string): Promise<void> {
  const col = await users()
  const res = await col.updateOne({ id: userId }, { $set: { passwordHash } })
  if (res.matchedCount === 0) throw new Error('用户不存在')
}