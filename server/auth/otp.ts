import { randomInt } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

type OtpEntry = {
  code: string
  expiresAt: number
  lastSentAt: number
}

const memory = new Map<string, OtpEntry>()

const OTP_TTL_MS = 5 * 60 * 1000
const RESEND_COOLDOWN_MS = 60 * 1000

function generateCode() {
  return String(randomInt(100_000, 1_000_000))
}

export async function issueOtp(phone: string): Promise<{ code: string; ttlSec: number }> {
  const now = Date.now()

  if (mongoEnabled()) {
    const db = await getDb()
    const col = db.collection('otp_codes')
    const prev = await col.findOne({ phone })
    if (prev?.lastSentAt && now - prev.lastSentAt < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - prev.lastSentAt)) / 1000)
      const err = new Error(`请 ${waitSec} 秒后再获取验证码`)
      ;(err as Error & { status?: number }).status = 429
      throw err
    }
    const code = generateCode()
    const expiresAt = new Date(now + OTP_TTL_MS)
    await col.updateOne(
      { phone },
      {
        $set: {
          phone,
          code,
          lastSentAt: now,
          expiresAt,
        },
      },
      { upsert: true },
    )
    return { code, ttlSec: OTP_TTL_MS / 1000 }
  }

  const prev = memory.get(phone)
  if (prev && now - prev.lastSentAt < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - prev.lastSentAt)) / 1000)
    const err = new Error(`请 ${waitSec} 秒后再获取验证码`)
    ;(err as Error & { status?: number }).status = 429
    throw err
  }

  const code = generateCode()
  memory.set(phone, { code, expiresAt: now + OTP_TTL_MS, lastSentAt: now })
  return { code, ttlSec: OTP_TTL_MS / 1000 }
}

export async function verifyOtp(phone: string, code: string): Promise<boolean> {
  const trimmed = code.trim()

  if (mongoEnabled()) {
    const db = await getDb()
    const col = db.collection<{ phone: string; code: string; expiresAt: Date }>('otp_codes')
    const entry = await col.findOne({ phone })
    if (!entry) return false
    if (entry.expiresAt.getTime() < Date.now()) {
      await col.deleteOne({ phone })
      return false
    }
    const ok = entry.code === trimmed
    if (ok) await col.deleteOne({ phone })
    return ok
  }

  const entry = memory.get(phone)
  if (!entry) return false
  if (Date.now() > entry.expiresAt) {
    memory.delete(phone)
    return false
  }
  const ok = entry.code === trimmed
  if (ok) memory.delete(phone)
  return ok
}