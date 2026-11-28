import { randomInt } from 'node:crypto'

type OtpEntry = {
  code: string
  expiresAt: number
  lastSentAt: number
}

const otpByPhone = new Map<string, OtpEntry>()

const OTP_TTL_MS = 5 * 60 * 1000
const RESEND_COOLDOWN_MS = 60 * 1000

function generateCode() {
  return String(randomInt(100_000, 1_000_000))
}

export function issueOtp(phone: string): { code: string; ttlSec: number } {
  const now = Date.now()
  const prev = otpByPhone.get(phone)
  if (prev && now - prev.lastSentAt < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - prev.lastSentAt)) / 1000)
    const err = new Error(`请 ${waitSec} 秒后再获取验证码`)
    ;(err as Error & { status?: number }).status = 429
    throw err
  }

  const code = generateCode()
  otpByPhone.set(phone, {
    code,
    expiresAt: now + OTP_TTL_MS,
    lastSentAt: now,
  })

  return { code, ttlSec: OTP_TTL_MS / 1000 }
}

export function verifyOtp(phone: string, code: string): boolean {
  const entry = otpByPhone.get(phone)
  if (!entry) return false
  if (Date.now() > entry.expiresAt) {
    otpByPhone.delete(phone)
    return false
  }
  const ok = entry.code === code.trim()
  if (ok) otpByPhone.delete(phone)
  return ok
}