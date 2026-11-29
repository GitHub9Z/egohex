import type { PhoneAuthMode, UserProfile, VerifySmsResult } from '@/types/auth'
import { loadStoredToken } from '@/lib/authStorage'

const CN_MOBILE = /^1[3-9]\d{9}$/
const STORE_KEY = 'egohex.mock.accounts'
const INVITE_KEY = 'egohex.mock.invites'
const OTP_KEY = 'egohex.mock.otp'
const OTP_TTL_MS = 5 * 60 * 1000
const RESEND_COOLDOWN_MS = 60 * 1000
const SESSION_DAYS = 30

type MockUserRecord = UserProfile & { phone: string; passwordHash?: string }
type MockSession = { token: string; userId: string; expiresAt: string }
type MockStore = { users: MockUserRecord[]; sessions: MockSession[] }
type OtpEntry = { code: string; expiresAt: number; lastSentAt: number }
type OtpMap = Record<string, OtpEntry>

function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 11 && CN_MOBILE.test(digits)) return digits
  if (digits.length === 13 && digits.startsWith('86')) {
    const local = digits.slice(2)
    return CN_MOBILE.test(local) ? local : null
  }
  return null
}

function maskPhone(phone: string): string {
  if (phone.length !== 11) return phone
  return `${phone.slice(0, 3)}****${phone.slice(7)}`
}

function loadStore(): MockStore {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return { users: [], sessions: [] }
    return JSON.parse(raw) as MockStore
  } catch {
    return { users: [], sessions: [] }
  }
}

function saveStore(data: MockStore) {
  localStorage.setItem(STORE_KEY, JSON.stringify(data))
}

function loadOtps(): OtpMap {
  try {
    const raw = sessionStorage.getItem(OTP_KEY)
    return raw ? (JSON.parse(raw) as OtpMap) : {}
  } catch {
    return {}
  }
}

function saveOtps(map: OtpMap) {
  sessionStorage.setItem(OTP_KEY, JSON.stringify(map))
}

function randomToken() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '')
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
}

