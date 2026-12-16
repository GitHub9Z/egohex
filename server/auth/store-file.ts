import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AccountRecord, AccountStoreFile, AccountUser, SessionRecord } from './types'
import { maskPhone } from './phone'
import { maskEmail } from './email'

const DATA_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/accounts.json')

const SESSION_DAYS = 30

async function ensureStore(): Promise<AccountStoreFile> {
  try {
    const raw = await readFile(DATA_FILE, 'utf8')
    return JSON.parse(raw) as AccountStoreFile
  } catch {
    const empty: AccountStoreFile = { users: [], sessions: [] }
    await mkdir(path.dirname(DATA_FILE), { recursive: true })
    await writeFile(DATA_FILE, JSON.stringify(empty, null, 2), 'utf8')
    return empty
  }
}

async function saveStore(data: AccountStoreFile) {
  await writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8')
}

function toPublicUser(user: AccountRecord): AccountUser {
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
  const data = await ensureStore()
  return data.users.find((u) => u.phone === phone) ?? null
}

export async function findUserByEmail(email: string): Promise<AccountRecord | null> {
  const data = await ensureStore()
  return data.users.find((u) => u.email === email && !u.deactivatedAt) ?? null
}

export async function createUserForEmail(email: string, displayName?: string): Promise<AccountUser> {
  const data = await ensureStore()
  const user: AccountRecord = {
    id: randomUUID(),
    phone: '',
    phoneMasked: '',
    email,
    emailMasked: maskEmail(email),
    displayName: displayName?.trim().slice(0, 24) || 'EgoHex 用户',
    createdAt: new Date().toISOString(),
  }
  data.users.push(user)
  await saveStore(data)
  return toPublicUser(user)
}

export async function findUserById(id: string): Promise<AccountRecord | null> {
  const data = await ensureStore()
  return data.users.find((u) => u.id === id && !u.deactivatedAt) ?? null
}

export async function findUsersByPhone(phone: string): Promise<AccountRecord[]> {
  const data = await ensureStore()
  return data.users.filter((u) => u.phone === phone && !u.deactivatedAt)
}

export async function createUserForPhone(phone: string, displayName?: string): Promise<AccountUser> {
  const data = await ensureStore()
  const user: AccountRecord = {
    id: randomUUID(),
    phone,
    phoneMasked: maskPhone(phone),
    displayName: displayName?.trim().slice(0, 24) || `账号 ${Math.floor(Math.random() * 90 + 10)}`,
    createdAt: new Date().toISOString(),
  }
  data.users.push(user)
  await saveStore(data)
  return toPublicUser(user)
}

export async function deactivateUser(userId: string): Promise<void> {
  const data = await ensureStore()
  const user = data.users.find((u) => u.id === userId)
  if (user) user.deactivatedAt = new Date().toISOString()
  data.sessions = data.sessions.filter((s) => s.userId !== userId)
  await saveStore(data)
}

export async function upsertUserByPhone(
  phone: string,
  displayName?: string,
): Promise<{ user: AccountUser; isNew: boolean }> {
  const data = await ensureStore()
  const existing = data.users.find((u) => u.phone === phone)
  if (existing) {
    if (displayName?.trim()) {
      existing.displayName = displayName.trim().slice(0, 24)
    }
    await saveStore(data)
    return { user: toPublicUser(existing), isNew: false }
  }

  const user: AccountRecord = {
    id: randomUUID(),
    phone,
    phoneMasked: maskPhone(phone),
    displayName: displayName?.trim().slice(0, 24) || `用户 ${phone.slice(-4)}`,
    createdAt: new Date().toISOString(),
  }
  data.users.push(user)
  await saveStore(data)
  return { user: toPublicUser(user), isNew: true }
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: string }> {
  const data = await ensureStore()
  const token = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000)
  const session: SessionRecord = {
    token,
    userId,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  }
  data.sessions.push(session)
  await saveStore(data)
  return { token, expiresAt: expiresAt.toISOString() }
}

export async function getUserByToken(token: string): Promise<AccountUser | null> {
  if (!token) return null
  const data = await ensureStore()
  const session = data.sessions.find((s) => s.token === token)
  if (!session) return null
  if (new Date(session.expiresAt).getTime() < Date.now()) {
    data.sessions = data.sessions.filter((s) => s.token !== token)
    await saveStore(data)
    return null
  }
  const user = data.users.find((u) => u.id === session.userId)
  return user ? toPublicUser(user) : null
}

export async function revokeToken(token: string): Promise<void> {
  const data = await ensureStore()
  const next = data.sessions.filter((s) => s.token !== token)
  if (next.length === data.sessions.length) return
  data.sessions = next
  await saveStore(data)
}

export async function createUserWithPassword(
  phone: string,
  passwordHash: string,
  displayName?: string,
): Promise<AccountUser> {
  const data = await ensureStore()
  if (data.users.some((u) => u.phone === phone)) {
    throw new Error('手机号已注册')
  }
  const user: AccountRecord = {
    id: randomUUID(),
    phone,
    phoneMasked: maskPhone(phone),
    displayName: displayName?.trim().slice(0, 24) || `用户 ${phone.slice(-4)}`,
    createdAt: new Date().toISOString(),
    passwordHash,
  }
  data.users.push(user)
  await saveStore(data)
  return toPublicUser(user)
}

export async function setUserPassword(userId: string, passwordHash: string): Promise<void> {
  const data = await ensureStore()
  const user = data.users.find((u) => u.id === userId)
  if (!user) throw new Error('用户不存在')
  user.passwordHash = passwordHash
  await saveStore(data)
}