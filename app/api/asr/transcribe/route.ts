import { NextResponse } from 'next/server'
import { transcribeWav } from '@server/asr/transcribe'
import { clientIp } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BYTES = 3 * 1024 * 1024

export async function POST(req: Request) {
  if (!(await rateLimit(`asr:${clientIp(req)}`, 30, MINUTE))) {
    return NextResponse.json({ error: '请求过于频繁' }, { status: 429 })
  }
  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof Blob)) return NextResponse.json({ error: '缺少录音' }, { status: 400 })
  if (file.size > MAX_BYTES) return NextResponse.json({ error: '录音太长，请控制在 30 秒内' }, { status: 413 })
  const buf = Buffer.from(await file.arrayBuffer())
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') {
    return NextResponse.json({ error: '录音格式不支持' }, { status: 400 })
  }
  try {
    const text = await transcribeWav(buf)
    return NextResponse.json({ text })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '语音识别失败' }, { status: 502 })
  }
}