function randomId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `mock-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function generateCode() {
  return String(100_000 + Math.floor(Math.random() * 900_000))
}

function publicUser(user: MockUserRecord): UserProfile {
  return {
    id: user.id,
    phoneMasked: user.phoneMasked,
    displayName: user.displayName,
    createdAt: user.createdAt,
  }
}

function mockPasswordHash(password: string): string {
  return `mock:${password}`
}

function mockPasswordOk(password: string, stored?: string): boolean {
  return stored === mockPasswordHash(password)
}

export async function mockPhoneAuthMode(phoneRaw: string): Promise<PhoneAuthMode> {
  await pause()
  const phone = normalizePhone(phoneRaw)
  if (!phone) throw new Error('请输入有效的中国大陆手机号')
  const data = loadStore()
  const user = data.users.find((u) => u.phone === phone)
  return user?.passwordHash ? 'login' : 'register'
}

export async function mockLoginWithPassword(
  phoneRaw: string,
  password: string,
  displayName?: string,
): Promise<VerifySmsResult> {
  await pause()
  const phone = normalizePhone(phoneRaw)
  const pwd = password.trim()
  if (!phone) throw new Error('请输入有效的中国大陆手机号')
  if (pwd.length < 6) throw new Error('密码至少 6 位')

  const data = loadStore()
  let record = data.users.find((u) => u.phone === phone)
  let isNew = false

  if (!record) {
    isNew = true
    record = {
      id: randomId(),
      phone,
      phoneMasked: maskPhone(phone),
      displayName: displayName?.trim().slice(0, 24) || `用户 ${phone.slice(-4)}`,
      createdAt: new Date().toISOString(),
      passwordHash: mockPasswordHash(pwd),
    }
    data.users.push(record)
  } else if (!record.passwordHash) {
    record.passwordHash = mockPasswordHash(pwd)
    if (displayName?.trim()) record.displayName = displayName.trim().slice(0, 24)
  } else if (!mockPasswordOk(pwd, record.passwordHash)) {
    throw new Error('密码错误')
  } else if (displayName?.trim()) {
    record.displayName = displayName.trim().slice(0, 24)
  }

  const token = randomToken()
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString()
  data.sessions.push({ token, userId: record.id, expiresAt })
  saveStore(data)

  return {
    user: publicUser(record),
    token,
    expiresAt,
    isNewUser: isNew,
  }
}

export async function mockSendSmsCode(phoneRaw: string): Promise<{ ttl: number; mockCode?: string }> {
  await pause()
  const phone = normalizePhone(phoneRaw)
  if (!phone) throw new Error('请输入有效的中国大陆手机号')

  const now = Date.now()
  const otps = loadOtps()
  const prev = otps[phone]
  if (prev && now - prev.lastSentAt < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - prev.lastSentAt)) / 1000)
    throw new Error(`请 ${waitSec} 秒后再获取验证码`)
  }

  const code = generateCode()
  otps[phone] = { code, expiresAt: now + OTP_TTL_MS, lastSentAt: now }
  saveOtps(otps)

  return { ttl: OTP_TTL_MS / 1000, mockCode: code }
}

export async function mockVerifySmsCode(
  phoneRaw: string,
  code: string,
  displayName?: string,
): Promise<VerifySmsResult> {
  await pause()
  const phone = normalizePhone(phoneRaw)
  const trimmed = code.trim()
  if (!phone || !trimmed) throw new Error('请输入手机号与验证码')

  const otps = loadOtps()
  const entry = otps[phone]
  if (!entry || Date.now() > entry.expiresAt || entry.code !== trimmed) {
    throw new Error('验证码错误或已过期')
  }
  delete otps[phone]
  saveOtps(otps)

  const data = loadStore()
  let isNew = false
  let record = data.users.find((u) => u.phone === phone)
  if (!record) {
    isNew = true
    record = {
      id: randomId(),
      phone,
      phoneMasked: maskPhone(phone),
      displayName: displayName?.trim().slice(0, 24) || `用户 ${phone.slice(-4)}`,
      createdAt: new Date().toISOString(),
    }
    data.users.push(record)
  } else if (displayName?.trim()) {
    record.displayName = displayName.trim().slice(0, 24)
  }

  const token = randomToken()
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString()
  data.sessions.push({ token, userId: record.id, expiresAt })
  saveStore(data)

  return {
    user: publicUser(record),
    token,
    expiresAt,
    isNewUser: isNew,
  }
}

export async function mockFetchMe(): Promise<UserProfile> {
  await pause()
  const token = loadStoredToken()
  if (!token) throw new Error('未登录')

  const data = loadStore()
  const session = data.sessions.find((s) => s.token === token)
  if (!session || new Date(session.expiresAt).getTime() < Date.now()) {
    if (session) {
      data.sessions = data.sessions.filter((s) => s.token !== token)
      saveStore(data)
    }
    throw new Error('登录已过期')
  }

  const user = data.users.find((u) => u.id === session.userId)
  if (!user) throw new Error('登录已过期')
  return publicUser(user)
}

export function mockUpdateUserProfile(userId: string, patch: { displayName?: string }): UserProfile | null {
  const data = loadStore()
  const record = data.users.find((u) => u.id === userId)
  if (!record) return null
  if (patch.displayName?.trim()) {
    record.displayName = patch.displayName.trim().slice(0, 24)
  }
  saveStore(data)
  return publicUser(record)
}

export async function mockLogoutApi(): Promise<void> {
  await pause()
  const token = loadStoredToken()
  if (!token) return
  const data = loadStore()
  data.sessions = data.sessions.filter((s) => s.token !== token)
  saveStore(data)
}

type MockInvite = {
  token: string
  inviterUserId: string
  inviterName: string
  createdAt: string
}

function loadInvites(): MockInvite[] {
  try {
    const raw = localStorage.getItem(INVITE_KEY)
    return raw ? (JSON.parse(raw) as MockInvite[]) : []
  } catch {
    return []
  }
}

function saveInvites(rows: MockInvite[]) {
  localStorage.setItem(INVITE_KEY, JSON.stringify(rows))
}

function inviteToken() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 16)
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

export async function mockCreateInviteLink(): Promise<{ url: string; token: string }> {
  await pause()
  const user = await mockFetchMe()
  const token = inviteToken()
  const row: MockInvite = {
    token,
    inviterUserId: user.id,
    inviterName: user.displayName?.trim().slice(0, 24) || '好友',
    createdAt: new Date().toISOString(),
  }
  const list = loadInvites()
  list.push(row)
  saveInvites(list)
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'
  return { url: `${origin}/invite/${token}`, token }
}

export async function mockFetchInviteMeta(token: string): Promise<{ inviterName: string }> {
  await pause()
  const row = loadInvites().find((r) => r.token === token)
  if (!row) throw new Error('邀请无效')
  return { inviterName: row.inviterName }
}

function pause() {
  return new Promise<void>((r) => window.setTimeout(r, 120))
}