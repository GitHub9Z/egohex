import { randomInt, timingSafeEqual } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { DAY, HOUR, MINUTE, rateLimit } from '@server/rateLimit'

type OtpEntry = {
  code: string
  expiresAt: number
  lastSentAt: number
  attempts: number
}

const memory = new Map<string, OtpEntry>()

const OTP_TTL_MS = 5 * 60 * 1000
const RESEND_COOLDOWN_MS = 60 * 1000
/** 同一验证码最多试错次数，超过即作废，需重新获取 */
const MAX_ATTEMPTS = 5

function generateCode() {
  return String(randomInt(100_000, 1_000_000))
}

function httpError(status: number, message: string) {
  const err = new Error(message)
  ;(err as Error & { status?: number }).status = status
  return err
}

function codesEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  return timingSafeEqual(Buffer.from(a), Buffer.from(b))
}

export async function issueOtp(
  phone: string,
  ip = 'unknown',
): Promise<{ code: string; ttlSec: number }> {
  const now = Date.now()

  const lastSentAt = mongoEnabled()
    ? (await (await getDb()).collection('otp_codes').findOne({ phone }))?.lastSentAt
    : memory.get(phone)?.lastSentAt
  if (lastSentAt && now - lastSentAt < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - lastSentAt)) / 1000)
    throw httpError(429, `请 ${waitSec} 秒后再获取验证码`)
  }

  // 冷却之后再计数，避免被冷却拦下的请求也消耗额度
  if (!(await rateLimit(`otp:phone:${phone}`, 10, DAY))) {
    throw httpError(429, '该手机号今日获取验证码次数过多，请明天再试')
  }
  if (!(await rateLimit(`otp:ip:${ip}`, 20, HOUR))) {
    throw httpError(429, '请求过于频繁，请稍后再试')
  }

  const code = generateCode()
  if (mongoEnabled()) {
    const db = await getDb()
    await db.collection('otp_codes').updateOne(
      { phone },
      {
        $set: { phone, code, lastSentAt: now, attempts: 0, expiresAt: new Date(now + OTP_TTL_MS) },
      },
      { upsert: true },
    )
  } else {
    memory.set(phone, { code, expiresAt: now + OTP_TTL_MS, lastSentAt: now, attempts: 0 })
  }
  return { code, ttlSec: OTP_TTL_MS / 1000 }
}

export async function verifyOtp(phone: string, code: string, ip = 'unknown'): Promise<boolean> {
  const trimmed = code.trim()
  if (!(await rateLimit(`otp:verify:ip:${ip}`, 30, 10 * MINUTE))) {
    throw httpError(429, '尝试次数过多，请稍后再试')
  }

  if (mongoEnabled()) {
    const db = await getDb()
    const col = db.collection<{ phone: string; code: string; expiresAt: Date; attempts?: number }>(
      'otp_codes',
    )
    const entry = await col.findOne({ phone })
    if (!entry) return false
    if (entry.expiresAt.getTime() < Date.now()) {
      await col.deleteOne({ phone })
      return false
    }
    if (codesEqual(entry.code, trimmed)) {
      await col.deleteOne({ phone })
      return true
    }
    const after = await col.findOneAndUpdate(
      { phone },
      { $inc: { attempts: 1 } },
      { returnDocument: 'after' },
    )
    if ((after?.attempts ?? MAX_ATTEMPTS) >= MAX_ATTEMPTS) await col.deleteOne({ phone })
    return false
  }

  const entry = memory.get(phone)
  if (!entry) return false
  if (Date.now() > entry.expiresAt) {
    memory.delete(phone)
    return false
  }
  if (codesEqual(entry.code, trimmed)) {
    memory.delete(phone)
    return true
  }
  entry.attempts += 1
  if (entry.attempts >= MAX_ATTEMPTS) memory.delete(phone)
  return false
}
